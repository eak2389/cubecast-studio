import base64
import struct
import unittest

from tools.make_cubecast_template import build_template


def norm(name):
    return name.lower().replace(' ', '').replace('_', '').replace('-', '')


def walk_groups(nodes, parent=None):
    """Yield (group, parent_group) for every group in an outliner list."""
    for node in nodes:
        if isinstance(node, dict):
            yield node, parent
            yield from walk_groups(node['children'], node)


class TemplateTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.model = build_template()
        cls.groups = {norm(g['name']): g for g, _ in walk_groups(cls.model['outliner'])}
        cls.elements = {e['uuid']: e for e in cls.model['elements']}

    def child_names(self, group_name):
        group = self.groups[group_name]
        return {norm(c['name']) if isinstance(c, dict) else norm(self.elements[c]['name'])
                for c in group['children']}

    def test_body_groups(self):
        for name in 'head body rightarm leftarm rightleg leftleg eyeright eyeleft mouth'.split():
            self.assertIn(name, self.groups)

    def test_eye_children(self):
        want = {'eyeback', 'pupil', 'eyeclosed', 'eyehalf', 'eyehappy', 'eyesad'}
        for eye in ('eyeright', 'eyeleft'):
            self.assertTrue(want <= self.child_names(eye), eye)

    def test_mouth_children(self):
        want = ('mouthclosed mouthopen mouthopensmall mouthsmile mouthsad mouthangry '
                'mouthsurprised moutha mouthi mouthu mouthe moutho').split()
        self.assertTrue(set(want) <= self.child_names('mouth'))

    def test_extra_groups(self):
        for name in 'browright browleft blush tears sweat anger itemhat'.split():
            self.assertIn(name, self.groups)

    def test_face_groups_are_inside_head(self):
        inside = {norm(g['name']) for g, parent in walk_groups(self.model['outliner'])
                  if parent and norm(parent['name']) == 'head'}
        for name in 'eyeright eyeleft mouth browright browleft blush tears sweat anger itemhat'.split():
            self.assertIn(name, inside)

    def test_locators_inside_limbs_at_middle_height(self):
        pairs = {'rightelbow': 'rightarm', 'leftelbow': 'leftarm',
                 'rightknee': 'rightleg', 'leftknee': 'leftleg'}
        for loc_name, limb in pairs.items():
            limb_group = self.groups[limb]
            locs = [self.elements[c] for c in limb_group['children']
                    if isinstance(c, str) and self.elements[c]['type'] == 'locator'
                    and norm(self.elements[c]['name']) == loc_name]
            self.assertEqual(len(locs), 1, loc_name)
            cubes = [self.elements[c] for c in limb_group['children']
                     if isinstance(c, str) and self.elements[c]['type'] == 'cube']
            base = cubes[0]
            middle = (base['from'][1] + base['to'][1]) / 2
            self.assertEqual(locs[0]['position'][1], middle)

    def test_right_side_is_plus_x_and_faces_north(self):
        def base_cube(group):
            return next(self.elements[c] for c in self.groups[group]['children']
                        if isinstance(c, str) and self.elements[c]['type'] == 'cube')
        self.assertGreater(base_cube('rightarm')['from'][0], 0)
        self.assertLess(base_cube('leftarm')['to'][0], 0)
        eye = self.elements[next(c for c in self.groups['eyeright']['children']
                                 if self.elements[c]['name'].lower() == 'eyeback')]
        self.assertLess(eye['to'][2], base_cube('head')['from'][2])  # in front, towards -Z

    def test_pupil_centred_on_eyeback(self):
        eye = self.groups['eyeright']
        by_name = {self.elements[c]['name'].lower(): self.elements[c] for c in eye['children']}
        back, pupil = by_name['eyeback'], by_name['pupil']
        self.assertEqual([back['to'][0] - back['from'][0], back['to'][1] - back['from'][1]], [2, 1])
        self.assertEqual([pupil['to'][0] - pupil['from'][0], pupil['to'][1] - pupil['from'][1]], [1, 1])
        for axis in (0, 1):
            self.assertAlmostEqual((pupil['from'][axis] + pupil['to'][axis]) / 2,
                                   (back['from'][axis] + back['to'][axis]) / 2)

    def test_texture_is_embedded_64_png(self):
        tex = self.model['textures'][0]
        prefix = 'data:image/png;base64,'
        self.assertTrue(tex['source'].startswith(prefix))
        png = base64.b64decode(tex['source'][len(prefix):])
        self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
        self.assertEqual(struct.unpack('>II', png[16:24]), (64, 64))
        self.assertEqual((tex['uv_width'], tex['uv_height']), (64, 64))

    def test_free_format_per_face_uv(self):
        self.assertEqual(self.model['meta']['model_format'], 'free')
        self.assertFalse(self.model['meta']['box_uv'])

    def test_every_element_uuid_unique_and_referenced_once(self):
        uuids = [e['uuid'] for e in self.model['elements']]
        self.assertEqual(len(uuids), len(set(uuids)))
        refs = []
        for g, _ in walk_groups(self.model['outliner']):
            refs += [c for c in g['children'] if isinstance(c, str)]
        refs += [c for c in self.model['outliner'] if isinstance(c, str)]
        self.assertEqual(sorted(refs), sorted(uuids))
        group_uuids = [g['uuid'] for g, _ in walk_groups(self.model['outliner'])]
        self.assertEqual(len(group_uuids), len(set(group_uuids)))
        self.assertFalse(set(group_uuids) & set(uuids))


if __name__ == '__main__':
    unittest.main()
