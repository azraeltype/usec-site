# Makes the Discord emoji PNGs for icons in icons.py, in the same four styles as the rest of the set:
#   usec_<name>.png     white icon on a dark tile      usec_<name>_w.png   dark icon on a white tile
#   usec_<name>_wh.png  white icon, no tile             usec_<name>_k.png   dark icon, no tile
# Also copies the rank insignia (assets/roleicons) in as usec_rank_<rank>.png.
# Usage: python3 tools/emoji_make.py deployment logs ...   (no names = only the rank emojis)
import io, os, subprocess, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from icons import ICONS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = f"{ROOT}/assets/emojis"
DARK, WHITE = (17, 17, 17, 255), (255, 255, 255, 255)

def icon(name, color, px):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="{px}" height="{px}" fill="{color}" color="{color}">{ICONS[name][2]}</svg>'
    png = subprocess.run(["rsvg-convert", "-w", str(px), "-h", str(px)], input=svg.encode(), capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(png)).convert("RGBA")

R = 32
def tile(bg, border):
    s = 4  # draw big, then shrink, for smooth corners
    im = Image.new("RGBA", (128 * s, 128 * s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([s // 2, s // 2, 128 * s - s // 2 - 1, 128 * s - s // 2 - 1], radius=R * s, fill=border)
    d.rounded_rectangle([3 * s, 3 * s, 125 * s - 1, 125 * s - 1], radius=(R - 2.5) * s, fill=bg)
    return im.resize((128, 128), Image.LANCZOS)

def make(name):
    for suffix, bg, border, color, size, at in [("", DARK, (70, 70, 77, 255), "#ffffff", 74, 27), ("_w", WHITE, (207, 207, 212, 255), "#111111", 74, 27),
                                                ("_wh", None, None, "#ffffff", 120, 4), ("_k", None, None, "#111111", 120, 4)]:
        im = tile(bg, border) if bg else Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        im.alpha_composite(icon(name, color, size), (at, at))
        im.save(f"{OUT}/usec_{name}{suffix}.png")

def ranks():
    for f in sorted(os.listdir(f"{ROOT}/assets/roleicons")):
        key = f[:-4]
        if key == "deployment": continue  # the On Deployment role's icon, not a rank
        Image.open(f"{ROOT}/assets/roleicons/{f}").convert("RGBA").resize((128, 128), Image.LANCZOS).save(f"{OUT}/usec_rank_{key}.png")


def logo():  # the USEC emblem from assets/logo.png (white on black), as usec_logo, _w, _wh and _k
    src = Image.open(f"{ROOT}/assets/logo.png").convert("L")
    mask = src.point(lambda v: 255 if v > 250 else (0 if v < 8 else v))  # the emblem's whiteness becomes its shape
    mask = mask.crop(mask.point(lambda v: 255 if v > 40 else 0).getbbox())
    def fit(px):
        m = mask.copy(); m.thumbnail((px, px), Image.LANCZOS); return m
    def paint(m, rgb):
        im = Image.new("RGBA", m.size, rgb + (0,)); im.putalpha(m); return im
    for suffix, bg, border, rgb, px in [("", DARK, (70, 70, 77, 255), (255, 255, 255), 88), ("_w", WHITE, (207, 207, 212, 255), (17, 17, 17), 88),
                                        ("_wh", None, None, (255, 255, 255), 124), ("_k", None, None, (17, 17, 17), 124)]:
        im = tile(bg, border) if bg else Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        e = paint(fit(px), rgb); im.alpha_composite(e, ((128 - e.width) // 2, (128 - e.height) // 2))
        im.save(f"{OUT}/usec_logo{suffix}.png")

if __name__ == "__main__":
    for n in sys.argv[1:]: logo() if n == "logo" else make(n)
    ranks()
