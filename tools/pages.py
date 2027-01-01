"""Lays each drawing on its page, and works out the order a pen would draw it in. Needs Pillow, numpy and scipy, and the ink from drawings.py.

Writes moon-site/art/drawing-N.webp (the ink) and order-N.webp (when each bit of ink appears: black first, white last).
Run from the "resume projects" folder: python moon-site/tools/pages.py [0 1 2 ...]   (0 is the first page, with the note)
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

W, H = 1200, 1600
SIZE, WIDEST, TALLEST = 890, 1060, 1260  # every drawing covers the same area
# cut off by the edge of the photo, so these run off the same edge of the page: 0 is left or top, 1 is right or bottom
EDGE = {2: (1, 1), 4: (.5, 1), 7: (0, 0)}
# where the signature goes, when the bottom outside corner is taken. Drawing 10 has her own
SIGN = {2: (170, 1504), 4: (1030, 150), 7: (640, 1504), 10: None}
LEFT = {1, 11, 7, 9, 6, 5}


def lay(n):
    im = Image.open(f"moon-site/tools/ink/drawing-{n}.png").convert("L")
    w, h = im.size
    s = W / w if n == 7 else min(SIZE / (w * h) ** .5, WIDEST / w, TALLEST / h)
    im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    fx, fy = EDGE.get(n, (.5, .47))
    page = Image.new("L", (W, H))
    page.paste(im, (round((W - im.width) * fx), round((H - im.height) * fy)))
    return np.asarray(page, float) / 255


def signature(n):
    page = np.zeros((H, W))
    spot = SIGN.get(n, (132 if n in LEFT else W - 132, 1504))
    if spot:
        x, y = spot
        for name in ("signature-line", "signature"):
            a = np.asarray(Image.open(f"moon-site/art/{name}.webp").convert("RGBA").resize((156, 91), Image.LANCZOS), float)[..., 3] / 255
            page[y - 45:y + 46, x - 78:x + 78] = np.maximum(page[y - 45:y + 46, x - 78:x + 78], a * .88)
    return page


def along(mask, seeds):
    """How far the pen travels, staying on the ink, from the nearest seed."""
    ids = np.full(mask.shape, -1)
    ids[mask] = np.arange(mask.sum())
    rows, cols, cost = [], [], []
    for dy, dx, d in ((0, 1, 1), (1, 0, 1), (1, 1, 1.414), (1, -1, 1.414)):
        a = ids[:mask.shape[0] - dy, max(0, -dx):mask.shape[1] - max(0, dx)]
        b = ids[dy:, max(0, dx):mask.shape[1] + min(0, dx)]
        ok = (a >= 0) & (b >= 0)
        rows.append(a[ok]); cols.append(b[ok]); cost.append(np.full(ok.sum(), d))
    n = mask.sum()
    graph = coo_matrix((np.concatenate(cost), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsr()
    return dijkstra(graph, directed=False, indices=ids[tuple(np.transpose(seeds))], min_only=True)


# The first page. ~words~ are crossed out straight after they are written. (text, size, left, baseline)
HELLO = [("i'm ~an artist~", 118, 130, 470), ("~a designer~", 118, 256, 640), ("a person who", 118, 130, 810), ("can't stop drawing.", 118, 130, 980),
         ("hi, you found my sketchbook.", 64, 134, 1235), ("go slowly.  \u2013 simmi", 64, 134, 1330)]


def opening():
    """The first page: a note, written letter by letter, and when each bit of it is written, 0 to 1."""
    rng = np.random.default_rng(4)
    page, when, now = np.zeros((H, W)), np.full((H // 2, W // 2), np.inf), 0.

    def put(img, seeds=None, speed=1.):
        nonlocal page, when, now
        a = np.asarray(img, float) / 255
        page = np.maximum(page, a)
        ink = a.reshape(H // 2, 2, W // 2, 2).max((1, 3)) > .2
        label, n = nd.label(ink, np.ones((3, 3)))
        for k in sorted(range(1, n + 1), key=lambda k: -(label == k).sum()):  # dots come after the letter
            part = label == k
            ys, xs = np.nonzero(part)
            i = np.argmin(xs + ys * (.6 if seeds is None else 0))
            far = along(part, [(ys[i], xs[i])]) / speed
            when[part] = np.minimum(when[part], now + far)
            now += far.max() + 3

    for text, size, x, y in HELLO:
        font = ImageFont.truetype("C:/Windows/Fonts/Inkfree.ttf", size)
        begun = None
        for c in text:
            if c == "~" and begun is None:
                begun = x
            elif c == "~":  # crossed out: there and back, in one go
                now += 45
                img = Image.new("L", (W * 2, H * 2))
                u = np.linspace(0, 1, 260)
                across = np.where(u < .5, u * 2, 2 - u * 2)
                mid = y - size * .24
                px = begun - 18 + (x - begun + 30) * across
                py = mid + 13 - 26 * u + 7 * np.sin(u * 17) + rng.uniform(-3, 3)
                ImageDraw.Draw(img).line([(a * 2, b * 2) for a, b in zip(px, py)], fill=255, width=17, joint="curve")
                put(img.resize((W, H), Image.LANCZOS), "line", 3.2)
                now += 70
                begun = None
            elif c == " ":
                x += font.getlength(c) * 1.05; now += 10
            else:
                img = Image.new("L", (W, H))
                ImageDraw.Draw(img).text((x, y + rng.uniform(-.018, .018) * size), c, font=font, fill=255, anchor="ls", stroke_width=2 if size > 100 else 1)
                put(img.rotate(rng.uniform(-1.6, 1.6), Image.BICUBIC, center=(x, y)), None, 1 if size > 100 else .8)
                x += font.getlength(c) * 1.01
        now += 90 if y == 980 else 20
    done = np.isfinite(when)
    near = nd.distance_transform_edt(~done, return_distances=False, return_indices=True)
    return page * .94, (when / now)[tuple(near)]


def order(ink, sign):
    """0 to 1 for every point, at half size: outlines first, then the black filled with slanting strokes, then the signature."""
    small = ink.reshape(H // 2, 2, W // 2, 2).max((1, 3)) > .2
    h, w = small.shape
    deep = nd.distance_transform_edt(small) > 4.5
    line = small & ~deep
    rng = np.random.default_rng(2)
    label, count = nd.label(line, np.ones((3, 3)))
    seeds, where, area = [], nd.find_objects(label), np.bincount(label.ravel())
    for k in range(1, count + 1):
        ys, xs = np.nonzero(label[where[k - 1]] == k)
        pens = int(np.clip(area[k] / 2600, 1, 7))
        pick = [np.argmin(ys + xs)] + list(rng.integers(0, len(ys), pens - 1))
        seeds += [(ys[i] + where[k - 1][0].start, xs[i] + where[k - 1][1].start) for i in pick]
    t = np.zeros((h, w))
    far = np.zeros((h, w))
    far[line] = along(line, seeds)
    longest = nd.maximum(far, label, np.arange(count + 1))
    top = nd.minimum(np.mgrid[:h, :w][0], label, np.arange(count + 1)) / h
    bulk = deep.sum() / small.sum()
    end = .84 - .34 * bulk  # the more black there is to fill, the sooner the lines are done
    span = end * np.clip(longest / np.percentile(longest[1:], 100), .22, 1)
    t[line] = ((end - span)[label] * top[label] + span[label] * far / np.maximum(longest, 1)[label])[line]
    yy, xx = np.mgrid[:h, :w]
    u, v = xx * .6 - yy * .8, xx * .8 + yy * .6
    v = v + 5 * np.sin(u / 23)
    band = np.floor(v / 17)
    if deep.any():
        first, last = band[deep].min(), band[deep].max()
        lo, hi = nd.minimum(u, np.where(deep, band, -1), np.arange(last + 1)), nd.maximum(u, np.where(deep, band, -1), np.arange(last + 1))
        b = band.clip(0, last).astype(int)
        go = ((u - lo[b]) / np.maximum(hi[b] - lo[b], 1)).clip(0, 1)
        go = np.where(b % 2, 1 - go, go)
        hatch = (b - first + go * 2.5) / (last - first + 2.5)  # a stroke starts before the last one has ended
        t[deep] = (end * .55 + (.86 - end * .55) * hatch)[deep]
    s = sign.reshape(H // 2, 2, W // 2, 2).max((1, 3)) > .1
    if s.any():
        xs = np.nonzero(s)[1]
        t[s] = (.82 + .18 * (xx - xs.min()) / np.ptp(xs))[s]
    near = nd.distance_transform_edt(~(small | s), return_distances=False, return_indices=True)
    return t[tuple(near)]


for n in [int(v) for v in sys.argv[1:]] or range(13):
    ink, sign = (lay(n), signature(n)) if n else (np.zeros((H, W)), None)
    if not n:
        ink, when = opening()
        sign = np.zeros((H, W))
    clash = (ink * (sign > .1)).sum()
    if clash > 1:
        print(f"  drawing {n}: the signature touches the drawing ({clash:.0f})")
    out = np.empty((H, W, 4), "uint8")
    out[..., :3] = (24, 22, 26)
    out[..., 3] = (np.maximum(ink, sign) * 255).clip(0, 255)
    Image.fromarray(out).save(f"moon-site/art/drawing-{n}.webp", quality=80, alpha_quality=80, method=5)
    Image.fromarray(((order(ink, sign) if n else when) * 255).clip(0, 255).astype("uint8")).convert("RGB").save(f"moon-site/art/order-{n}.webp", quality=88, method=5, lossless=not n)
    print(n)
