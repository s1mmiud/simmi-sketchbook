"""Makes the smaller files that the site loads, from the full ones in moon-site/art. Run it after materials.py.
Run from the "resume projects" folder: python moon-site/tools/shrink.py"""
from PIL import Image

ART = "moon-site/art/"
for name, width, out, quality in (("almond-blossom", 1080, "almond-blossom", 60), ("almond-blossom", 800, "almond-blossom-800", 62), ("endpaper", 1350, "endpaper", 56)):
    im = Image.open(f"{ART}{name}.webp").convert("RGB")
    im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(f"{ART}{out}.avif", quality=quality, speed=5)
for name in ("signature", "signature-line"):  # never shown wider than about 130 points
    Image.open(f"{ART}{name}.webp").resize((420, 246), Image.LANCZOS).save(f"{ART}{name}-small.webp", quality=80, method=6)
