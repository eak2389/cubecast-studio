"""Virtual camera: hands pictures to the camera driver that OBS installs ("OBS Virtual Camera"), without OBS running.

The driver reads from a block of shared memory: a header, then three pictures it goes through in turn. The layout follows
obs-studio/shared/obs-shared-memory-queue. The page sends its pictures (NV12) to a WebSocket on this computer only; a thread
writes the newest one at a steady rate, because the driver falls back to its placeholder after ten without a new one.
"""
import base64
import ctypes
import hashlib
import hmac
import mmap
import secrets
import struct
import threading
import time
import winreg
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

NAME = 'OBSVirtualCamVideo'
CLSID = '{A3FCE0F5-3493-419F-958A-ABA1250EC20B}'  # OBS's camera
STARTING, READY, STOPPING = 1, 2, 3
HEADER = struct.Struct('<9I4xQ32x')  # write index, read index, state, three offsets, type, width, height, 100 ns between two pictures
FRAME_HEADER = 32

_k32 = ctypes.WinDLL('kernel32', use_last_error=True)
_k32.OpenFileMappingW.argtypes, _k32.OpenFileMappingW.restype = [wintypes.DWORD, wintypes.BOOL, wintypes.LPCWSTR], wintypes.HANDLE
_k32.MapViewOfFile.argtypes, _k32.MapViewOfFile.restype = [wintypes.HANDLE, wintypes.DWORD, wintypes.DWORD, wintypes.DWORD, ctypes.c_size_t], ctypes.c_void_p
_k32.CloseHandle.argtypes = [wintypes.HANDLE]
FILE_MAP_READ = 4


def align(n):
    return (n + 31) & ~31


def layout(width, height):
    offsets, size = [], align(HEADER.size)
    for _ in range(3):
        offsets.append(size)
        size = align(size + width * height * 3 // 2 + FRAME_HEADER)
    return offsets, size


def in_use(name=NAME):
    h = _k32.OpenFileMappingW(FILE_MAP_READ, False, name)
    if h:
        _k32.CloseHandle(h)
    return bool(h)


def open_memory(name=NAME):
    """The shared memory as a program with an open camera sees it, or None."""
    if not in_use(name):
        return None
    m = mmap.mmap(-1, HEADER.size, tagname=name, access=mmap.ACCESS_READ)
    offsets = HEADER.unpack_from(m, 0)[3:6]
    width, height = HEADER.unpack_from(m, 0)[7:9]
    m.close()
    return mmap.mmap(-1, offsets[2] + FRAME_HEADER + width * height * 3 // 2, tagname=name, access=mmap.ACCESS_READ)


def driver_installed():
    try:
        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, rf'SOFTWARE\Classes\CLSID\{CLSID}\InprocServer32'))
        return True
    except OSError:
        return False


class Server(ThreadingHTTPServer):
    daemon_threads = True


