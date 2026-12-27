# Animated USEC logo, for an animated Discord emoji and the server icon (not used on the website).
# Starts on the whole logo (Discord shows the first frame when it isn't animating), the pieces blow away,
# the eagle swoops in and lands, then it shoots out U S E C and the shield, a glint passes, and it holds.
# Makes assets/emojis/usec_logo_anim.gif (128 px) and, given a path, a 512 px copy for the server icon.
import math, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
import numpy as np
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRAME_MS = 40
T_TOTAL = 4.0  # seconds

def load_parts():
    src = np.array(Image.open(f"{ROOT}/assets/logo.png").convert("L"))
    lab, n = ndimage.label(src > 128)
    lab = ndimage.grey_dilation(lab, size=3)  # pull in the soft edge pixels with each piece
    boxes = ndimage.find_objects(lab)
    parts = []
    for i, sl in enumerate(boxes, 1):
        ys, xs = sl
        alpha = np.where(lab[sl] == i, src[sl], 0).astype(np.uint8)
        parts.append({"img": Image.fromarray(alpha, "L"), "x": xs.start, "y": ys.start})
    return parts  # 0 eagle, 1-4 U S E C, 5 shield base, 6-10 shield bars (as found top-down, left-right)

def ease_out_back(t, s=1.7): t -= 1; return 1 + t * t * ((s + 1) * t + s)
def ease_out(t): return 1 - (1 - t) ** 3
def ease_in(t): return t ** 3
def clamp(t): return max(0.0, min(1.0, t))
def lerp(a, b, t): return a + (b - a) * t

