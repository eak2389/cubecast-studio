"""Reads new donations from EasyDonate for the page.

The page never gets the key: it is typed in once, checked, and kept in the app's folder encrypted for this Windows user.
Only one thing is ever asked: the list of donations (a key with the scope read:donations is enough). The page fetches what is
new with poll(), so nothing gets lost while it reloads.
Documentation: https://docs.easydonate.app/developer (at most 60 questions a minute)."""
import ctypes
import datetime
import json
import math
import os
import re
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from ctypes import wintypes
from email.utils import parsedate_to_datetime

URL = 'https://api.easydonate.app/api/v1/donations'
EVERY = 3           # seconds between two questions
SIZE, PAGES = 100, 5
WINDOW = 30 * 60    # look this far back each time: a QR code may be made long before it is paid
UNPAID = re.compile(r'pending|waiting|processing|unpaid|fail|cancel|expire|reject|refund|void|error', re.I)


class _Blob(ctypes.Structure):
    _fields_ = [('size', wintypes.DWORD), ('data', ctypes.POINTER(ctypes.c_char))]


def _crypt(name, raw):
    """CryptProtectData / CryptUnprotectData: only the same Windows user can read it again."""
    fn, free = getattr(ctypes.WinDLL('crypt32'), name), ctypes.WinDLL('kernel32').LocalFree
    fn.argtypes = [ctypes.POINTER(_Blob), ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_Blob)]
    free.argtypes = [ctypes.c_void_p]
    buf = ctypes.create_string_buffer(raw, len(raw))
    a, b = _Blob(len(raw), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), _Blob()
    if not fn(ctypes.byref(a), None, None, None, None, 1, ctypes.byref(b)):  # 1: never show a window
        raise OSError(name + ' failed')
    try:
        return ctypes.string_at(b.data, b.size)
    finally:
        free(b.data)


class Trouble(Exception):
    def __init__(self, why, wait=0):
        super().__init__(why)
        self.why, self.wait = why, wait


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):  # the key must not travel to another address
        return None


def _text(v, most):
    return re.sub(r'\s+', ' ', v).strip()[:most] if isinstance(v, str) else ''


def _amount(v):
    try:
        n = float(v) if isinstance(v, (int, float, str)) and not isinstance(v, bool) else math.nan
    except ValueError:
        return None
    return (int(n) if n == int(n) else round(n, 2)) if math.isfinite(n) and 0 < n <= 1e7 else None


def _time(v):
    try:
        d = datetime.datetime.fromisoformat(v.replace('Z', '+00:00'))
        return (d if d.tzinfo else d.replace(tzinfo=datetime.timezone.utc)).timestamp()
    except (AttributeError, ValueError):
        return None


def _rows(body):
    """The list in the answer, however it is wrapped; None when there is none."""
    for _ in range(3):
        if isinstance(body, list):
            return body
        if not isinstance(body, dict):
            return None
        body = next((body[k] for k in ('data', 'items', 'donations', 'donates', 'results', 'rows', 'list') if isinstance(body.get(k), (list, dict))), None)
    return body if isinstance(body, list) else None


def _read(row):
    """One donation as the page gets it, or None when it isn't one."""
    first = lambda *names: next((row[n] for n in names if row.get(n) is not None), None)
    ident = first('id', 'referenceNo', '_id')
    if not isinstance(ident, (str, int)) or 'amount' not in row:
        return None
    return {'id': str(ident)[:100], 'amount': _amount(row['amount']), 'name': _text(first('donatorName', 'donorName', 'name'), 60),
            'message': _text(first('donateMessage', 'message'), 255), 'time': _time(first('createdAt', 'time', 'created_at')),
            'paid': not UNPAID.search(str(first('status', 'paymentStatus', 'state') or ''))}


