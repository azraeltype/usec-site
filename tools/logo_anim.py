# Animated USEC logo, for an animated Discord emoji and the server icon (not used on the website).
# Starts on the whole logo (Discord shows the first frame when it isn't animating) and fades out. The eagle flies in
# with its wings raised and flapping, lands, and folds its wings down into the sides of the logo. U S E C rise up,
# the shield sets in, the bars fill from the middle out, a glint passes, and it holds.
# Makes assets/emojis/usec_logo_anim.gif (128 px) and, given a path, a 512 px copy for the server icon.
import math, os, sys
from PIL import Image, ImageChops, ImageDraw
import numpy as np
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRAME_MS = 40
T_TOTAL = 4.6  # seconds
CUT_L, CUT_R = 465, 800  # where the eagle piece splits into left side | head and body | right side (logo pixels)
# a raised, blocky flying wing with three stepped feathers, from the shoulder outwards (logo pixels, y up is negative)
WING = [(0, 0), (120, -90), (260, -170), (440, -235), (425, -175), (480, -165), (395, -105), (450, -85), (335, -35), (380, -5), (235, 40), (95, 70), (0, 60)]

def ease_out(t): return 1 - (1 - t) ** 3
def ease_in_out(t): return 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2
def ease_out_back(t, s=1.4): t -= 1; return 1 + t * t * ((s + 1) * t + s)
def clamp(t): return max(0.0, min(1.0, t))
def lerp(a, b, t): return a + (b - a) * t