class VirtualCamera:
    def __init__(self, name=NAME, installed=driver_installed):
        self.name, self.installed = name, installed
        self._memory = self._server = self._thread = None
        self._stop, self._newest, self.received = threading.Event(), None, 0

    def start(self, width, height, fps):
        """{ ok, url } with the address the pictures go to, or { ok: False, why: 'missing' | 'busy' | 'size' }"""
        self.stop()
        if not self.installed():
            return {'ok': False, 'why': 'missing'}
        if width % 4 or height % 4 or not 16 <= width <= 3840 or not 16 <= height <= 2160 or not 1 <= fps <= 60:
            return {'ok': False, 'why': 'size'}
        for _ in range(12):  # a program that still looks lets go of the old memory within a moment
            if not in_use(self.name):
                break
            time.sleep(.1)
        else:
            return {'ok': False, 'why': 'busy'}
        self._offsets, size = layout(width, height)
        self._memory = mmap.mmap(-1, size, tagname=self.name)
        self._picture = width * height * 3 // 2
        HEADER.pack_into(self._memory, 0, 0, 0, STARTING, *self._offsets, 0, width, height, 10_000_000 // fps)
        self._stop, self._newest, self._count, self.received = threading.Event(), None, 0, 0
        key = secrets.token_urlsafe(16)
        self._server = Server(('127.0.0.1', 0), self._handler(key))
        threading.Thread(target=self._server.serve_forever, kwargs={'poll_interval': .1}, daemon=True).start()
        self._thread = threading.Thread(target=self._write_all, args=(1 / fps,), daemon=True)
        self._thread.start()
        return {'ok': True, 'url': f'ws://127.0.0.1:{self._server.server_address[1]}/?k={key}'}

    def stop(self):
        server, self._server = self._server, None
        if server:
            server.shutdown()
            server.server_close()
        self._stop.set()
        if self._thread:
            self._thread.join()
            self._thread = None
        if self._memory:
            struct.pack_into('<I', self._memory, 8, STOPPING)
            self._memory.close()
            self._memory = None

    def _write_all(self, gap):
        winmm = ctypes.WinDLL('winmm')
        winmm.timeBeginPeriod(1)  # Windows would otherwise wait in steps of 15 ms
        try:
            due = time.perf_counter()
            while not self._stop.is_set():
                if self._newest is not None:
                    self._write(self._newest)
                due = max(due + gap, time.perf_counter() - gap)
                self._stop.wait(max(0, due - time.perf_counter()))
        finally:
            winmm.timeEndPeriod(1)

    def _write(self, picture):
        self._count = (self._count + 1) & 0x7fffffff
        at = self._offsets[self._count % 3]
        struct.pack_into('<I', self._memory, 0, self._count)
        struct.pack_into('<Q', self._memory, at, time.perf_counter_ns())
        self._memory[at + FRAME_HEADER:at + FRAME_HEADER + self._picture] = picture
        struct.pack_into('<II', self._memory, 4, self._count, READY)

    def _handler(camera, key):
        class Handler(BaseHTTPRequestHandler):
            """Takes one WebSocket from the page. (A plain request for every picture took 80 ms: WebView2 shows each of them to
            the window's own request filter first. WebSockets don't go through it.)"""
            protocol_version, timeout = 'HTTP/1.1', 60

            def log_message(self, *args):
                pass

            def do_GET(self):
                self.close_connection = True
                given = parse_qs(urlsplit(self.path).query).get('k', [''])[0]
                origin = urlsplit(self.headers.get('Origin', '')).hostname
                if not hmac.compare_digest(given.encode(), key.encode()) or origin not in ('127.0.0.1', 'localhost'):
                    self.send_response(403)
                    self.send_header('Content-Length', '0')
                    self.end_headers()
                    return
                nonce = self.headers.get('Sec-WebSocket-Key', '')
                self.send_response(101)
                self.send_header('Upgrade', 'websocket')
                self.send_header('Connection', 'Upgrade')
                self.send_header('Sec-WebSocket-Accept', base64.b64encode(hashlib.sha1((nonce + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode())
                self.end_headers()
                self.connection.settimeout(None)
                try:
                    self.receive()
                except (OSError, EOFError):
                    pass

            def read(self, n):
                data = self.rfile.read(n)
                if len(data) != n:
                    raise EOFError
                return data

            def receive(self):
                whole, ones = b'', {}  # ones: 1 in every fourth byte; times the mask, it is the mask all the way along
                while not camera._stop.is_set():
                    first, second = self.read(2)
                    size = second & 127
                    if size > 125:
                        size = int.from_bytes(self.read(2 if size == 126 else 8), 'big')
                    if not second & 128 or len(whole) + size > camera._picture + 1024:
                        return  # not a browser, or far too much
                    mask = self.read(4)
                    data = self.read(size)
                    code = first & 15
                    if code == 8:
                        return
                    if code > 2 or code == 1:
                        continue  # text, ping, pong: nothing for us
                    if size not in ones:
                        ones.clear()
                        ones[size] = int.from_bytes(b'\1\0\0\0' * (size // 4 + 1), 'little')
                    wide = (int.from_bytes(data, 'little') ^ int.from_bytes(mask, 'little') * ones[size]).to_bytes(size + 4, 'little')  # one big number: byte by byte would take seconds
                    data = wide[:size]
                    whole = data if code == 2 else whole + data
                    if first & 128:
                        if len(whole) == camera._picture:
                            camera._newest = whole
                            camera.received += 1
                        whole = b''

        return Handler
