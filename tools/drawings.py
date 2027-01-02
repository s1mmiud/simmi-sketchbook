"""Lifts the real drawings off their photos and cleans up the ink. Needs Pillow, numpy and scipy.

Writes moon-site/tools/ink/drawing-N.png (white is ink). Then run pages.py, which makes the pages.
Run from the "resume projects" folder: python moon-site/tools/drawings.py [drawing-7 ...]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage

SRC, OUT = Path("artworks"), Path("moon-site/tools/ink")
WA = "WhatsApp Image 2027-01-01 at {} PM.jpeg"
# file, quarter turns, straighten degrees, width of the thickest black patch (0: even light, fit a smooth surface),
# how dark a mark must be next to the paper (0 to 1), outline of the part of the photo that holds the drawing
PIECES = {
    "drawing-1": (WA.format("3.45.57"), 0, 0, 0, .80, [(0, 330), (900, 330), (900, 1330), (0, 1330)]),
    "drawing-2": ("lifafa.jpg", 0, 0, 0, .80, [(40, 400), (640, 400), (736, 800), (736, 1308), (75, 1308)]),
    "drawing-3": ("download (9).jpg", 0, 0, 0, .78, [(70, 220), (660, 220), (660, 1060), (70, 1060)]),
    "drawing-4": ("download (10).jpg", 1, 0, 0, .78, [(60, 10), (1060, 10), (1060, 736), (60, 736)]),
    "drawing-5": ("download (11).jpg", 0, 9, 0, .72, [(180, 290), (510, 290), (562, 625), (180, 610)]),
    "drawing-6": (WA.format("4.35.42"), 0, 0, 190, .66, [(60, 1120), (60, 420), (330, 370), (380, 200), (900, 200), (900, 1120)]),
    "drawing-7": (WA.format("4.35.21"), 0, 0, 61, .90, [(0, 250), (400, 285), (515, 440), (618, 585), (575, 611), (530, 606), (515, 626), (490, 628), (500, 652), (600, 670), (705, 692), (720, 720), (720, 1170), (590, 1235), (0, 1250)]),
    "drawing-8": (WA.format("4.37.45"), 0, 0, 61, .90, [(260, 225), (690, 225), (690, 975), (260, 975)]),
    "drawing-9": (WA.format("4.40.16"), 0, 0, 241, .66, [(139, 388), (766, 576), (622, 967), (-20, 726)]),
    "drawing-10": (WA.format("4.38.23"), 0, 0, 61, .82, [(185, 330), (475, 330), (475, 1065), (88, 1065), (88, 490), (98, 452), (122, 405)]),
    "drawing-11": (WA.format("4.38.00"), 0, 0, 61, .80, [(120, 385), (635, 385), (635, 1130), (120, 1130)]),
    "drawing-12": (WA.format("4.39.00"), 0, 0, 61, .88, [(130, 390), (670, 390), (670, 1115), (130, 1115)]),
    "drawing-13": ("WhatsApp Image 2027-01-02 at 2.32.10 PM.jpeg", 0, 0, 241, .66, [(35, 295), (400, 295), (535, 510), (548, 740), (592, 850), (580, 950), (470, 1052), (30, 1052)]),
}
# The panel was photographed at an angle. Its frame's corners: top left, bottom left, bottom right, top right.
# The photo just misses two of them, so those short ends of the straight frame line are ruled in.
PANEL = [(144, 397), (-11, 721), (617, 958), (757, 581)]
ENDS = [[(716, 568.7), (757, 581), (719, 683)], [(1, 699), (-11, 721), (1, 725.5)]]
# Shadows in the photo that would pass for shading: left, top, right, bottom. Only dark marks count in there.
SHADOWS = {"drawing-7": (360, 582, 625, 645), "drawing-10": (80, 335, 150, 515)}
# Drawn in fine pen or pencil: these keep their greys. The rest are solid black, with the texture of the pen.
FINE = {"drawing-7", "drawing-8", "drawing-10", "drawing-12"}


def paper_light(flat, mask):
    """Brightness of bare paper across the photo, as a smooth surface through the paper pixels."""
    h, w = flat.shape
    y, x = np.mgrid[:h, :w]
    x, y = x / w * 2 - 1, y / h * 2 - 1
    terms = np.stack([x**i * y**j for i in range(4) for j in range(4 - i)], -1)
    use = mask.copy()
    for _ in range(8):
        pick = np.flatnonzero(use)[::7]
        fit = terms @ np.linalg.lstsq(terms.reshape(h * w, -1)[pick], flat.ravel()[pick], rcond=None)[0]
        use = mask & (flat > fit * .93)
    return fit


for name, (file, turns, angle, thick, pale, outline) in PIECES.items():
    if sys.argv[1:] and name not in sys.argv:
        continue
    photo = ImageOps.exif_transpose(Image.open(SRC / file)).convert("L").rotate(90 * turns, expand=True)
    flat = np.asarray(photo, float)
    mask = Image.new("L", photo.size)
    ImageDraw.Draw(mask).polygon(outline, fill=255)
    mask = np.asarray(mask) > 0
    if thick:
        lit = ndimage.gaussian_filter(ndimage.maximum_filter(ndimage.gaussian_filter(flat, 1.5), thick), thick / 3)
    else:
        lit = paper_light(flat, mask)
    if name in SHADOWS:
        x0, y0, x1, y1 = SHADOWS[name]
        dim = np.zeros(flat.shape)
        dim[y0:y1, x0:x1] = 1
        pale = pale - (pale - .52) * ndimage.gaussian_filter(dim, 4)
    ink = np.clip((pale - flat / lit) / (pale - .2), 0, 1) * mask
    if name == "drawing-2":
        ink[665:785, 556:660] = 0  # its faint signature, which the site puts back at full strength
        ink[695:760, 536:600] = 0
    # dust and paper grain: faint or tiny marks with no real ink in them
    spots, n = ndimage.label(ink > .04)
    ids = np.arange(n + 1)
    keep = (ndimage.maximum(ink, spots, ids) > .22) & (np.bincount(spots.ravel(), minlength=n + 1) > 14)
    keep[0] = False
    ink = Image.fromarray((ink * keep[spots] * 255).astype("uint8"))
    # The black is not one flat black: where the pen went over it, or missed a little, it is lighter. Kept next to the ink, as how dark each bit is.
    shade, solid = flat / lit, np.asarray(ink, float) / 255 > .6
    grain = shade - ndimage.median_filter(shade, 3)  # single bright dots are the camera's, not the pen's
    shade = ndimage.gaussian_filter(np.where(np.abs(grain) > .03, shade - grain, shade), .6)
    solid = ndimage.binary_erosion(solid, iterations=2)  # the blur of the photo makes every edge look pale
    near = ndimage.gaussian_filter(shade * solid, 14) / np.maximum(ndimage.gaussian_filter(solid.astype(float), 14), .02)
    tone = np.where(solid, .955 - (shade - near) * 3.4, .955).clip(.55, 1)
    tone = Image.fromarray((tone * 255).astype("uint8"))
    if name == "drawing-9":
        m, k = 60, 4
        wide = Image.new("L", (ink.width + m * 2, ink.height))
        wide.paste(ink, (m, 0))
        ruled = Image.new("L", (wide.width * k, wide.height * k))
        for line in ENDS:
            ImageDraw.Draw(ruled).line([((x + m) * k, y * k) for x, y in line], fill=235, width=10, joint="curve")
        wide = Image.fromarray(np.maximum(np.asarray(wide), np.asarray(ruled.resize(wide.size, Image.LANCZOS))))
        mx, my = np.mean(PANEL, 0)
        quad = [v for x, y in PANEL for v in (mx + (x - mx) * 1.012 + m, my + (y - my) * 1.016)]
        ink = wide.transform((1310, 760), Image.QUAD, quad, resample=Image.BICUBIC)
        both = Image.new("L", (tone.width + m * 2, tone.height), 244)
        both.paste(tone, (m, 0))
        tone = both.transform((1310, 760), Image.QUAD, quad, resample=Image.BICUBIC, fillcolor=244)
        box = (0, 0, *ink.size)
    elif name == "drawing-7":
        box = (0, 285, 720, 1245)  # fills its page to the edges
    else:
        ink = ink.rotate(angle, expand=True, resample=Image.BICUBIC)
        tone = tone.rotate(angle, expand=True, resample=Image.BICUBIC, fillcolor=244)
        box = Image.fromarray((np.asarray(ink) > 60).astype("uint8") * 255).getbbox()
    ink, tone = ink.crop(box), tone.crop(box)
    w, h = ink.size
    k = 1.67 if name == "drawing-7" else min(930 / (w * h) ** .5, 960 / w, 1270 / h)
    ink = ink.resize((round(w * k), round(h * k)), Image.BICUBIC)
    tone = np.asarray(tone.resize(ink.size, Image.BICUBIC), float) / 255
    a = np.asarray(ink, float) / 255
    if name in FINE:
        a = ndimage.gaussian_filter(a, .3 * k)
        a = np.clip(a * 1.12 - .02, 0, 1)
    else:
        a = ndimage.gaussian_filter(a, .5 * k)  # only the squares of the photo are smoothed, the wobble of the hand stays
        a = np.clip((a - .2) / .5, 0, 1)
        a = a * a * (3 - 2 * a) * tone
    ys, xs = np.nonzero(a > .2)
    a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    OUT.mkdir(exist_ok=True)
    Image.fromarray((a * 255).round().astype("uint8")).save(OUT / f"{name}.png", optimize=True)
    print(name, a.shape[::-1])
