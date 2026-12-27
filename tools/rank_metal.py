# Redraws flat rank shapes (assets/ranks/<name>.svg) in the grey-metal style of the other insignia:
# a #5E5E5E fill with a #232323 outline. Writes assets/ranks/<name>.png (160 px on the long side)
# and assets/roleicons/<key>.png (128 px square, for the Discord role icon and the rank emoji).
import io, os, re, subprocess, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def metal(name, role_key):
    svg = open(f"{ROOT}/assets/ranks/{name}.svg").read()
    body = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    big = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 26 26" width="1040" height="1040"><g fill="#5e5e5e" stroke="#232323" stroke-width=".8" stroke-linejoin="miter">{body}</g></svg>'
    png = subprocess.run(["rsvg-convert"], input=big.encode(), capture_output=True, check=True).stdout
    im = Image.open(io.BytesIO(png)).convert("RGBA"); im = im.crop(im.getbbox())
    r = im.copy(); r.thumbnail((160, 160), Image.LANCZOS); r.save(f"{ROOT}/assets/ranks/{name}.png")
    t = im.copy(); t.thumbnail((112, 112), Image.LANCZOS)
    sq = Image.new("RGBA", (128, 128), (0, 0, 0, 0)); sq.alpha_composite(t, ((128 - t.width) // 2, (128 - t.height) // 2)); sq.save(f"{ROOT}/assets/roleicons/{role_key}.png")

if __name__ == "__main__":
    for n in sys.argv[1:]: metal(n, n)
