# Makes the fonts and pictures the monthly report images are drawn with: glyph masks for a few font sizes,
# the logo and the rank insignia, packed in one zlib-compressed buffer. build.py puts the result in the worker.
# Everything is drawn at 2x (S = 2), so the glyphs are made at twice the size the layout code uses.
import base64, glob, json, os, zlib
from PIL import Image, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 2
INTER = "/usr/share/fonts/opentype/inter/Inter-{}.otf"
KORATAKI = f"{ROOT}/assets/fonts/korataki.ttf"
ASCII = "".join(chr(c) for c in range(32, 127)) + "·•—–’“”…×▲▼°✓"
NUM = " 0123456789$,.%+-:/()hmdKMB×▲▼·"
UPPER = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.,·&'/:"
# name: (font file, size in layout pixels, which characters)
FONTS = {
    "r11": (INTER.format("Regular"), 11, ASCII), "r13": (INTER.format("Regular"), 13, ASCII), "r15": (INTER.format("Regular"), 15, ASCII),
    "m13": (INTER.format("Medium"), 13, ASCII), "s13": (INTER.format("SemiBold"), 13, ASCII), "s15": (INTER.format("SemiBold"), 15, ASCII),
    "s18": (INTER.format("SemiBold"), 18, ASCII), "b24": (INTER.format("Bold"), 24, ASCII), "b34": (INTER.format("Bold"), 34, ASCII),
    "b52": (INTER.format("Bold"), 52, ASCII), "k12": (KORATAKI, 12, UPPER), "k22": (KORATAKI, 22, UPPER), "k34": (KORATAKI, 34, UPPER),
}

buf = bytearray()
out = {"S": S, "fonts": {}, "images": {}}

def add(data):
    off = len(buf); buf.extend(data); return off

for key, (path, size, chars) in FONTS.items():
    f = ImageFont.truetype(path, size * S)
    asc, desc = f.getmetrics()
    glyphs = {}
    for ch in dict.fromkeys(chars):
        adv = f.getlength(ch)
        box = f.getbbox(ch, anchor="ls")
        w, h = box[2] - box[0], box[3] - box[1]
        if w <= 0 or h <= 0 or ch == " ":
            glyphs[ord(ch)] = [round(adv, 2), 0, 0, 0, 0, 0]; continue
        im = Image.new("L", (w, h), 0)
        from PIL import ImageDraw
        ImageDraw.Draw(im).text((-box[0], -box[1]), ch, font=f, fill=255, anchor="ls")
        glyphs[ord(ch)] = [round(adv, 2), box[0], box[1], w, h, add(im.tobytes())]
    out["fonts"][key] = {"asc": asc, "desc": desc, "g": glyphs}

def image(name, path, height):
    im = Image.open(path).convert("RGBA")
    w = max(1, round(im.width * height / im.height))
    im = im.resize((w, height), Image.LANCZOS)
    out["images"][name] = [w, height, add(im.tobytes())]

image("logo", f"{ROOT}/assets/logo.png", 64 * S)
for f in sorted(glob.glob(f"{ROOT}/assets/ranks/*.png")):
    n = os.path.basename(f)[:-4]
    if n != "inspector": image("rank_" + n, f, 30 * S)

out["data"] = base64.b64encode(zlib.compress(bytes(buf), 9)).decode()
json.dump(out, open(f"{ROOT}/tools/report_assets.json", "w"), separators=(",", ":"))
print("report assets", len(buf), "raw,", len(out["data"]), "base64")