def render(size):
    S = size * 2  # drawn at twice the size, then shrunk, for smooth edges
    src = np.array(Image.open(f"{ROOT}/assets/logo.png").convert("L"))
    lab, n = ndimage.label(src > 128); lab = ndimage.grey_dilation(lab, size=3)
    ys, xs = np.nonzero(lab); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    f = 0.66 * S / (y1 - y0); ox, oy = (S - (x1 - x0) * f) / 2, (S - (y1 - y0) * f) / 2
    to_frame = lambda x, y: (ox + (x - x0) * f, oy + (y - y0) * f)

    def layer_of(sel):  # a full-frame layer holding the logo pixels where sel is true, at their final spot
        a = np.where(sel, src, 0).astype(np.uint8)[y0:y1, x0:x1]
        im = Image.fromarray(a, "L").resize((round((x1 - x0) * f), round((y1 - y0) * f)), Image.LANCZOS)
        L = Image.new("L", (S, S), 0); L.paste(im, (round(ox), round(oy))); return L
    cols = np.arange(src.shape[1])[None, :]
    eagle = lab == 1
    wingL, body, wingR = layer_of(eagle & (cols < CUT_L)), layer_of(eagle & (cols >= CUT_L) & (cols < CUT_R)), layer_of(eagle & (cols >= CUT_R))
    letters = [layer_of(lab == k) for k in (2, 3, 4, 5)]
    shield = layer_of(lab == 6)
    boxes = ndimage.find_objects(lab)
    bars = [(layer_of(lab == k), boxes[k - 1]) for k in (7, 8, 9, 10, 11)]  # left to right
    whole = layer_of(lab > 0)
    shL, shR = to_frame(540, 330), to_frame(735, 330)  # the drawn wings' shoulders
    eb = boxes[0]; ecx, ecy = to_frame((eb[1].start + eb[1].stop) / 2, (eb[0].start + eb[0].stop) / 2)

    def fade(L, a): return L if a >= 1 else L.point(lambda v: int(v * max(0, a)))
    def add(c, L): return ImageChops.lighter(c, L)
    def move(L, dx, dy, s=1.0, cx=0, cy=0, rot=0.0):  # scale and turn about (cx, cy), then shift
        if s == 1 and not rot: return ImageChops.offset(L, round(dx), round(dy)) if (dx or dy) else L
        th = math.radians(rot); co, si = math.cos(th), math.sin(th)
        tx, ty = cx + dx, cy + dy  # where the centre ends up
        a, b, d, e = co / s, si / s, -si / s, co / s  # inverse of scale-then-rotate
        return L.transform((S, S), Image.AFFINE, (a, b, cx - a * tx - b * ty, d, e, cy - d * tx - e * ty), Image.BICUBIC)

    n = round(T_TOTAL * 1000 / FRAME_MS); frames = []
    for i in range(n):
        t = i * FRAME_MS / 1000
        c = Image.new("L", (S, S), 0)
        if t < 0.9:  # the whole logo, then a quick fade
            c = fade(whole, 1 - clamp((t - 0.6) / 0.3))
        else:
            # the eagle flies in on spread, flapping wings (head and body from the logo, wings drawn here)
            k = clamp((t - 0.95) / 1.0)  # flight
            flap = math.sin(2 * math.pi * 2.25 * k)
            fold = clamp((t - 1.85) / 0.3)  # on landing the drawn wings fold in and go
            ang = lerp(-6 + 22 * flap, 70, ease_out(fold))
            bird = body
            if fold < 1:
                w = Image.new("L", (S, S), 0); dr = ImageDraw.Draw(w)
                for side, sh in ((1, shR), (-1, shL)):
                    th = math.radians(ang) * side; co, si = math.cos(th), math.sin(th)
                    sc = lerp(0.85, 0.35, ease_out(fold))
                    pts = [(sh[0] + side * (x * co - y * si * side) * f * sc, sh[1] + (x * si * side + y * co) * f * sc) for x, y in WING]
                    dr.polygon(pts, fill=255)
                bird = add(body, fade(w, 1 - fold))
            e = ease_in_out(k)
            px, py = lerp(-0.35 * S, ecx, e), lerp(-0.25 * S, ecy, ease_out(k))  # a smooth swoop down from the top left
            py += math.sin(k * math.pi) * S * 0.04
            s = lerp(0.42, 1.0, ease_out(k)); rot = lerp(14, 0, ease_out(k))
            c = add(c, move(bird, px - ecx, py - ecy, s, ecx, ecy, rot))
            # the sides of the logo come down into place beside the middle
            k1 = clamp((t - 1.95) / 0.4)
            if k1 > 0:
                d = (1 - ease_out_back(k1, 1.1)) * -S * 0.3
                c = add(c, fade(add(move(wingL, 0, d), move(wingR, 0, d)), min(1, k1 * 2)))
            # U S E C rise up out of the eagle, one after another
            for j, L in enumerate(letters):
                k2 = clamp((t - 2.25 - j * 0.08) / 0.3)
                if k2 > 0: c = add(c, fade(move(L, 0, (1 - ease_out(k2)) * S * 0.07), ease_out(k2)))
            # the shield sets in from below
            k3 = clamp((t - 2.6) / 0.35)
            if k3 > 0: c = add(c, fade(move(shield, 0, (1 - ease_out(k3)) * S * 0.06), ease_out(k3)))
            # the bars fill downwards, the middle one first, then outwards
            for j, b in enumerate([2, 1, 3, 0, 4]):
                L, box = bars[b]; k4 = ease_out(clamp((t - 2.9 - (0 if j == 0 else (j + 1) // 2 * 0.1)) / 0.28))
                if k4 > 0:
                    top = to_frame(0, box[0].start)[1]; bot = to_frame(0, box[0].stop)[1]
                    cut = round(top + (bot - top) * k4)
                    m = Image.new("L", (S, S), 0); m.paste(255, (0, 0, S, cut)); c = add(c, ImageChops.multiply(L, m))
        # emblem a touch below white, so the glint shows; the glint sweeps across once it's all together
        c = c.point(lambda v: int(v * 0.9))
        if 3.45 <= t < 4.05:
            pos = lerp(-0.3, 1.3, (t - 3.45) / 0.6)
            band = Image.linear_gradient("L").rotate(-35).resize((S, S))
            g = band.point([int(120 * max(0, 1 - abs(v / 255 - pos) / 0.12) ** 1.5) for v in range(256)])
            c = ImageChops.add(c, ImageChops.multiply(g, c.point(lambda v: min(255, int(v / 0.9)))))
        frames.append(c.resize((size, size), Image.LANCZOS).convert("P", palette=Image.ADAPTIVE, colors=48))
    return frames

def save(size, path):
    fr = render(size)
    fr[0].save(path, save_all=True, append_images=fr[1:], duration=FRAME_MS, loop=0, disposal=1)
    return os.path.getsize(path), len(fr)

if __name__ == "__main__":
    print(save(128, f"{ROOT}/assets/emojis/usec_logo_anim.gif"))
    if len(sys.argv) > 1: print(save(512, sys.argv[1]))
