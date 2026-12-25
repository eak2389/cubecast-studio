"""Run the page checks in headless Edge, a few files at the same time. From the repo root:

    python checks/run.py                  every check
    python checks/run.py vowel robust     only the files whose name contains one of these

Each file gets its own Edge with an empty temporary profile, so your own settings are never touched.
Needs Windows with Edge and an internet connection (three.js comes from the CDN). Standard library only.
"""
import glob
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = sorted(glob.glob(os.path.join(ROOT, 'checks', '*.js'))) + [os.path.join(ROOT, 'desktop', 'check_hotkeys_page.js')]
TIMEOUT = 120  # seconds for one file
AT_ONCE = 3    # more pages than this at the same time slow each other down, and the timing checks then fail for no reason
MIN_FPS = 25   # with fewer frames per second than this the timing checks mean nothing

# added to the page: wait for the app, measure the frame rate, run one check file, send the result back
INJECT = '''<script type="module">
const file = new URLSearchParams(location.search).get('check'), send = d => fetch('/result?check=' + file, { method: 'POST', body: JSON.stringify(d) });
if (file) try {
  for (let i = 0; i < 300 && !window.__cubecast; i++) await new Promise(r => setTimeout(r, 100));
  if (sessionStorage.started) throw new Error('the page reloaded during the checks');
  __cubecast.state.idleOn = false; // an idle move could begin in the middle of a check
  sessionStorage.started = 1; await new Promise(r => setTimeout(r, 500));
  const fps = await new Promise(r => { let n = 0; const t0 = performance.now(), f = () => { n++; const d = performance.now() - t0; d > 1000 ? r(Math.round(n * 1000 / d)) : requestAnimationFrame(f); }; f(); });
  const results = await (0, eval)(await (await fetch(file, { cache: 'no-store' })).text());
  await send({ fps, results });
} catch (e) { await send({ error: String(e.stack || e) }); }
</script></body>'''

results, arrived = {}, threading.Condition()


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=ROOT)

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path.split('?')[0] != '/':
            return super().do_GET()
        with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as f:
            page = f.read().replace('</body>', INJECT).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(page)))
        self.end_headers()
        self.wfile.write(page)

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        with arrived:
            results.setdefault(self.path.split('check=')[1], data)
            arrived.notify_all()
        self.send_response(204)
        self.end_headers()


def find_edge():
    for base in (os.environ.get('ProgramFiles(x86)'), os.environ.get('ProgramFiles'), os.environ.get('LOCALAPPDATA')):
        exe = os.path.join(base or '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
        if os.path.exists(exe):
            return exe
    sys.exit('Microsoft Edge not found')


def close_edge(profile):
    """End the Edge that uses this profile. msedge.exe hands over to a new process and exits, so its own process id
    is no use: look for the profile folder in the command lines instead."""
    script = '''for ($i = 0; $i -lt 40; $i++) {
      $p = @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:CHECK_PROFILE) })
      if (!$p) { exit 0 }
      $p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
      Start-Sleep -Milliseconds 300
    }
    exit 1'''
    done = subprocess.run(['powershell', '-NoProfile', '-Command', script], env={**os.environ, 'CHECK_PROFILE': profile}, capture_output=True)
    if done.returncode:
        print(f'WARNING: a hidden Edge is still running with the profile {profile}')


def main():
    sys.stdout.reconfigure(errors='replace')  # results may hold characters this console can't show
    wanted = [os.path.relpath(f, ROOT).replace(os.sep, '/') for f in FILES]
    if sys.argv[1:]:
        wanted = [f for f in wanted if any(a in f for a in sys.argv[1:])]
    if not wanted:
        sys.exit('no check file matches')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    profiles, edge = tempfile.mkdtemp(prefix='cubecast-checks-'), find_edge()

    def run_one(f):
        started = time.monotonic()
        profile = os.path.join(profiles, os.path.basename(f))
        subprocess.Popen(
            [edge, '--headless=new', f'--user-data-dir={profile}', '--no-first-run', '--lang=en-US',
             '--window-size=1280,800', '--autoplay-policy=no-user-gesture-required', f'http://127.0.0.1:{server.server_port}/?check={f}'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            with arrived:
                arrived.wait_for(lambda: f in results, TIMEOUT)
                results.setdefault(f, {'error': f'no answer after {TIMEOUT} s'})['seconds'] = round(time.monotonic() - started)
        finally:
            close_edge(profile)

    try:
        with ThreadPoolExecutor(AT_ONCE) as pool:
            list(pool.map(run_one, wanted))
    finally:
        server.shutdown()
        shutil.rmtree(profiles, ignore_errors=True)
    failed = False
    for f in wanted:
        r = results[f]
        if 'error' in r:
            failed = True
            print(f'ERROR {f}: {r["error"]}')
            continue
        bad = {k: v for k, v in r['results'].items() if v is not True}
        slow = r['fps'] < MIN_FPS
        failed = failed or bool(bad) or slow
        print(f'{"FAIL " if bad else "ok   "} {f}: {len(r["results"]) - len(bad)}/{len(r["results"])} at {r["fps"]} fps, {r["seconds"]} s' + (' - TOO SLOW, timing results mean nothing' if slow else ''))
        for k, v in bad.items():
            print(f'        {k}: {v}')
    sys.exit(failed)


if __name__ == '__main__':
    main()
