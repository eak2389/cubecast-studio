"""Remote control: a small web server for a phone on the same network and for a Stream Deck on this computer.

It serves one page (remote.html), the list of buttons the studio offers, and presses on exactly those buttons. Nothing else is
reachable: no files, no settings. Every request except the empty page needs the key. Off until the user switches it on.
"""
import hmac
import ipaddress
import json
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

PORT = 51731
MAX_BODY = 1024
WRONG_KEYS, LOCK_SECONDS = 20, 60  # this many wrong keys within a minute, and nobody gets in for a minute
PRIVATE = [ipaddress.ip_network(n) for n in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')]
SECURITY = {
    'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
}


def is_private(ip):
    return any(ipaddress.ip_address(ip) in net for net in PRIVATE)


def lan_addresses():
    """This computer's addresses in the home network, the one that leads out first."""
    found = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1', 9))  # sends nothing: only asks Windows which way it would go
            found.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        found += socket.gethostbyname_ex(socket.gethostname())[2]
    except OSError:
        pass
    return [ip for ip in dict.fromkeys(found) if is_private(ip)]


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # on Windows it would let two programs share the port


class RemoteServer:
    def __init__(self, on_press, page, wrong_key_delay=.5):
        self.on_press, self.page, self.wrong_key_delay = on_press, page, wrong_key_delay  # on_press(id, 'down' | 'up' | 'tap')
        self._server, self._key, self._state, self._ids = None, '', {'groups': []}, set()
        self._wrong, self._locked_until, self._lock = [], 0, threading.Lock()

    @property
    def address(self):
        return self._server.server_address if self._server else None

    def start(self, key, lan, port=PORT):
        """Listens on this computer only, or with lan=True in the whole home network."""
        self.stop()
        if len(key) < 12:
            raise ValueError('key too short')
        host = '0.0.0.0' if lan else '127.0.0.1'
        for p in [port] if port == 0 else range(port, port + 11):
            try:
                self._server = Server((host, p), self._handler())
                break
            except OSError:
                continue
        else:
            return {'ok': False, 'why': 'port'}
        self._key, self._wrong, self._locked_until = key, [], 0
        threading.Thread(target=self._server.serve_forever, kwargs={'poll_interval': .1}, daemon=True).start()
        port = self._server.server_address[1]
        return {'ok': True, 'port': port, 'urls': [f'http://{ip}:{port}/' for ip in lan_addresses()] if lan else []}

    def stop(self):
        server, self._server = self._server, None
        if server:
            server.shutdown()
            server.server_close()

    def set_state(self, state):
        """What the phone shows: { lang, groups: [{ name, buttons: [{ id, name, on, hold }] }] }"""
        self._ids = {b['id'] for g in state.get('groups', []) for b in g.get('buttons', [])}
        self._state = state

    def _allowed(self, key):
        """200, 403 (wrong key) or 429 (too many wrong ones)"""
        now = time.monotonic()
        with self._lock:
            if now < self._locked_until:
                return 429
            if hmac.compare_digest((key or '').encode(), self._key.encode()):
                return 200
            self._wrong = [t for t in self._wrong if now - t < 60] + [now]
            if len(self._wrong) >= WRONG_KEYS:
                self._locked_until, self._wrong = now + LOCK_SECONDS, []
        time.sleep(self.wrong_key_delay)
        return 403

    def _press(self, button, phase):
        if button not in self._ids:
            return 404
        try:
            self.on_press(button, phase)
        except Exception as e:  # the window is just closing or reloading
            print('remote press not passed on:', e)
            return 503
        return 204

    def _handler(remote):
        class Handler(BaseHTTPRequestHandler):
            server_version, sys_version, timeout = 'CubeCast', '', 15

            def log_message(self, *args):
                pass

            def answer(self, code, body=b'', kind='text/plain; charset=utf-8'):
                self.send_response(code)
                for k, v in SECURITY.items():
                    self.send_header(k, v)
                if code != 204:
                    self.send_header('Content-Type', kind)
                    self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                if code != 204:
                    self.wfile.write(body)

            def do_GET(self):
                url = urlsplit(self.path)
                if url.path == '/':
                    with open(remote.page, 'rb') as f:
                        return self.answer(200, f.read(), 'text/html; charset=utf-8')
                if url.path == '/state':
                    code = remote._allowed(self.headers.get('X-Key'))
                    return self.answer(code, json.dumps(remote._state).encode() if code == 200 else b'', 'application/json')
                if url.path.startswith('/press/'):  # Stream Deck can only open an address
                    code = remote._allowed(parse_qs(url.query).get('k', [''])[0])
                    if code == 200:
                        code = remote._press(unquote(url.path[7:]), 'tap')
                    return self.answer(200 if code == 204 else code, b'OK' if code == 204 else b'')
                self.answer(404)

            def do_POST(self):
                try:
                    size = int(self.headers.get('Content-Length', 0))
                except ValueError:
                    size = -1
                if not 0 <= size <= MAX_BODY:
                    self.close_connection = True
                    return self.answer(413)
                body = self.rfile.read(size)
                if self.path != '/press':
                    return self.answer(404)
                code = remote._allowed(self.headers.get('X-Key'))
                if code != 200:
                    return self.answer(code)
                try:
                    d = json.loads(body)
                    button, phase = d['id'], d['phase']
                    if not isinstance(button, str) or phase not in ('down', 'up'):
                        raise ValueError
                except (ValueError, KeyError, TypeError):
                    return self.answer(400)
                self.answer(remote._press(button, phase))

        return Handler
