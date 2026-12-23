"""Highlight coordinates remain on the screenshot after camera crop and containment."""
import unittest
from render import focus_rectangle


class DemoFocusTests(unittest.TestCase):
    def test_target_uses_picture_offset_and_actual_scale(self):
        self.assertEqual(focus_rectangle((1000, 500), (0, 0, 1000, 500),
            (200, 120, 600, 300), (.25, .2, .5, .4)), (350, 180, 650, 300))

    def test_zoomed_highlight_is_clipped_to_visible_picture(self):
        self.assertEqual(focus_rectangle((1000, 500), (100, 50, 800, 400),
            (200, 120, 800, 400), (0, 0, 1, 1)), (200, 120, 1000, 520))

    def test_target_outside_camera_is_not_drawn(self):
        self.assertIsNone(focus_rectangle((1000, 500), (500, 0, 500, 500),
            (200, 120, 500, 500), (0, 0, .2, .2)))

    def test_invalid_target_is_rejected(self):
        with self.assertRaises(ValueError):
            focus_rectangle((1000, 500), (0, 0, 1000, 500), (0, 0, 1000, 500), (.9, 0, .2, .2))


if __name__ == '__main__':
    unittest.main()
