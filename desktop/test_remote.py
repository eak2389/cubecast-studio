"""Tests for desktop/remote.py. Run from the repo root: python -m unittest desktop.test_remote -v
Everything stays on 127.0.0.1."""
import json
import os
import socket
import tempfile
import unittest
import urllib.error
import urllib.request

from desktop import remote

KEY = 'ABCDEFGH2345'


class RemoteTest(unittest.TestCase):
    def setUp(self):
        f = tempfile.NamedTemporaryFile('w', suffix='.html', delete=False, encoding='utf-8')
        f.write('<h1>remote</h1>')
        f.close()
        self.addCleanup(os.unlink, f.name)
        self.pressed = []
        self.r = remote.RemoteServer(lambda i, p: self.pressed.append((i, p)), f.name, wrong_key_delay=0)
        self.addCleanup(self.r.stop)
        self.info = self.r.start(KEY, lan=False, port=0)
        self.base = f"http://127.0.0.1:{self.info['port']}"
        self.r.set_state({'groups': [{'name': 'G', 'buttons': [{'id': 'a:hop', 'name': 'กระโดด'}, {'id': 'x:e 1', 'name': 'x'}]}]})

    def ask(self, path, key=KEY, data=None, headers=None):
        req = urllib.request.Request(self.base + path, data=data, headers={**({'X-Key': key} if key else {}), **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=5) as a:
                return a.status, a.read(), a.headers
        except urllib.error.HTTPError as e:
            return e.code, e.read(), e.headers

    def press(self, body, **kw):
        return self.ask('/press', data=json.dumps(body).encode(), **kw)[0]

    def test_page_needs_no_key_and_holds_no_secret(self):
        code, body, head = self.ask('/', key=None)
        self.assertEqual(code, 200)
        self.assertNotIn(KEY.encode(), body)
        self.assertIn("default-src 'none'", head['Content-Security-Policy'])
        self.assertEqual(head['X-Frame-Options'], 'DENY')
        self.assertIsNone(head['Access-Control-Allow-Origin'])

    def test_state_and_press_need_the_key(self):
        for key in (None, 'WRONG', KEY + 'X', KEY.lower()):
            self.assertEqual(self.ask('/state', key=key)[0], 403)
            self.assertEqual(self.press({'id': 'a:hop', 'phase': 'down'}, key=key), 403)
            self.assertEqual(self.ask(f'/press/a:hop?k={key}', key=None)[0], 403)
        self.assertEqual(self.pressed, [])

    def test_state(self):
        code, body, _ = self.ask('/state')
        self.assertEqual((code, json.loads(body)['groups'][0]['buttons'][0]['name']), (200, 'กระโดด'))

    def test_press_down_and_up(self):
        self.assertEqual(self.press({'id': 'a:hop', 'phase': 'down'}), 204)
        self.assertEqual(self.press({'id': 'a:hop', 'phase': 'up'}), 204)
        self.assertEqual(self.pressed, [('a:hop', 'down'), ('a:hop', 'up')])

    def test_stream_deck_address_is_a_short_press(self):
        self.assertEqual(self.ask(f'/press/x%3Ae%201?k={KEY}', key=None)[0], 200)
        self.assertEqual(self.pressed, [('x:e 1', 'tap')])

    def test_only_buttons_the_studio_offers(self):
        for i in ('a:other', '', '../x', "');alert(1)//"):
            self.assertEqual(self.press({'id': i, 'phase': 'down'}), 404)
        self.assertEqual(self.pressed, [])

    def test_nonsense_is_refused(self):
        for body in (b'{', b'[]', b'null', b'{"id": 5, "phase": "down"}', b'{"id": "a:hop", "phase": "boom"}'):
            self.assertEqual(self.ask('/press', data=body)[0], 400)
        self.assertEqual(self.ask('/press', data=b'x' * 5000)[0], 413)
        self.assertEqual(self.ask('/index.html')[0], 404)
        self.assertEqual(self.ask('/..%2f..%2fmain.py')[0], 404)

    def test_many_wrong_keys_lock_the_door(self):
        for _ in range(20):
            self.ask('/state', key='WRONG')
        self.assertEqual(self.ask('/state')[0], 429)

    def test_stop_and_start_with_another_key(self):
        self.r.stop()
        with self.assertRaises(OSError):
            urllib.request.urlopen(self.base, timeout=1)
        self.info = self.r.start('NEWKEY234567', lan=False, port=0)
        self.base = f"http://127.0.0.1:{self.info['port']}"
        self.assertEqual(self.ask('/state')[0], 403)
        self.assertEqual(self.ask('/state', key='NEWKEY234567')[0], 200)

    def test_busy_port_takes_the_next(self):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            s.listen()
            port = s.getsockname()[1]
            other = remote.RemoteServer(lambda *a: None, self.r.page, wrong_key_delay=0)
            self.addCleanup(other.stop)
            info = other.start(KEY, lan=False, port=port)
        self.assertTrue(port < info['port'] <= port + 10)

    def test_only_this_computer_unless_asked(self):
        self.assertEqual(self.r.address[0], '127.0.0.1')
        self.assertEqual(self.info['urls'], [])

    def test_a_failing_page_does_not_stop_it(self):
        self.r.on_press = lambda *a: 1 / 0
        self.assertEqual(self.press({'id': 'a:hop', 'phase': 'down'}), 503)
        self.assertEqual(self.ask('/state')[0], 200)


class AddressTest(unittest.TestCase):
    def test_private_addresses_only(self):
        for ip in remote.lan_addresses():
            self.assertTrue(remote.is_private(ip), ip)
        self.assertTrue(remote.is_private('192.168.1.5') and remote.is_private('10.0.0.2') and remote.is_private('172.20.1.1'))
        self.assertFalse(remote.is_private('8.8.8.8') or remote.is_private('127.0.0.1') or remote.is_private('169.254.1.1'))


if __name__ == '__main__':
    unittest.main()
