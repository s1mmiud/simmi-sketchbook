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


def relief(height, strength):
    """Light from the upper left, falling across a slightly uneven surface."""
    dy, dx = np.gradient(height)
    return 1 + strength * (dx + dy) / (dx + dy).std()


# cartridge paper: a fine tooth, catching the light (repeats without a seam)
n = 640
tooth = cloud(n, n, 1.1) + .8 * cloud(n, n, 2.6) + .5 * cloud(n, n, 7)
grain = relief(np.pad(tooth, 4, mode="wrap"), .0075)[4:-4, 4:-4] * (1 + .0016 * cloud(n, n, 14))
save("paper.webp", grain[..., None] * np.array([253, 250, 244]), quality=90)

# endpaper: the lily in a half-drop repeat, stamped in gold foil on dark teal paper
lily = np.asarray(Image.open("moon-site/tools/lily.webp").convert("RGB"))[..., 0]
labels, _ = ndimage.label(ndimage.binary_dilation(lily > 60, iterations=6))
lily = np.where(labels == np.bincount(labels.ravel())[1:].argmax() + 1, lily, 0)
ys, xs = np.nonzero(lily)
lily = Image.fromarray(lily[ys.min():ys.max(), xs.min():xs.max()].astype("uint8"))
K = 1.5
W, H = int(900 * K), int(1200 * K)
pattern = Image.new("L", (W, H))
for col in range(-1, 6):
    for row in range(-1, 7):
        turn = [18, -32, 148, -160][(col * 2 + row) % 4] + rng.uniform(-2, 2)  # stamped by hand
        one = lily.resize((round(138 * K), round(138 * K * lily.height / lily.width)), Image.LANCZOS).rotate(turn, expand=True, resample=Image.BICUBIC)
        cx, cy = (round(v * K + rng.uniform(-3, 3)) for v in (col * 225 + 112, row * 240 + 60 + (col % 2) * 120))
        for dx in (0,):
            pattern.paste(255, (cx - one.width // 2, cy - one.height // 2), one)
p = np.asarray(pattern, float) / 255
Y, X = np.mgrid[:H, :W] / H
tooth = cloud(H, W, 1.2) + .9 * cloud(H, W, 3) + .5 * cloud(H, W, 8)
worn = np.clip((cloud(H, W, 1.3) + .8 * cloud(H, W, 22) + 2.75) / .8, .25, 1)  # foil misses the low spots
p = np.clip((p - .18) / .5, 0, 1) * worn
# foil is a mirror: it runs from bronze to almost white as it tilts to the window
tilt = np.clip(.5 + .24 * np.sin(9 * X + 6 * Y + .9 * cloud(H, W, 90)) + .11 * cloud(H, W, 7) + .30 * (.45 - X * .5 - Y * .4), 0, 1)
foil = np.stack([np.interp(tilt, [0, .35, .65, .88, 1], c) for c in ([104, 158, 205, 240, 253], [72, 117, 163, 210, 240], [30, 55, 92, 148, 205])], -1)
light = (1.17 - .34 * (X * .55 + Y * .5))[..., None]  # from the upper left
ground = np.array([14, 65, 74]) * (relief(tooth, .05) * (1 + .012 * cloud(H, W, 60)))[..., None] * light
press = blur(p, 1.5)  # the stamp leaves a dent: a dark lip above, a lit one below
dent = (np.roll(press, (-2, -2), (0, 1)) - np.roll(press, (2, 2), (0, 1)))[..., None]
ground = ground * (1 - .55 * np.clip(dent, 0, 1)) + np.array([60, 110, 112]) * .35 * np.clip(-dent, 0, 1)
save("endpaper.webp", ground * (1 - p[..., None]) + foil * relief(tooth, .03)[..., None] * p[..., None], quality=80)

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
