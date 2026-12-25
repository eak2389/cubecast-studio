"""Tests for desktop/virtualcam.py. Run from the repo root: python -m unittest desktop.test_virtualcam -v
They use a shared memory name of their own, so OBS and its camera are never touched."""
import base64
import hashlib
import os
import socket
import struct
import sys
import time
import unittest
from urllib.parse import urlsplit

if sys.platform == 'win32':
    from desktop import virtualcam

NAME = 'CubeCastTestCam'


@unittest.skipUnless(sys.platform == 'win32', 'Windows only')
class CameraTest(unittest.TestCase):
    def setUp(self):
        self.cam = virtualcam.VirtualCamera(name=NAME, installed=lambda: True)
        self.addCleanup(self.cam.stop)

    def look(self):
        """What a program using the camera sees: (state, width, height, interval, count, picture)"""
        m = virtualcam.open_memory(NAME)
        if m is None:
            return None
        try:
            _, read, state, o0, o1, o2, _, cx, cy, interval = struct.unpack_from('<9I4xQ', m, 0)
            off = (o0, o1, o2)[read % 3]
            return state, cx, cy, interval, read, m[off + 32:off + 32 + cx * cy * 3 // 2]
        finally:
            m.close()

    def connect(self, url, origin='http://127.0.0.1:51730'):
        """A small WebSocket client, as a browser would open one: (status, socket)"""
        u = urlsplit(url)
        s = socket.create_connection((u.hostname, u.port), 5)
        self.addCleanup(s.close)
        nonce = base64.b64encode(os.urandom(16)).decode()
        s.sendall(f'GET {u.path}?{u.query} HTTP/1.1\r\nHost: {u.netloc}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nOrigin: {origin}\r\nSec-WebSocket-Key: {nonce}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        head = b''
        while b'\r\n\r\n' not in head:
            got = s.recv(1024)
            if not got:
                break
            head += got
        if b' 101 ' in head.split(b'\r\n')[0]:
            want = base64.b64encode(hashlib.sha1((nonce + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest())
            self.assertIn(want, head)
        return int(head.split()[1]), s

    @staticmethod
    def frame(data, last=True, code=2):
        mask, n = os.urandom(4), len(data)
        size = bytes([0x80 | n]) if n < 126 else b'\xfe' + struct.pack('>H', n) if n < 65536 else b'\xff' + struct.pack('>Q', n)
        return bytes([(0x80 if last else 0) | code]) + size + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data))

    def test_layout_matches_obs(self):
        self.assertTrue(self.cam.start(64, 32, 30)['ok'])
        m = virtualcam.open_memory(NAME)
        self.addCleanup(m.close)
        off = struct.unpack_from('<3I', m, 12)
        size = 64 * 32 * 3 // 2 + 32
        self.assertEqual(off, (96, 96 + size, 96 + 2 * size))  # an 80 byte header, everything on 32 bytes
        self.assertEqual(struct.unpack_from('<II', m, 28), (64, 32))
        self.assertEqual(struct.unpack_from('<Q', m, 40)[0], 333333)

    def test_picture_arrives_and_is_repeated(self):
        a = self.cam.start(64, 32, 30)
        pic = bytes(range(256)) * 12
        code, s = self.connect(a['url'])
        self.assertEqual(code, 101)
        s.sendall(self.frame(b'hello', code=1) + self.frame(pic))  # anything that isn't a picture is passed over
        time.sleep(.15)
        one = self.look()
        self.assertEqual(one[:4], (2, 64, 32, 333333))
        self.assertEqual(one[5], pic)
        time.sleep(.5)
        self.assertGreaterEqual(self.look()[4] - one[4], 10)  # OBS's camera gives up after 10 without a new one

    def test_wrong_size_or_key_is_refused(self):
        a = self.cam.start(64, 32, 30)
        self.assertTrue(a['url'].startswith('ws://127.0.0.1:'))
        self.assertEqual(self.connect(a['url'][:-4] + 'zzzz')[0], 403)
        self.assertEqual(self.connect(a['url'], origin='https://example.com')[0], 403)
        _, s = self.connect(a['url'])
        s.sendall(self.frame(b'short'))
        time.sleep(.2)
        self.assertEqual(self.cam.received, 0)
        s.sendall(b'\x82\xff' + struct.pack('>Q', 1 << 40) + b'abcd')  # says it is huge: hangs up instead of waiting for it
        s.settimeout(3)
        self.assertEqual(s.recv(10), b'')

    def test_picture_in_pieces(self):
        a = self.cam.start(64, 32, 30)
        _, s = self.connect(a['url'])
        pic = bytes(range(256)) * 12
        s.sendall(self.frame(pic[:1000], last=False) + self.frame(b'ping', code=9) + self.frame(pic[1000:], code=0))
        time.sleep(.2)
        self.assertEqual(self.look()[5], pic)

    def test_keeps_up_with_full_size(self):
        a = self.cam.start(1920, 1080, 30)
        _, s = self.connect(a['url'])
        one = b'\x82\xff' + struct.pack('>Q', 1920 * 1080 * 3 // 2) + bytes([1, 2, 3, 4]) + bytes(1920 * 1080 * 3 // 2)
        best = 9
        for n in range(1, 9):  # the quickest of eight: other programs may be busy
            t = time.perf_counter()
            for _ in range(4):
                s.sendall(one)
            while self.cam.received < 4 * n and time.perf_counter() - t < 5:
                time.sleep(.002)
            best = min(best, (time.perf_counter() - t) / 4)
        self.assertLess(best, .03)  # 30 a second leave 33 ms for everything

    def test_stop_tells_the_readers(self):
        self.cam.start(64, 32, 30)
        m = virtualcam.open_memory(NAME)  # a program that still looks
        self.cam.stop()
        self.assertEqual(struct.unpack_from('<I', m, 8)[0], 3)
        m.close()
        self.assertIsNone(virtualcam.open_memory(NAME))
        self.assertTrue(self.cam.start(64, 32, 30)['ok'])

    def test_says_why_it_cannot_start(self):
        other = virtualcam.VirtualCamera(name=NAME, installed=lambda: True)
        self.assertTrue(other.start(64, 32, 30)['ok'])
        self.addCleanup(other.stop)
        self.assertEqual(self.cam.start(64, 32, 30), {'ok': False, 'why': 'busy'})
        self.assertEqual(virtualcam.VirtualCamera(name=NAME, installed=lambda: False).start(64, 32, 30), {'ok': False, 'why': 'missing'})
        self.assertEqual(self.cam.start(63, 32, 30), {'ok': False, 'why': 'size'})


if __name__ == '__main__':
    unittest.main()
