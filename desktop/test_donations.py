"""Tests for desktop/donations.py. Run from the repo root: python -m unittest desktop.test_donations -v
A made-up EasyDonate on 127.0.0.1: no real key, no real donations."""
import datetime
import http.server
import json
import os
import tempfile
import threading
import time
import unittest
import urllib.parse

from desktop import donations

KEY = 'ezdn_v1_made_up_for_tests'


class Service(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def date_time_string(self, timestamp=None):  # its clock may differ from this computer's
        return super().date_time_string(time.time() + self.server.ahead)

    def do_GET(self):
        s, q = self.server, urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        s.asked.append({'at': time.time(), 'auth': self.headers['Authorization'], 'path': self.path, 'agent': self.headers['User-Agent']})
        code, headers, body = 200, {}, None
        if s.fail:
            code, headers, body = s.fail
        elif self.headers['Authorization'] != 'Bearer ' + KEY:
            code, body = 401, {'message': 'Unauthorized', 'statusCode': 401}
        else:
            since = datetime.datetime.fromisoformat(q['startDate'][0].replace('Z', '+00:00')).timestamp()
            size, page = int(q['size'][0]), int(q.get('page', ['1'])[0])
            hits = [d for d in s.list if d['_at'] >= since]
            rows = [{k: v for k, v in d.items() if k != '_at'} for d in hits][(page - 1) * size:page * size]
            body = {'statusCode': 200, 'data': s.wrap(rows)}
        data = json.dumps(body).encode()
        self.send_response(code)
        for k, v in {'Content-Length': str(len(data)), **headers}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)


