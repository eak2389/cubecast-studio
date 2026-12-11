"""Generate examples/cubecast-template.bbmodel, the CubeCast model-standard example.

A Blockbench "free" (per-face UV) model with Minecraft player proportions,
facing north (-Z). The character's right side is +X, as in every Blockbench
player model. Stdlib only.
"""
import base64
import colorsys
import json
import os
import struct
import uuid
import zlib

TEX = 64
NAMESPACE = uuid.UUID('6f0d3a52-7c1e-4e0b-9a55-3c0b1c2a7e11')  # stable uuids -> stable output
FACE_Z = -4.05                  # head's north face is z = -4; parts sit 0.05 in front of it
THICK = 0.01
PACK_RECT = (56, 16, 64, 48)    # free corner of the player-skin layout, for face parts

# Standard skin layout offsets: (base, outer layer)
SKIN_UV = {
    'Head': ((0, 0), (32, 0)),
    'Body': ((16, 16), (16, 32)),
    'RightArm': ((40, 16), (40, 32)),
    'LeftArm': ((32, 48), (48, 48)),
    'RightLeg': ((0, 16), (0, 32)),
    'LeftLeg': ((16, 48), (0, 48)),
}
# name -> (from, to, pivot, outer-layer inflate)
BODY = {
    'Head': ((-4, 24, -4), (4, 32, 4), (0, 24, 0), 0.5),
    'Body': ((-4, 12, -2), (4, 24, 2), (0, 12, 0), 0.25),
    'RightArm': ((4, 12, -2), (8, 24, 2), (6, 24, 0), 0.25),
    'LeftArm': ((-8, 12, -2), (-4, 24, 2), (-6, 24, 0), 0.25),
    'RightLeg': ((0, 0, -2), (4, 12, 2), (2, 12, 0), 0.25),
    'LeftLeg': ((-4, 0, -2), (0, 12, 2), (-2, 12, 0), 0.25),
}
BASE_COLOURS = {
    'Head': (236, 196, 160), 'Body': (70, 120, 200), 'RightArm': (236, 196, 160),
    'LeftArm': (236, 196, 160), 'RightLeg': (60, 60, 140), 'LeftLeg': (60, 60, 140),
}
LIMB_LOCATORS = {
    'RightArm': 'RightElbow', 'LeftArm': 'LeftElbow',
    'RightLeg': 'RightKnee', 'LeftLeg': 'LeftKnee',
}
EYE_PARTS = [('EyeBack', 2, 1), ('Pupil', 1, 1), ('EyeClosed', 2, 1),
             ('EyeHalf', 2, 1), ('EyeHappy', 2, 1), ('EyeSad', 2, 1)]
MOUTH_PARTS = [('MouthClosed', 4, 1), ('MouthOpen', 4, 2), ('MouthOpenSmall', 4, 1),
               ('MouthSmile', 4, 1), ('MouthSad', 4, 1), ('MouthAngry', 4, 1),
               ('MouthSurprised', 2, 2), ('MouthA', 4, 2), ('MouthI', 4, 1),
               ('MouthU', 2, 1), ('MouthE', 4, 1), ('MouthO', 2, 2)]


_seen = {}


def uid(name):
    """Deterministic uuid; the same name used twice (EyeBack in both eyes) still gets distinct ids."""
    _seen[name] = _seen.get(name, 0) + 1
    return str(uuid.uuid5(NAMESPACE, '%s#%d' % (name, _seen[name])))


# ---- texture ---------------------------------------------------------------