def render(size):
    S = size * 2  # draw at twice the size, then shrink, for smooth edges
    parts = load_parts()
    x0 = min(p["x"] for p in parts); y0 = min(p["y"] for p in parts)
    x1 = max(p["x"] + p["img"].width for p in parts); y1 = max(p["y"] + p["img"].height for p in parts)
    f = 0.66 * S / (y1 - y0)
    ox, oy = (S - (x1 - x0) * f) / 2, (S - (y1 - y0) * f) / 2
    for p in parts:  # each piece at its final spot, in frame pixels
        p["w"], p["h"] = p["img"].width * f, p["img"].height * f
        p["cx"], p["cy"] = ox + (p["x"] - x0) * f + p["w"] / 2, oy + (p["y"] - y0) * f + p["h"] / 2
        p["big"] = p["img"].resize((max(1, round(p["w"] * 1.3)), max(1, round(p["h"] * 1.3))), Image.LANCZOS)
    eagle, letters, shield, bars = parts[0], parts[1:5], parts[5], parts[6:]
    launch = (eagle["cx"], eagle["cy"] + eagle["h"] * 0.25)  # where the eagle shoots things from

    def put(canvas, p, cx, cy, scale=1.0, rot=0.0, alpha=1.0):
        if scale <= 0.02 or alpha <= 0.01: return
        w, h = max(1, round(p["w"] * scale)), max(1, round(p["h"] * scale))
        im = p["big"].resize((w, h), Image.LANCZOS)
        if rot: im = im.rotate(rot, resample=Image.BICUBIC, expand=True)
        if alpha < 1: im = im.point(lambda v: int(v * alpha))
        layer = Image.new("L", (S, S), 0); layer.paste(im, (round(cx - im.width / 2), round(cy - im.height / 2)))
        canvas.paste(ImageChops.lighter(canvas, layer))

    n = round(T_TOTAL * 1000 / FRAME_MS); frames = []
    for i in range(n):
        t = i * FRAME_MS / 1000
        c = Image.new("L", (S, S), 0)
        if t < 0.5:  # hold the whole logo
            for p in parts: put(c, p, p["cx"], p["cy"])
        elif t < 0.8:  # everything blows outward and fades
            k = ease_in((t - 0.5) / 0.3)
            for p in parts:
                dx, dy = p["cx"] - S / 2, p["cy"] - S / 2
                put(c, p, p["cx"] + dx * k * 1.6, p["cy"] + dy * k * 1.6, 1 + 0.4 * k, alpha=1 - k)
        else:
            # the eagle swoops in from the top left, with a trail, and overshoots a little as it lands
            def eagle_at(tt):
                k = clamp((tt - 0.95) / 0.75)
                e = ease_out_back(k, 1.3)
                x = lerp(-0.45 * S, eagle["cx"], e) + math.sin(k * math.pi) * S * 0.06
                y = lerp(-0.4 * S, eagle["cy"], ease_out(k))
                return x, y, lerp(0.45, 1.0, e), lerp(-28, 0, ease_out(k)), k
            ex, ey, es, er, ek = eagle_at(t)
            if 0 < ek < 1:
                for back, a in ((0.12, 0.18), (0.08, 0.3), (0.04, 0.5)):
                    gx, gy, gs, gr, gk = eagle_at(t - back)
                    if gk > 0: put(c, eagle, gx, gy, gs, gr, a)
            if ek > 0: put(c, eagle, ex, ey, es, er)
            # landing: a ring goes out from the eagle
            if 1.7 <= t < 2.2:
                k = (t - 1.7) / 0.5; r = lerp(eagle["h"] * 0.35, S * 0.62, ease_out(k))
                ring = Image.new("L", (S, S), 0)
                ImageDraw.Draw(ring).ellipse([eagle["cx"] - r, eagle["cy"] - r, eagle["cx"] + r, eagle["cy"] + r], outline=int(150 * (1 - k)), width=max(2, round(S * 0.012)))
                c.paste(ImageChops.lighter(c, ring.filter(ImageFilter.GaussianBlur(S * 0.004))))
            # U S E C shoot out from under the eagle, one after another
            for j, p in enumerate(letters):
                k = clamp((t - 1.75 - j * 0.09) / 0.32)
                if k > 0: e = ease_out_back(k, 2.2); put(c, p, lerp(launch[0], p["cx"], e), lerp(launch[1], p["cy"], e), lerp(0.2, 1, min(1, e)))
            # then the shield base and its bars shoot down into place
            k = clamp((t - 2.15) / 0.35)
            if k > 0: e = ease_out_back(k, 1.6); put(c, shield, lerp(launch[0], shield["cx"], e), lerp(launch[1], shield["cy"], e), lerp(0.3, 1, min(1, e)))
            order = [2, 1, 3, 0, 4]  # middle bar first, then out to the sides
            for j, b in enumerate(order):
                p = bars[b]; k = clamp((t - 2.3 - j * 0.06) / 0.3)
                if k > 0: e = ease_out_back(k, 2.0); put(c, p, lerp(launch[0], p["cx"], e), lerp(launch[1], p["cy"], e), lerp(0.2, 1, min(1, e)))
        # a glint sweeps across once it's all together
        if 2.95 <= t < 3.55:
            pos = lerp(-0.3, 1.3, (t - 2.95) / 0.6)
            band = Image.linear_gradient("L").rotate(-35).resize((S, S))
            g = band.point([int(110 * max(0, 1 - abs(v / 255 - pos) / 0.12) ** 1.5) for v in range(256)])
            c = ImageChops.add(c.point(lambda v: int(v * 0.9)), ImageChops.multiply(g, c))
        elif t >= 0.8 or t < 0.5:
            c = c.point(lambda v: int(v * 0.9))  # emblem a touch below white, so the glint shows
        frames.append(c.resize((size, size), Image.LANCZOS).convert("P", palette=Image.ADAPTIVE, colors=48))
    return frames

def save(size, path):
    fr = render(size)
    fr[0].save(path, save_all=True, append_images=fr[1:], duration=FRAME_MS, loop=0, disposal=1)
    return os.path.getsize(path), len(fr)

if __name__ == "__main__":
    print(save(128, f"{ROOT}/assets/emojis/usec_logo_anim.gif"))
    if len(sys.argv) > 1: print(save(512, sys.argv[1]))
