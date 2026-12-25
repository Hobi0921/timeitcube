"""Draws the app icons: a 3x3 cube seen from its corner. Needs Pillow. Run: python tools/make-icons.py"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).parent.parent / 'assets'
SIZE = 1024
SS = 4  # draw larger, then shrink for smooth edges
BG = (15, 17, 21, 255)
WHITE = (255, 255, 255)
C30 = math.cos(math.pi / 6)
# Each face: directions of "right" and "down" on screen from the near corner of the cube, then its colour.
# These are the real colours of a cube held white up, green in front.
# The grid runs away from that corner, which sits in the middle of the icon.
FACES = [
    ((-C30, -0.5), (C30, -0.5), (248, 250, 252)),  # top
    ((-C30, -0.5), (0, 1), (34, 197, 94)),  # left
    ((C30, -0.5), (0, 1), (239, 68, 68)),  # right
]


def rounded(u, v, cell, inset, radius):
    """Outline of one sticker, in face units."""
    a, b = inset, cell - inset
    points = []
    for cx, cy, start in [(b - radius, b - radius, 0), (a + radius, b - radius, 90), (a + radius, a + radius, 180), (b - radius, a + radius, 270)]:
        for step in range(13):
            t = math.radians(start + step * 7.5)
            points.append((u + cx + radius * math.cos(t), v + cy + radius * math.sin(t)))
    return points


def cube(edge, colours=None, alphas=(255, 255, 255)):
    """A transparent icon with a cube whose edges are `edge` pixels long."""
    img = Image.new('RGBA', (SIZE * SS, SIZE * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cell = edge / 3
    for (right, down, colour), alpha in zip(FACES, alphas):
        for i in range(3):
            for j in range(3):
                outline = rounded(i * cell, j * cell, cell, cell * 0.055, cell * 0.17)
                draw.polygon(
                    [((SIZE / 2 + x * right[0] + y * down[0]) * SS, (SIZE / 2 + x * right[1] + y * down[1]) * SS) for x, y in outline],
                    fill=(*(colours or colour), alpha),
                )
    return img.resize((SIZE, SIZE), Image.LANCZOS)


def on_background(img):
    return Image.alpha_composite(Image.new('RGBA', img.size, BG), img).convert('RGB')


# Launchers may crop everything outside the middle 66 of 108 units, a circle of radius 313 here.
cube(300).save(ASSETS / 'android-icon-foreground.png')
# Themed icons use one colour, so the faces differ in opacity.
cube(300, WHITE, (255, 175, 105)).save(ASSETS / 'android-icon-monochrome.png')
full = on_background(cube(410))
full.save(ASSETS / 'icon.png')
full.resize((512, 512), Image.LANCZOS).save(ASSETS / 'play-store-icon.png')
full.resize((48, 48), Image.LANCZOS).save(ASSETS / 'favicon.png')
