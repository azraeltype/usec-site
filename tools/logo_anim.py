# Animated USEC logo: a glint sweeps across the emblem, with a soft glow behind it. Grey on black, loops.
# Makes assets/emojis/usec_logo_anim.gif (128 px, uploaded as an animated emoji) and a 512 px copy for the server icon.
import math, os, sys
from PIL import Image, ImageChops, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def frames(size):
    src = Image.open(f"{ROOT}/assets/logo.png").convert("L")
    mask = src.crop(src.point(lambda v: 255 if v > 40 else 0).getbbox())
    em = int(size * 0.66); mask.thumbnail((em, em), Image.LANCZOS)
    ox, oy = (size - mask.width) // 2, (size - mask.height) // 2
    full = Image.new("L", (size, size), 0); full.paste(mask, (ox, oy))
    glow = full.filter(ImageFilter.GaussianBlur(size * 0.06))
    n, out = 50, []
    for i in range(n):
        t = i / n
        # glint: a soft diagonal band crossing in the first 45% of the loop
        g = Image.new("L", (size, size), 0)
        if t < 0.45:
            pos = -0.35 + (t / 0.45) * 1.7  # band centre, across the diagonal
            band = Image.linear_gradient("L").rotate(-35, expand=False).resize((size, size))
            lut = [int(255 * max(0, 1 - abs(v / 255 - pos) / 0.11) ** 1.6) for v in range(256)]
            g = band.point(lut)
        pulse = 0.5 + 0.5 * math.sin(2 * math.pi * t)  # glow breathes once per loop
        base = full.point(lambda v: int(v * 0.86))  # emblem a touch below white so the glint shows
        lit = ImageChops.add(base, ImageChops.multiply(g, full))
        halo = glow.point(lambda v, p=pulse: int(v * (0.10 + 0.12 * p)))
        img = ImageChops.lighter(lit, halo)
        out.append(img.convert("P", palette=Image.ADAPTIVE, colors=64))
    return out

def save(size, path):
    f = frames(size)
    f[0].save(path, save_all=True, append_images=f[1:], duration=40, loop=0, disposal=1, optimize=False)
    return os.path.getsize(path)

if __name__ == "__main__":
    print(save(128, f"{ROOT}/assets/emojis/usec_logo_anim.gif"))
    if len(sys.argv) > 1: print(save(512, sys.argv[1]))