class Canvas:
    def __init__(self):
        self.px = [[(0, 0, 0, 0)] * TEX for _ in range(TEX)]

    def fill(self, u1, v1, u2, v2, rgb):
        for v in range(int(v1), int(v2)):
            for u in range(int(u1), int(u2)):
                self.px[v][u] = rgb + (255,)

    def png(self):
        raw = b''.join(b'\x00' + b''.join(bytes(p) for p in row) for row in self.px)

        def chunk(tag, data):
            body = tag + data
            return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body))

        return (b'\x89PNG\r\n\x1a\n'
                + chunk(b'IHDR', struct.pack('>IIBBBBB', TEX, TEX, 8, 6, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(raw, 9))
                + chunk(b'IEND', b''))


class Packer:
    """Shelf-packs w*h tiles into PACK_RECT and paints each a distinct colour."""

    def __init__(self, canvas):
        self.canvas = canvas
        self.x0, self.y0, self.x1, self.y1 = PACK_RECT
        self.x, self.y, self.row_h, self.count = self.x0, self.y0, 0, 0

    def tile(self, w, h):
        if self.x + w > self.x1:
            self.x, self.y, self.row_h = self.x0, self.y + self.row_h, 0
        if self.y + h > self.y1:
            raise ValueError('face-part texture area is full')
        u, v = self.x, self.y
        self.x += w
        self.row_h = max(self.row_h, h)
        hue = (self.count * 0.618033988) % 1.0
        sat = 0.9 if self.count % 2 else 0.55
        rgb = tuple(int(c * 255) for c in colorsys.hsv_to_rgb(hue, sat, 0.95))
        self.count += 1
        self.canvas.fill(u, v, u + w, v + h, rgb)
        return [u, v, u + w, v + h]


def box_faces(size, offset, tex=0):
    """Per-face UVs equal to Minecraft Box UV (Blockbench's reversed up/down)."""
    w, h, d = size
    u, v = offset
    return {
        'north': {'uv': [u + d, v + d, u + d + w, v + d + h], 'texture': tex},
        'east': {'uv': [u, v + d, u + d, v + d + h], 'texture': tex},
        'south': {'uv': [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h], 'texture': tex},
        'west': {'uv': [u + d + w, v + d, u + 2 * d + w, v + d + h], 'texture': tex},
        'up': {'uv': [u + d + w, v + d, u + d, v], 'texture': tex},
        'down': {'uv': [u + d + 2 * w, v, u + d + w, v + d], 'texture': tex},
    }


# ---- model -----------------------------------------------------------------

def cube(name, frm, to, faces, origin=None, inflate=0):
    return {
        'name': name, 'type': 'cube', 'uuid': uid('el:' + name),
        'box_uv': False, 'rescale': False, 'locked': False, 'export': True,
        'from': list(frm), 'to': list(to), 'origin': list(origin or frm),
        'rotation': [0, 0, 0], 'inflate': inflate, 'color': 0, 'faces': faces,
    }


def locator(name, position):
    return {'name': name, 'type': 'locator', 'uuid': uid('el:' + name),
            'position': list(position), 'rotation': [0, 0, 0]}


def group(name, origin, children):
    return {'name': name, 'uuid': uid('grp:' + name), 'origin': list(origin),
            'rotation': [0, 0, 0], 'color': 0, 'export': True, 'isOpen': True,
            'visibility': True, 'autouv': 0, 'children': children}


def front_faces(rect):
    faces = {side: {'uv': [0, 0, 0, 0], 'texture': None}
             for side in ('east', 'south', 'west', 'up', 'down')}
    faces['north'] = {'uv': rect, 'texture': 0}
    return {'north': faces.pop('north'), **faces}


def build_template():
    _seen.clear()
    canvas = Canvas()
    packer = Packer(canvas)
    elements = []

    def add(el):
        elements.append(el)
        return el['uuid']

    def face_part(name, x1, y1, x2, y2, layer=0, size=None):
        w, h = size or (x2 - x1, y2 - y1)
        rect = packer.tile(int(w), int(h))
        z = FACE_Z - THICK * layer
        return add(cube(name, (x1, y1, z - THICK), (x2, y2, z), front_faces(rect)))

    # body parts, each with its base cube and inflated outer layer
    body_groups = {}
    for name, (frm, to, pivot, inflate) in BODY.items():
        base_uv, outer_uv = SKIN_UV[name]
        size = [t - f for f, t in zip(frm, to)]
        r, g, b = BASE_COLOURS[name]
        w, h, d = size
        u, v = base_uv
        for ru, rv, rw, rh in ((u + d, v, 2 * w, d), (u, v + d, 2 * d + 2 * w, h)):
            canvas.fill(ru, rv, ru + rw, rv + rh, (r, g, b))
        children = [add(cube(name, frm, to, box_faces(size, base_uv), pivot)),
                    add(cube(name + 'Outer', frm, to, box_faces(size, outer_uv), pivot, inflate))]
        if name in LIMB_LOCATORS:
            mid = [(frm[0] + to[0]) / 2, (frm[1] + to[1]) / 2, 0]
            children.append(add(locator(LIMB_LOCATORS[name], mid)))
        body_groups[name] = group(name, pivot, children)

    # face parts, all inside Head
    face = []
    for side, sx in (('Right', 1), ('Left', -1)):
        cx = 2 * sx
        kids = []
        for part, w, h in EYE_PARTS:
            layer = 1 if part == 'Pupil' else 0
            kids.append(face_part(part, cx - w / 2, 27.5 - h / 2, cx + w / 2, 27.5 + h / 2, layer))
        face.append(group('Eye' + side, (cx, 27.5, FACE_Z), kids))
    for side, sx in (('Right', 1), ('Left', -1)):
        cx = 2 * sx
        face.append(group('Brow' + side, (cx, 29, FACE_Z),
                          [face_part('Brow' + side + 'Bar', cx - 1.5, 28.75, cx + 1.5, 29.75, size=(3, 1))]))
    mouth_kids = []
    for part, w, h in MOUTH_PARTS:
        mouth_kids.append(face_part(part, -w / 2, 25.5 - h / 2, w / 2, 25.5 + h / 2))
    face.append(group('Mouth', (0, 25.5, FACE_Z), mouth_kids))
    face.append(group('Blush', (0, 26, FACE_Z),
                      [face_part('BlushBar', -3, 26, 3, 27, layer=2, size=(6, 1))]))
    face.append(group('Tears', (0, 26.5, FACE_Z),
                      [face_part('TearsBar', -3, 26.5, 3, 27, layer=3, size=(6, 1))]))
    face.append(group('Sweat', (3.5, 30, FACE_Z),
                      [face_part('SweatDrop', 3, 29, 4, 31, layer=2, size=(1, 2))]))
    face.append(group('Anger', (3, 30.5, FACE_Z),
                      [face_part('AngerMark', 2, 30, 4, 32, layer=3, size=(2, 2))]))

    # item hidden at start: a 8x1x8 hat slab over the head, one tile on every face
    hat_tile = packer.tile(2, 2)
    hat_faces = {s: {'uv': hat_tile, 'texture': 0} for s in ('north', 'east', 'south', 'west', 'up', 'down')}
    hat = add(cube('ItemHatCube', (-4.5, 32.5, -4.5), (4.5, 33.5, 4.5), hat_faces))
    face.append(group('ItemHat', (0, 32.5, 0), [hat]))

    body_groups['Head']['children'] += face

    texture = {
        'path': '', 'name': 'cubecast_template.png', 'folder': '', 'namespace': '', 'id': '0',
        'particle': False, 'render_mode': 'default', 'render_sides': 'auto', 'frame_time': 1,
        'frame_order_type': 'loop', 'frame_order': '', 'frame_interpolate': False,
        'visible': True, 'internal': True, 'saved': True, 'uuid': uid('texture'),
        'width': TEX, 'height': TEX, 'uv_width': TEX, 'uv_height': TEX,
        'source': 'data:image/png;base64,' + base64.b64encode(canvas.png()).decode('ascii'),
    }
    return {
        'meta': {'format_version': '4.10', 'model_format': 'free', 'box_uv': False},
        'name': 'cubecast-template',
        'model_identifier': '',
        'visible_box': [1, 1, 0],
        'variable_placeholders': '',
        'resolution': {'width': TEX, 'height': TEX},
        'elements': elements,
        'outliner': [body_groups[n] for n in BODY],
        'textures': [texture],
    }


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, 'examples', 'cubecast-template.bbmodel')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(build_template(), f, indent=1)
        f.write('\n')
    print('wrote', out)


if __name__ == '__main__':
    main()