class DonationReader:
    def __init__(self, key_file, url=URL, every=EVERY):
        self._file, self._url, self._every = key_file, url, every
        self._opener = urllib.request.build_opener(_NoRedirect)
        self._lock, self._session, self._items, self._seq = threading.Lock(), secrets.token_hex(6), [], 0
        self._link, self._fields, self._stop, self._key, self._last_ok = 'off', '', None, None, 0
        try:
            with open(key_file, 'rb') as f:
                self._key = _crypt('CryptUnprotectData', f.read()).decode('ascii')
        except (OSError, UnicodeDecodeError):
            pass

    # ---- called by the page ----
    def set_key(self, key):
        key = key.strip() if isinstance(key, str) else ''
        if not re.fullmatch(r'[A-Za-z0-9_.\-]{12,2000}', key):
            return {'ok': False, 'why': 'key'}
        try:
            self._ask(key, time.time() - 60, 1)
        except Trouble as e:
            return {'ok': False, 'why': e.why}
        try:
            with open(self._file + '.part', 'wb') as f:
                f.write(_crypt('CryptProtectData', key.encode('ascii')))
            os.replace(self._file + '.part', self._file)
        except OSError:
            return {'ok': False, 'why': 'file'}
        running = self._stop is not None
        self.stop()
        self._key = key
        if running:
            self.start()
        return {'ok': True}

    def forget_key(self):
        self.stop()
        self._key = None
        try:
            os.unlink(self._file)
        except FileNotFoundError:
            pass

    def start(self):
        with self._lock:
            if self._stop or not self._key:
                return
            self._stop, self._link = threading.Event(), 'starting'
            threading.Thread(target=self._run, args=(self._stop, self._key), daemon=True).start()

    def stop(self):
        with self._lock:
            if self._stop:
                self._stop.set()
            self._stop, self._link = None, 'off'

    def poll(self, session, seq):
        with self._lock:
            new = self._items if session != self._session else [i for i in self._items if i['seq'] > seq]
            return {'session': self._session, 'seq': self._seq, 'link': self._link, 'fields': self._fields if self._link == 'odd' else '', 'hasKey': bool(self._key), 'items': list(new)}

    # ---- the questions ----
    def _ask(self, key, since, page):
        """-> (rows, the service's own time)"""
        when = datetime.datetime.fromtimestamp(since, datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
        req = urllib.request.Request(self._url + '?' + urllib.parse.urlencode({'size': SIZE, 'page': page, 'startDate': when}),
                                     headers={'Authorization': 'Bearer ' + key, 'Accept': 'application/json', 'User-Agent': 'CubeCastStudio'})
        try:
            with self._opener.open(req, timeout=10) as a:
                body, date = a.read(8_000_000), a.headers.get('Date')
        except urllib.error.HTTPError as e:
            e.close()
            if e.code == 429:
                raise Trouble('limit', self._pause(e.headers))
            raise Trouble({401: 'key', 403: 'scope'}.get(e.code, 'offline'))
        except (OSError, ValueError):  # no internet, too slow, broken off
            raise Trouble('offline')
        try:
            rows = _rows(json.loads(body))
        except ValueError:
            rows = None
        if rows is None:
            raise Trouble('odd')
        try:
            now = parsedate_to_datetime(date).timestamp()
        except (TypeError, ValueError):
            now = time.time()
        return rows, now

    @staticmethod
    def _pause(headers):
        for name in ('Retry-After', 'X-RateLimit-Reset'):
            try:
                n = float(headers.get(name))
            except (TypeError, ValueError):
                continue
            n = n / 1000 if n > 1e11 else n  # milliseconds
            return min(max(n - time.time() if n > 1e9 else n, 1), 120)
        return 30

    def _run(self, stop, key):
        begun, seen, ahead, wait, failed = time.monotonic(), set(), None, 0, 0
        self._last_ok = 0
        while not stop.wait(wait):
            wait = self._every
            try:
                # the service's clock counts; before its first answer this computer's has to do
                guess = time.time() + (ahead or 0)
                since, rows = min(guess, self._last_ok or guess) - WINDOW, []
                for page in range(1, PAGES + 1):
                    got, now = self._ask(key, since, page)
                    if ahead is None and abs(now - time.time()) > 120:  # this computer's clock is wrong: ask again with the right time
                        ahead = now - time.time()
                        since = now - WINDOW
                        got, now = self._ask(key, since, page)
                    ahead = now - time.time()
                    rows += got
                    if len(got) < SIZE:
                        break
                self._take(stop, rows, seen, now, now - (time.monotonic() - begun) if not self._last_ok else None)
                self._last_ok, failed = now, 0
            except Trouble as e:
                failed += 1
                self._say(stop, e.why)
                if e.why in ('key', 'scope'):
                    return
                wait = e.wait or min(self._every * 2 ** min(failed, 4), 30)

    def _say(self, stop, link):
        with self._lock:
            if self._stop is stop:
                self._link = link

    def _take(self, stop, rows, seen, now, begun):
        """begun: when the reader was started, given only with the first answer: what is older has been there before."""
        read = [(_read(r) if isinstance(r, dict) else None) for r in rows]
        if rows and not any(read):
            self._fields = ', '.join(sorted(map(str, rows[0]))[:30]) if isinstance(rows[0], dict) else type(rows[0]).__name__  # names only, no values
            raise Trouble('odd')
        new = []
        for d in read:
            if not d or d['id'] in seen or not d['paid']:
                continue
            seen.add(d['id'])
            if d['amount'] is None or begun is not None and (d['time'] is None or d['time'] < begun - 1):
                continue
            new.append(d)
        new.sort(key=lambda d: d['time'] or now)
        with self._lock:
            if self._stop is not stop:
                return
            self._link = 'ok'
            for d in new:
                self._seq += 1
                at = d['time'] or now
                self._items.append({'seq': self._seq, 'id': d['id'], 'amount': d['amount'], 'name': d['name'], 'message': d['message'], 'late': now - at > WINDOW,
                                    'at': round((at - now + time.time()) * 1000)})
            del self._items[:-500]