class DonationsTest(unittest.TestCase):
    def setUp(self):
        self.s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Service)
        self.s.list, self.s.asked, self.s.fail, self.s.ahead, self.s.wrap = [], [], None, 0, lambda rows: rows
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        self.addCleanup(self.s.server_close)
        self.addCleanup(self.s.shutdown)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.file = os.path.join(folder.name, 'easydonate.key')
        self.d = self.reader()

    def reader(self, **more):
        d = donations.DonationReader(self.file, url=f'http://127.0.0.1:{self.s.server_port}/api/v1/donations', every=.05, **more)
        self.addCleanup(d.stop)
        return d

    def give(self, n, amount=10, ago=0, **more):
        at = time.time() + self.s.ahead - ago
        iso = datetime.datetime.fromtimestamp(at, datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
        self.s.list.append({'_at': at, 'id': f'd{n}', 'referenceNo': f'R{n}', 'donatorName': f'คน {n}', 'donateMessage': 'สู้ ๆ', 'amount': amount, 'createdAt': iso, **more})

    def until(self, fn, seconds=3):
        end = time.time() + seconds
        while time.time() < end:
            if fn():
                return True
            time.sleep(.02)
        return False

    def got(self):
        return [i['id'] for i in self.d.poll('', 0)['items']]

    def begin(self):
        self.assertEqual(self.d.set_key(KEY), {'ok': True})
        self.d.start()
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'ok'))

    # ---- key ----
    def test_wrong_key_is_not_kept(self):
        self.assertEqual(self.d.set_key('ezdn_v1_something_else'), {'ok': False, 'why': 'key'})
        self.assertFalse(os.path.exists(self.file))
        self.assertFalse(self.d.poll('', 0)['hasKey'])

    def test_key_without_the_right_is_named(self):
        self.s.fail = (403, {}, {'statusCode': 403})
        self.assertEqual(self.d.set_key(KEY), {'ok': False, 'why': 'scope'})

    def test_trouble_there_is_told_from_no_internet(self):
        self.s.fail = (503, {}, {})
        self.assertEqual(self.d.set_key(KEY), {'ok': False, 'why': 'down'})
        self.assertEqual(donations.DonationReader(self.file, url='http://127.0.0.1:9/').set_key(KEY), {'ok': False, 'why': 'offline'})

    def test_nonsense_never_leaves_the_computer(self):
        for bad in ('', '   ', 'a b', 'x\r\nHost: evil', None, 5, 'ก' * 30, 'x' * 5000):
            self.assertEqual(self.d.set_key(bad)['why'], 'key')
        self.assertEqual(self.s.asked, [])

    def test_key_is_kept_unreadable_and_never_handed_out(self):
        self.begin()
        with open(self.file, 'rb') as f:
            raw = f.read()
        self.assertNotIn(KEY.encode(), raw)
        self.assertNotIn(KEY, json.dumps(self.d.poll('', 0)))
        self.assertTrue(self.reader().poll('', 0)['hasKey'])

    def test_kept_key_works_after_reopening(self):
        self.d.set_key(KEY)
        self.d = self.reader()
        self.d.start()
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'ok'))

    def test_key_can_be_removed(self):
        self.begin()
        self.d.forget_key()
        self.assertFalse(os.path.exists(self.file))
        n = len(self.s.asked)
        time.sleep(.3)
        self.assertLessEqual(len(self.s.asked), n + 1)
        self.assertEqual(self.d.poll('', 0)['link'], 'off')

    def test_damaged_key_file_counts_as_none(self):
        with open(self.file, 'wb') as f:
            f.write(b'not encrypted')
        self.d.start()
        self.assertFalse(self.reader().poll('', 0)['hasKey'])

    # ---- donations ----
    def test_new_one_arrives_once(self):
        self.begin()
        self.give(1, 50)
        self.assertTrue(self.until(self.got))
        time.sleep(.3)
        [i] = self.d.poll('', 0)['items']
        self.assertEqual((i['id'], i['amount'], i['name'], i['message'], i['late']), ('d1', 50, 'คน 1', 'สู้ ๆ', False))
        self.assertAlmostEqual(i['at'] / 1000, time.time(), delta=5)

    def test_earlier_ones_are_not_played(self):
        self.give(1, ago=5)
        self.give(2, ago=600)
        self.begin()
        self.give(3)
        self.assertTrue(self.until(self.got))
        self.assertEqual(self.got(), ['d3'])

    def test_one_given_while_the_first_answer_was_missing_counts(self):
        self.d.set_key(KEY)
        self.s.fail = (500, {}, {})
        self.d.start()
        time.sleep(1.2)  # the service's clock only shows whole seconds
        self.give(1)
        self.s.fail = None
        self.assertTrue(self.until(self.got, 6))

    def test_clocks_far_apart(self):
        self.s.ahead = -7200
        self.give(1, ago=5)
        self.begin()
        self.give(2)
        self.assertTrue(self.until(self.got))
        self.assertEqual(self.got(), ['d2'])

    def test_payment_that_took_a_while(self):
        self.begin()
        self.give(1, ago=400, status='SUCCESS')  # made as a QR code minutes ago, paid just now
        self.assertTrue(self.until(self.got))
        self.assertFalse(self.d.poll('', 0)['items'][0]['late'])

    def test_unpaid_waits_until_it_is_paid(self):
        self.give(1, ago=5, status='PENDING')
        self.begin()
        time.sleep(.2)
        self.assertEqual(self.got(), [])
        self.s.list[0]['status'] = 'SUCCESS'
        self.assertTrue(self.until(self.got))

    def test_many_at_once_in_their_order(self):
        self.begin()
        for n in range(130):
            self.give(n)
        self.assertTrue(self.until(lambda: len(self.got()) == 130, 6))
        self.assertEqual(self.got()[:3], ['d0', 'd1', 'd2'])

    def test_newest_first_is_turned_round(self):
        self.begin()
        self.give(1, ago=3)
        self.give(2, ago=1)
        self.s.list.reverse()
        self.assertTrue(self.until(lambda: len(self.got()) == 2))
        self.assertEqual(self.got(), ['d1', 'd2'])

    def test_other_ways_to_wrap_the_list(self):
        for wrap in (lambda r: {'items': r, 'total': len(r)}, lambda r: {'donations': r}, lambda r: {'data': r, 'meta': {}}):
            self.s.wrap, self.s.list = wrap, []
            self.d = self.reader()
            self.begin()
            self.give(1, '25.50')
            self.assertTrue(self.until(self.got))
            self.assertEqual(self.d.poll('', 0)['items'][0]['amount'], 25.5)
            self.d.stop()

    def test_unknown_answer_is_said_without_private_values(self):
        self.s.wrap = lambda r: [{'who': 'น้องลับ', 'baht': 500}]
        self.d.set_key(KEY)
        self.d.start()
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'odd'))
        a = self.d.poll('', 0)
        self.assertIn('baht', a['fields'])
        self.assertNotIn('น้องลับ', json.dumps(a, ensure_ascii=False))

    def test_strange_values(self):
        self.begin()
        self.give(1, 'x')
        self.give(2, -5)
        self.give(3, 10 ** 12)
        self.give(4, 20, donatorName=None, donateMessage={'a': 1}, createdAt='yesterday')
        self.give(5, 20, donatorName='น' * 500)
        self.assertTrue(self.until(lambda: len(self.got()) >= 2))
        time.sleep(.2)
        items = self.d.poll('', 0)['items']
        self.assertEqual([i['id'] for i in items], ['d4', 'd5'])
        self.assertEqual((items[0]['name'], items[0]['message']), ('', ''))
        self.assertLessEqual(len(items[1]['name']), 60)

    def test_page_gets_only_what_it_has_not_seen(self):
        self.begin()
        self.give(1)
        self.assertTrue(self.until(self.got))
        a = self.d.poll('', 0)
        self.assertEqual(self.d.poll(a['session'], a['seq'])['items'], [])
        self.give(2)
        self.assertTrue(self.until(lambda: self.d.poll(a['session'], a['seq'])['items']))
        self.assertEqual([i['id'] for i in self.d.poll(a['session'], a['seq'])['items']], ['d2'])
        self.assertEqual(len(self.d.poll('another start of the app', 99)['items']), 2)

    def test_off_and_on_again_skips_what_came_between(self):
        self.begin()
        self.d.stop()
        time.sleep(.1)
        self.give(1, ago=1)
        time.sleep(1.2)
        self.d.start()
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'ok'))
        self.give(2)
        self.assertTrue(self.until(self.got))
        self.assertEqual(self.got(), ['d2'])

    # ---- trouble ----
    def test_outage_loses_nothing(self):
        self.begin()
        self.s.fail = (502, {}, {})
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'down'))
        self.give(1)
        self.s.fail = None
        self.assertTrue(self.until(self.got, 6))

    def test_after_a_long_sleep_old_ones_are_marked(self):
        self.begin()
        self.give(1, ago=3 * 3600)
        self.d._last_ok -= 4 * 3600  # as if nothing had been read for four hours
        self.assertTrue(self.until(self.got))
        self.assertTrue(self.d.poll('', 0)['items'][0]['late'])

    def test_limit_is_respected(self):
        self.begin()
        self.s.fail = (429, {'Retry-After': '1'}, {'statusCode': 429})
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'limit'))
        time.sleep(.1)
        n = len(self.s.asked)
        time.sleep(.6)
        self.assertEqual(len(self.s.asked), n)
        self.s.fail = None
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'ok', 3))

    def test_withdrawn_key_stops_asking(self):
        self.begin()
        self.s.fail = (401, {}, {'statusCode': 401})
        self.assertTrue(self.until(lambda: self.d.poll('', 0)['link'] == 'key'))
        time.sleep(.1)
        n = len(self.s.asked)
        time.sleep(.4)
        self.assertEqual(len(self.s.asked), n)

    def test_starting_twice_asks_once(self):
        self.begin()
        self.d.start()
        self.d.start()
        time.sleep(.1)
        n = len(self.s.asked)
        time.sleep(1)
        self.assertLess(len(self.s.asked) - n, 26)

    def test_usual_pace_is_below_the_limit(self):
        self.assertLessEqual(60 / donations.EVERY, 30)  # 60 a minute are allowed

    def test_only_https_by_default(self):
        self.assertTrue(donations.URL.startswith('https://api.easydonate.app/'))
        self.begin()
        self.assertTrue(all('python' not in a['agent'].lower() and KEY not in a['path'] for a in self.s.asked))


if __name__ == '__main__':
    unittest.main()
