"""Build the CubeCast Studio desktop app (Windows .exe).

    python -m venv <short path>\\v ; <short path>\\v\\Scripts\\pip install pywebview pyinstaller pillow
    <short path>\\v\\Scripts\\python.exe desktop\\build.py
(keep the venv on a short path such as C:\\cc\\v — Windows can't load DLLs from very deep folders)

1. copies ../index.html into app/ and points it at local copies of three.js and MediaPipe
2. downloads those libraries once into vendor/ (same files the web version loads from the CDN)
3. draws the app icon
4. packs everything into dist/CubeCast Studio.exe with PyInstaller
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'index.html')
APP = os.path.join(HERE, 'app')
VENDOR = os.path.join(HERE, 'vendor')  # download cache, kept between builds

THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/'
MP_VER = '0.10.14'
MP = f'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@{MP_VER}/'
FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
THAI_FONT = 'https://cdn.jsdelivr.net/npm/@fontsource-variable/noto-sans-thai@5.3.1/files/noto-sans-thai-thai-wght-normal.woff2'

FILES = {
    'three/build/three.module.js': THREE + 'build/three.module.js',
    'three/examples/jsm/controls/OrbitControls.js': THREE + 'examples/jsm/controls/OrbitControls.js',
    'mediapipe/vision_bundle.mjs': MP + 'vision_bundle.mjs',
    'mediapipe/wasm/vision_wasm_internal.js': MP + 'wasm/vision_wasm_internal.js',
    'mediapipe/wasm/vision_wasm_internal.wasm': MP + 'wasm/vision_wasm_internal.wasm',
    'mediapipe/wasm/vision_wasm_nosimd_internal.js': MP + 'wasm/vision_wasm_nosimd_internal.js',
    'mediapipe/wasm/vision_wasm_nosimd_internal.wasm': MP + 'wasm/vision_wasm_nosimd_internal.wasm',
    'mediapipe/face_landmarker.task': FACE_MODEL,
    'mediapipe/pose_landmarker_lite.task': POSE_MODEL,
    'fonts/noto-sans-thai-thai-wght-normal.woff2': THAI_FONT,
}


def fetch(rel, url):
    """Download into vendor/ unless it's there. A download that breaks off leaves only a .part file, never half a library."""
    dst = os.path.join(VENDOR, rel)
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    print('download', url)
    with urllib.request.urlopen(url, timeout=120) as r, open(dst + '.part', 'wb') as f:
        shutil.copyfileobj(r, f)
    os.replace(dst + '.part', dst)


def fetch_vendor():
    for rel, url in FILES.items():
        fetch(rel, url)
    # three.js may split itself into more files; fetch whatever three.module.js imports next to it
    core = os.path.join(VENDOR, 'three/build/three.module.js')
    with open(core, encoding='utf-8') as f:
        deps = re.findall(r"from\s+'\./([\w.]+\.js)'", f.read())
    for dep in deps:
        fetch('three/build/' + dep, THREE + 'build/' + dep)


def make_page():
    with open(SRC, encoding='utf-8') as f:
        html = f.read()
    swaps = [
        ('"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"', '"./vendor/three/build/three.module.js"'),
        ('"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"', '"./vendor/three/examples/jsm/"'),
        ('`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`', "'./vendor/mediapipe/vision_bundle.mjs'"),
        ('`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`', "new URL('./vendor/mediapipe/wasm', location.href).href"),
        ("'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'", "new URL('./vendor/mediapipe/face_landmarker.task', location.href).href"),
        (f"'{POSE_MODEL}'", "new URL('./vendor/mediapipe/pose_landmarker_lite.task', location.href).href"),
        (f'"{THAI_FONT}"', '"./vendor/fonts/noto-sans-thai-thai-wght-normal.woff2"'),
    ]
    for a, b in swaps:
        if a not in html:
            sys.exit(f'build: could not find {a[:70]}… in index.html — update build.py')
        html = html.replace(a, b)
    left = re.findall(r'https://cdn\.jsdelivr\.net[^\s"\'`]*|https://storage\.googleapis\.com[^\s"\'`]*', html)
    if left:
        sys.exit(f'build: still loading from the internet: {left}')
    shutil.rmtree(APP, ignore_errors=True)
    os.makedirs(APP)
    with open(os.path.join(APP, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(html)
    shutil.copy(os.path.join(HERE, 'remote.html'), APP)  # the page a phone gets
    shutil.copytree(VENDOR, os.path.join(APP, 'vendor'))


def make_icon():
    """A little block head: skin face, hair fringe, two eyes — drawn pixel by pixel."""
    from PIL import Image
    px = [
        'HHHHHHHH',
        'HHHHHHHH',
        'HSSSSSSH',
        'SSSSSSSS',
        'SWESSEWS',
        'SSSSSSSS',
        'SSSMMSSS',
        'SSSSSSSS',
    ]
    col = {'H': (243, 166, 150), 'S': (252, 224, 205), 'W': (255, 255, 255), 'E': (70, 60, 90), 'M': (214, 120, 120)}
    img = Image.new('RGBA', (8, 8))
    for y, row in enumerate(px):
        for x, ch in enumerate(row):
            img.putpixel((x, y), col[ch] + (255,))
    big = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    big.paste(img.resize((224, 224), Image.NEAREST), (16, 16))
    big.save(os.path.join(HERE, 'icon.ico'), sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


def pack():
    # PyInstaller's scratch files go to a short temp path: deep folders break Windows' 260-char path limit
    work = os.environ.get('CC_WORK') or os.path.join(tempfile.gettempdir(), 'cubecast-build')
    sep = ';'
    stage = os.path.join(work, 'dist')
    cmd = [sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean', '--onefile', '--windowed',
           '--name', 'CubeCast Studio', '--icon', os.path.join(HERE, 'icon.ico'),
           '--add-data', f'{APP}{sep}app', '--add-data', f'{os.path.join(HERE, "icon.ico")}{sep}.',
           '--distpath', stage, '--workpath', os.path.join(work, 'work'),
           '--specpath', work, os.path.join(HERE, 'main.py')]
    subprocess.run(cmd, check=True, cwd=HERE)
    # Swap the new exe in. If the old one is still open, Windows won't let us overwrite it,
    # but it does let us rename it, so it's moved aside and cleaned up on a later build.
    dist = os.path.join(HERE, 'dist')
    os.makedirs(dist, exist_ok=True)
    exe = os.path.join(dist, 'CubeCast Studio.exe')
    for f in os.listdir(dist):
        if f.endswith('.old.exe'):
            try:
                os.remove(os.path.join(dist, f))
            except OSError:
                pass  # that one is still running too
    if os.path.exists(exe):
        try:
            os.remove(exe)
        except OSError:
            n = 1
            while os.path.exists(os.path.join(dist, f'CubeCast Studio.{n}.old.exe')):
                n += 1
            os.rename(exe, os.path.join(dist, f'CubeCast Studio.{n}.old.exe'))
    shutil.move(os.path.join(stage, 'CubeCast Studio.exe'), exe)


if __name__ == '__main__':
    fetch_vendor()
    make_page()
    make_icon()
    if '--no-exe' not in sys.argv:
        pack()
        print('\nbuilt:', os.path.join(HERE, 'dist', 'CubeCast Studio.exe'))
