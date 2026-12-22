"""Tests for desktop/build.py. Run from the repo root: python -m unittest desktop.test_build -v"""
import io
import os
import tempfile
import unittest
from unittest import mock

from desktop import build


class CutOff(io.BytesIO):
    """A download whose connection drops after the first piece."""
    def read(self, n=-1):
        if self.tell():
            raise ConnectionError('cut off')
        return super().read(4)


class VendorTest(unittest.TestCase):
    def test_cut_off_download_is_not_kept(self):
        # three.module.js is here already and imports a second file, whose download breaks off
        with tempfile.TemporaryDirectory() as vendor:
            for rel in build.FILES:
                os.makedirs(os.path.dirname(os.path.join(vendor, rel)), exist_ok=True)
                with open(os.path.join(vendor, rel), 'w') as f:
                    f.write("import { a } from './three.core.js';" if rel.endswith('three.module.js') else 'x')
            dep = os.path.join(vendor, 'three/build/three.core.js')
            answer = CutOff(b'half of a file')
            answer.info = lambda: {}
            with mock.patch.object(build, 'VENDOR', vendor), mock.patch('urllib.request.urlopen', return_value=answer), mock.patch('builtins.print'):
                self.assertRaises(ConnectionError, build.fetch_vendor)
            self.assertFalse(os.path.exists(dep), 'the next build would pack the broken file')


class PageTest(unittest.TestCase):
    def test_page_loads_nothing_from_the_internet(self):
        with tempfile.TemporaryDirectory() as tmp:
            vendor, app = os.path.join(tmp, 'vendor'), os.path.join(tmp, 'app')
            os.makedirs(vendor)
            with mock.patch.object(build, 'VENDOR', vendor), mock.patch.object(build, 'APP', app):
                build.make_page()  # exits with a message when an address in index.html has no local copy
            with open(os.path.join(app, 'index.html'), encoding='utf-8') as f:
                self.assertNotIn('cdn.jsdelivr.net', f.read())


if __name__ == '__main__':
    unittest.main()
