"""Makes the very light pink marble table, moon-site/art/table.webp. Needs Pillow, numpy and scipy.
Run from the "resume projects" folder."""
import numpy as np
from PIL import Image
from scipy import ndimage

W, H = 2200, 1400
rng = np.random.default_rng(21)
Y, X = np.mgrid[:H, :W].astype(float)


def noise(size, x=X, y=Y):
    """Smooth noise, size pixels to a blob, about -1 to 1."""
    small = rng.standard_normal((int(H * 2 / size) + 12, int(W * 2 / size) + 12))
    return ndimage.map_coordinates(small, [y / size + 5, x / size + 5], order=3, mode="reflect") / 1.6


def layered(size, steps, x=X, y=Y):
    return sum(noise(size / 2**i, x, y) / 1.9**i for i in range(steps))


def veins(gap, wander, rough, width, angle):
    """Cracks that run one way across the slab, forking and fading. width is in pixels."""
    a = np.deg2rad(angle)
    across = X * np.sin(a) + Y * np.cos(a) + wander * layered(620, 2) + rough * layered(120, 5)
    far = np.abs((across / gap + .5) % 1 - .5) * gap
    thick = width * np.clip(.55 + .8 * noise(170), .12, 2)
    there = np.clip(.15 + 1.3 * noise(420), 0, 1)
    return np.exp(-(far / thick) ** 1.3) * there, np.exp(-far / (thick * 16)) * there


rgb = np.array([252, 245, 243.]) + layered(520, 5)[..., None] * np.array([1.6, 3.4, 3.2])
crystal = ndimage.gaussian_filter(rng.standard_normal((H, W)), .8)
rgb += crystal[..., None] * 1.3
for spec, line, haze in (((470, 190, 34, 2.6, 34), .50, .20), ((300, 150, 30, 1.1, 41), .34, .07), ((390, 210, 40, .9, -52), .24, .04)):
    thin, wide = veins(*spec)
    for k, color in ((wide * haze, (226, 190, 190)), (thin * line, (176, 134, 136))):
        rgb = rgb * (1 - k[..., None]) + np.array(color, float) * k[..., None]
# daylight from a window on the upper left
light = 1.012 - .055 * np.clip((X / W * .62 + Y / H * .55) - .25, 0, 1) ** 1.2
rgb *= light[..., None] * np.array([1, .997, .996])
Image.fromarray(rgb.clip(0, 255).astype("uint8")).save("moon-site/art/table.webp", quality=84, method=5)
