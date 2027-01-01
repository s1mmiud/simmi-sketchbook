"""Makes everything in moon-site/art that is not a drawing: paper, table linen, endpaper,
sunlight and the signature. Needs Pillow, numpy and scipy. The lily on the endpaper is tools/lily.webp."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.ndimage import gaussian_filter as blur

OUT = "moon-site/art/"
rng = np.random.default_rng(11)


def cloud(h, w, size):
    n = blur(rng.standard_normal((h, w)), size, mode="wrap")
    return n / n.std()


def save(name, rgb, alpha=None, quality=84):
    a = np.clip(rgb, 0, 255)
    if alpha is not None:
        a = np.dstack([a, np.clip(alpha, 0, 1) * 255])
    Image.fromarray(a.astype("uint8")).save(OUT + name, quality=quality)


# smooth cartridge paper, and woven linen (all repeat without a seam)
n = 512
grain = 1 + 0.0045 * cloud(n, n, 0.6) + 0.0015 * cloud(n, n, 2.5)
save("paper.webp", grain[..., None] * np.array([253, 250, 244]), quality=94)

# endpaper: the lily, printed in a half-drop repeat
lily = np.asarray(Image.open("moon-site/tools/lily.webp").convert("RGB"))[..., 0]
labels, _ = ndimage.label(ndimage.binary_dilation(lily > 60, iterations=6))
lily = np.where(labels == np.bincount(labels.ravel())[1:].argmax() + 1, lily, 0)
ys, xs = np.nonzero(lily)
lily = Image.fromarray(lily[ys.min():ys.max(), xs.min():xs.max()].astype("uint8"))
W, H = 900, 1200
pattern = Image.new("L", (W, H))
for col in range(-1, 6):
    for row in range(-1, 7):
        turn = [18, -32, 148, -160][(col * 2 + row) % 4]
        one = lily.resize((138, round(138 * lily.height / lily.width)), Image.LANCZOS).rotate(turn, expand=True, resample=Image.BICUBIC)
        cx, cy = col * 225 + 112, row * 240 + 60 + (col % 2) * 120
        for dx in (0,):
            pattern.paste(255, (cx - one.width // 2, cy - one.height // 2), one)
p = np.asarray(pattern, float)[..., None] / 255
ground = np.array([13, 62, 71]) * (1 + 0.02 * cloud(H, W, 1)[..., None])
save("endpaper.webp", ground * (1 - p) + np.array([188, 152, 88]) * p)

# the signature, lifted from the corner of one drawing. The line under it is kept apart so it can be drawn last.
Z = 16
grey = Image.open("artworks/lifafa.jpg").convert("L").crop((530, 665, 655, 785))
big = np.asarray(grey.resize((125 * Z, 120 * Z), Image.BICUBIC), float)
ratio = blur(big, 0.42 * Z) / blur(big, 10 * Z)
mark = np.clip((0.91 - ratio) / 0.02, 0, 1)
mark[93 * Z:, :22 * Z] = 0  # a corner of the jacket
level = Image.fromarray((mark * 255).astype("uint8")).rotate(-38, resample=Image.BICUBIC, expand=True)
level = np.asarray(level.crop(level.getbbox()), float) / 255
labels, count = ndimage.label(level > 0.1)
boxes = ndimage.find_objects(labels)
print([(b[1].start, b[1].stop, b[0].start, b[0].stop) for b in boxes], level.shape)
under = max(range(count), key=lambda i: (boxes[i][1].stop - boxes[i][1].start) / (boxes[i][0].stop - boxes[i][0].start) * (boxes[i][1].stop - boxes[i][1].start > 300)) + 1
for name, part in (("signature.webp", labels != under), ("signature-line.webp", labels == under)):
    save(name, np.zeros((*level.shape, 3)) + [20, 20, 26], level * part, 90)
