#!/usr/bin/env python3
"""Draws the avatar's animations as a font: every frame of every pose is a glyph, one per color.

Herdr plays text natively (`.frames()`), also while its window is not focused; it does not do that for images.
Run it with a Python that has fontTools (here: `python3.14 make.py`): writes ../fonts/claude-buddy-<version>.ttf and ../poses.js.
Units are the logo's own (24 wide). x is 0 at the avatar's middle, y is 0 at its feet, up is positive.
"""
import glob
import hashlib
import json
import math
import os

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

HERE = os.path.dirname(os.path.abspath(__file__))
WIDE, TALL = 48, 36  # one frame, in units
SCALE = 50  # font units per unit
LAYERS = ("body", "steel", "light", "gold", "ink")  # drawn in this order
sin, cos, pi, tau = math.sin, math.cos, math.pi, math.tau


def wave(t, times=1, phase=0.0):
    return sin(tau * (t * times + phase))


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]


def ring(x, y, r, n=20):
    return [(x + r * sin(tau * i / n), y + r * cos(tau * i / n)) for i in range(n)]


def turn(points, angle, x=0.0, y=0.0):
    c, s = cos(angle), sin(angle)
    return [(x + (px - x) * c - (py - y) * s, y + (px - x) * s + (py - y) * c) for px, py in points]


def move(points, dx, dy):
    return [(px + dx, py + dy) for px, py in points]


def limb(x, y, length, angle, width):
    """A bar from (x, y) outward; angle 0 points right."""
    return turn(rect(x - 0.6, y - width / 2, x + length, y + width / 2), angle, x, y)


def star(x, y, r, angle=0.0):
    return turn([(x + (r if i % 2 == 0 else r * 0.42) * sin(tau * i / 10), y + (r if i % 2 == 0 else r * 0.42) * cos(tau * i / 10)) for i in range(10)], angle, x, y)


class Frame:
    def __init__(self):
        self.shapes = {layer: [] for layer in LAYERS}

    def add(self, layer, points, hole=False):
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1]))
        # Outlines run clockwise, holes the other way.
        self.shapes[layer].append(points if (area < 0) != hole else points[::-1])


def avatar(f, y=0.0, x=0.0, sx=1.0, sy=1.0, tilt=0.0, sink=0.0, legs=(0, 0, 0, 0), kick=(0, 0, 0, 0),
           left=(3, pi), right=(3, 0), look=(0, 0), lid=1.0, eyes="open"):
    """legs: how far each is lifted. kick: how far each foot is moved sideways. left/right: arm (length, angle)."""
    def pose(points):
        return move(turn([(px * sx, (py - sink) * sy) for px, py in points], tilt), x, y)

    f.add("body", pose(rect(-9, 2.6, 9, 15)))
    for at, lift, side in zip((-7.5, -4.5, 3, 6), legs, kick):
        foot = min(2.6, max(0, lift) + sink)
        f.add("body", pose([(at, 3), (at + 1.5, 3), (at + 1.5 + side, foot), (at + side, foot)]))
    f.add("body", pose(limb(-9, 7.5, left[0], left[1], 3.1)))
    f.add("body", pose(limb(9, 7.5, right[0], right[1], 3.1)))
    for cx in (-5.25, 5.25):
        ex, ey = cx + look[0], 10.5 + look[1]
        if eyes == "open":
            h = 1.45 * max(0.12, lid)
            f.add("body", pose(rect(ex - 0.78, ey - h, ex + 0.78, ey + h)), hole=True)
        elif eyes == "happy":
            f.add("body", pose([(ex - 1.7, ey - 0.8), (ex, ey + 1.3), (ex + 1.7, ey - 0.8), (ex + 0.9, ey - 1.2), (ex, ey - 0.1), (ex - 0.9, ey - 1.2)]), hole=True)
        elif eyes == "cross":
            arm, w = 1.5, 0.45
            plus = [(-w, -arm), (-w, -w), (-arm, -w), (-arm, w), (-w, w), (-w, arm), (w, arm), (w, w), (arm, w), (arm, -w), (w, -w), (w, -arm)]
            f.add("body", pose(move(turn(plus, pi / 4), ex, ey)), hole=True)


def blink(t, *moments):
    return min([1.0] + [min(1, abs(t - m) / 0.022) for m in moments])


def sit(f, t):
    b = wave(t)
    avatar(f, sink=1.7, sx=1 + 0.012 * b, sy=1 - 0.022 * b, kick=(-1.6, -0.8, 0.8, 1.6), lid=blink(t, 0.3, 0.78, 0.83),
           left=(3, pi + 0.35 + 0.05 * b), right=(3, -0.35 - 0.05 * b), look=(0.8 * (ease((t - 0.45) * 12) - ease((t - 0.65) * 12)), 0))


def think(f, t):
    side = wave(t)
    avatar(f, tilt=0.055 * side, sx=1 - 0.015 * wave(t, 2), sy=1 + 0.03 * wave(t, 2), look=(1.5 * side, 1.3 + 0.3 * wave(t, 2)),
           lid=blink(t, 0.12, 0.6), left=(3, pi + 0.15 * side), right=(4.6, 1.15 + 0.16 * wave(t, 4)))
    for i in range(3):  # bubbles rise, grow, and shrink away
        p = (t * 2 + i / 3) % 1
        r = 1.25 * sin(pi * min(1, p * 1.08)) ** 0.7 if p < 0.92 else 0
        if r > 0.08:
            f.add("light", ring(11.5 + 4 * p + 0.7 * wave(p, 1), 15.5 + 7 * p, r))
    puff = 1 + 0.05 * wave(t, 2)
    cx, cy = 14.5, 28.2 + 0.5 * wave(t, 1, 0.2)
    for dx, dy, r in ((-4, 0, 2.7), (4, 0, 2.7), (0, 1.4, 3.6), (-1.8, -0.9, 2.8), (2, -0.9, 2.8)):
        f.add("light", ring(cx + dx * puff, cy + dy * puff, r * puff))
    for i in range(3):  # three dots, one lighting up after the other
        up = max(0, wave(t, 3, -i * 0.14))
        f.add("ink", ring(cx + (i - 1) * 2.7, cy + 0.2 + 0.8 * up, 0.75 + 0.25 * up, 14))


def walk(f, t, way):
    step = [max(0, wave(t, 1, ph)) for ph in (0, 0.5, 0.25, 0.75)]
    swing = [1.1 * cos(tau * (t + ph)) * -way for ph in (0, 0.5, 0.25, 0.75)]
    bob = abs(wave(t))
    avatar(f, y=0.9 * bob, tilt=-0.05 * way + 0.03 * wave(t), sx=1 - 0.02 * bob, sy=1 + 0.04 * bob, legs=[1.7 * s for s in step], kick=swing,
           look=(1.6 * way, 0), left=(3, pi + 0.5 * wave(t)), right=(3, 0.5 * wave(t)))


def edit(f, t):
    a, b = max(0, wave(t, 3)), max(0, wave(t, 3, 0.5))
    avatar(f, sy=1 + 0.018 * wave(t, 6), sx=1 - 0.01 * wave(t, 6), tilt=0.02 * wave(t, 3), look=(1.2 * wave(t), -1.5), lid=blink(t, 0.55) * 0.9,
           left=(5.2, pi + 0.95 - 0.55 * a), right=(5.2, -0.95 + 0.55 * b))
    f.add("steel", [(-14, 0), (-12.6, 3.1), (12.6, 3.1), (14, 0)])
    for i in range(8):
        down = 0.45 if (i < 4 and a < 0.2 and int(t * 3) % 4 == i) or (i > 3 and b < 0.2 and int(t * 3 + 0.5) % 4 == i - 4) else 0
        x = -11.2 + i * 2.9
        f.add("light", rect(x, 1.0 - down * 0.5, x + 2.0, 2.4 - down))
    for i in range(3):  # what it types flies up
        p = (t * 1.0 + i / 3) % 1
        w = 2.6 * sin(pi * p) ** 0.6
        if w > 0.2:
            x, y = (-13, 14, -16)[i] + wave(p) * 0.6, 8 + 15 * p
            f.add("gold", rect(x - w / 2, y, x + w / 2, y + 0.9))


def run(f, t):
    t = (t * 2) % 1  # two hits a loop
    up = ease(t / 0.5) if t < 0.5 else 1 - ease((t - 0.5) / 0.13) if t < 0.63 else 0
    hit = max(0, 1 - abs(t - 0.67) / 0.12) if t > 0.6 else 0
    angle = -0.35 + 1.75 * up
    avatar(f, x=-4, y=0.5 * up, sx=1 + 0.05 * hit - 0.02 * up, sy=1 - 0.09 * hit + 0.05 * up, tilt=0.07 * up - 0.06 * hit,
           look=(1.5, 0.9 * up - 0.9), lid=1 - 0.75 * hit, left=(3, pi - 0.4 * up), right=(4.4, angle))
    sx, sy = 5 + 4.4 * cos(angle), 7.5 + 0.5 * up + 4.4 * sin(angle)
    tool = lambda pts: move(turn(pts, angle), sx, sy)  # noqa: E731
    f.add("light", tool(rect(-0.8, -0.65, 5.2, 0.65)))
    f.add("steel", tool(rect(5.0, -3.0, 8.4, 2.6)))
    f.add("steel", [(10, 0), (11.2, 1.5), (11.2, 2.4), (8.8, 3.0), (8.8, 4.4), (20, 4.4), (20, 3.0), (17.6, 2.4), (17.6, 1.5), (18.8, 0)])
    if t > 0.62:
        p = (t - 0.62) / 0.38
        for i, a in enumerate((0.25, 0.75, 1.3, 1.85, 2.4, 2.9)):
            r = 1.2 * (1 - p) ** 0.8 * (1 if i % 2 else 0.75)
            if r > 0.1:
                d = 9.5 * (1 - (1 - p) ** 2)
                f.add("gold", star(14.4 + d * cos(a), 5.2 + d * sin(a) - 4 * p * p, r, p * 3))


def search(f, t):
    s = wave(t)
    lens = 11 + 4.6 * s
    y = 8.6 + 1.3 * wave(t, 2, 0.25)
    avatar(f, x=-5, tilt=-0.05 * s, sy=1 + 0.015 * wave(t, 2), look=(1.5 + 0.5 * s, -0.4 + 0.4 * wave(t, 2, 0.25)), lid=blink(t, 0.4, 0.9) * 1.05,
           left=(3, pi + 0.2 * s), right=(3.6 + 1.2 * s, 0.05 + 0.1 * wave(t, 2, 0.25)))
    f.add("steel", turn(rect(lens - 1, y - 7.6, lens + 1, y - 3.6), 0.6, lens, y))
    f.add("steel", ring(lens, y, 4.7, 32))
    f.add("steel", ring(lens, y, 3.6, 32), hole=True)
    f.add("light", turn(rect(lens - 0.35, y + 1.4, lens + 0.35, y + 2.9), 0.75, lens, y))
    for i in range(3):  # lines of a page; the ones under the lens light up
        x = 6 + i * 4.6
        near = max(0, 1 - abs(x + 1.4 - lens) / 3.4)
        f.add("gold" if near > 0.25 else "light", rect(x, 0.2, x + 2.8, 1.1 + 0.9 * near))


def ask(f, t):
    p = (t * 2) % 1
    air = 4 * max(0, p - 0.22) * (1 - p) / (0.78 ** 2) if p > 0.22 else 0
    squash = sin(pi * p / 0.22) if p < 0.22 else 0
    w = wave(t, 4)
    avatar(f, y=6.2 * air, sx=1 + 0.11 * squash - 0.05 * air, sy=1 - 0.17 * squash + 0.09 * air, legs=[0.5 * air] * 4, kick=(-air, -0.4 * air, 0.4 * air, air),
           look=(0, 0.6), lid=1.12, left=(5.4, pi - 0.95 - 0.38 * w), right=(5.4, 0.95 - 0.38 * w))
    b = 1 + 0.13 * abs(wave(t, 2))
    y = 24.6 + 1.6 * air
    f.add("gold", [(-1.0 * b, y), (-1.6 * b, y + 6.6 * b), (1.6 * b, y + 6.6 * b), (1.0 * b, y)])
    f.add("gold", ring(0, y - 2.0, 1.25 * b, 16))


CONFETTI = [(((i * 37) % 41) - 20, ((i * 53) % 100) / 100, ("steel", "light", "gold")[i % 3], 1 if i % 2 else -1) for i in range(22)]


def party(f, t):
    p = (t * 2) % 1
    air = 4 * max(0, p - 0.2) * (1 - p) / (0.8 ** 2) if p > 0.2 else 0
    squash = sin(pi * p / 0.2) if p < 0.2 else 0
    avatar(f, y=8.5 * air, sx=1 + 0.12 * squash - 0.05 * air, sy=1 - 0.19 * squash + 0.09 * air, tilt=0.11 * air * (1 if t < 0.5 else -1), eyes="happy",
           kick=(-1.4 * air, -0.6 * air, 0.6 * air, 1.4 * air), left=(5, pi - 1.0 - 0.25 * wave(t, 4)), right=(5, 1.0 + 0.25 * wave(t, 4)))
    for x, phase, layer, way in CONFETTI:
        q = (t + phase) % 1
        size = min(1, 6 * q, 6 * (1 - q))
        flat = 0.25 + 0.75 * abs(wave(q, 2, phase))
        f.add(layer, move(turn(rect(-0.85 * size, -0.6 * size * flat, 0.85 * size, 0.6 * size * flat), way * q * 7), x + 1.4 * wave(q, 1, phase), 34 - 33 * q))


def dizzy(f, t):
    avatar(f, tilt=0.17 * wave(t, 2), sx=1 + 0.03 * wave(t, 4), sy=0.96 - 0.03 * wave(t, 4), sink=0.8, eyes="cross", kick=(-1.4, -0.6, 0.6, 1.4),
           left=(3.4, pi + 0.8 + 0.2 * wave(t, 2)), right=(3.4, -0.8 + 0.2 * wave(t, 2)))
    for i in range(4):
        a = tau * (t + i / 4)
        f.add("gold", star(9.5 * cos(a) - 2.4 * wave(t, 2), 19.6 + 2.0 * sin(a), 1.75 - 0.6 * sin(a), a * 2))


def giggle(f, t):
    hop = abs(wave(t, 2))
    avatar(f, y=1.9 * hop, tilt=0.09 * wave(t, 2, 0.25), sx=1.05 - 0.07 * hop, sy=0.94 + 0.1 * hop, eyes="happy", left=(3.6, pi - 0.5 * hop), right=(3.6, 0.5 * hop))
    for side in (-1, 1):
        p = (t * 2 + (side + 1) / 4) % 1
        r = 1.3 * sin(pi * p)
        if r > 0.1:
            f.add("gold", star(side * (13 + 2 * p), 14 + 7 * p, r, p * 2))


def held(f, t):
    avatar(f, y=6 + 0.5 * wave(t), tilt=0.08 * wave(t), sx=0.95, sy=1.08, look=(0, -0.7), lid=1.2, kick=[1.5 * wave(t, 2, ph) for ph in (0, 0.5, 0.25, 0.75)],
           legs=[-0.4] * 4, left=(4.4, pi - 0.8 - 0.25 * wave(t, 2)), right=(4.4, 0.8 - 0.25 * wave(t, 2)))


def look(f, _t):
    """Without eyes: the mod draws them, so they can follow the pointer."""
    avatar(f, eyes="none")


def job(f, t):
    """A background job: a small avatar running in a wheel."""
    inside = Frame()
    walk(inside, (t * 2) % 1, 1)
    for points in inside.shapes["body"]:  # already wound the right way
        f.shapes["body"].append([(px * 0.72, 4.6 + py * 0.72) for px, py in points])
    y = 17.6
    f.add("steel", ring(0, y, 15.6, 40))
    f.add("steel", ring(0, y, 13.9, 40), hole=True)
    for i in range(10):  # rungs, one place further each loop
        a = tau * (i - 2 * t) / 10
        f.add("light", move(turn(rect(-0.75, 13.2, 0.75, 16.2), a), 0, y))
    for side in (-1, 1):
        f.add("steel", [(side * 6.5, 3.6), (side * 11.5, 0), (side * 14.5, 0), (side * 9.5, 4.8)])


def compact(f, t):
    """Jumps on a stack of pages, flatter with every landing; then new pages slide in."""
    steps = (12.0, 8.4, 5.0, 2.4)
    hop, p = int(t * 4), (t * 4) % 1
    air = squash = 0.0
    if hop < 3:
        fly = (p - 0.15) / 0.6
        air = 4 * fly * (1 - fly) if 0 < fly < 1 else 0
        land = ease((p - 0.75) / 0.16)
        squash = sin(pi * p / 0.15) * 0.6 if p < 0.15 else sin(pi * (p - 0.75) / 0.25) if p > 0.75 else 0
        high = steps[hop] + (steps[hop + 1] - steps[hop]) * land
    else:
        high = steps[3] + (steps[0] - steps[3]) * ease(p)
    loose = (high - steps[3]) / (steps[0] - steps[3])
    sheet = high / 6
    for i in range(6):
        slide = 0.0
        if hop == 3 and i < 5:
            slide = (1 - ease(p * 1.6 - i * 0.12)) * 6 * (1 if i % 2 else -1) * min(1, p * 8)
        x = (1.7, -1.4, 0.9, -1.9, 1.3, -0.6)[i] * loose + slide
        f.add("light" if i % 2 else "steel", rect(x - 10.5, i * sheet, x + 10.5, (i + 1) * sheet - 0.12))
    avatar(f, y=high + 5.6 * air, sx=1 + 0.13 * squash - 0.04 * air, sy=1 - 0.2 * squash + 0.07 * air, legs=[0.6 * air] * 4, look=(0, -1.3), lid=1 - 0.6 * squash,
           left=(4.6, pi - 0.9 * air + 0.3 * squash), right=(4.6, 0.9 * air - 0.3 * squash))
    if hop < 3 and p > 0.75:
        q = (p - 0.75) / 0.25
        for side in (-1, 1):
            for up in (0.35, 0.9):
                r = 1.3 * (1 - q)
                if r > 0.1:
                    f.add("gold", star(side * (12 + 6 * q * cos(up)), high * 0.5 + 7 * q * sin(up) + 1, r, q * 3))


def sweat(f, t):
    for i, (x, way) in enumerate(((-10.5, -1), (10.5, 1), (8.0, 1))):
        p = (t + i * 0.37) % 1
        r = 1.05 * sin(pi * p) ** 0.6 if 0 < p < 1 else 0
        if r > 0.1:
            cx, cy = x + way * 4.5 * p, 14.5 + 5 * p - 13 * p * p
            f.add("steel", ring(cx, cy, r, 14))
            f.add("steel", [(cx - r * 0.85, cy + r * 0.4), (cx, cy + r * 2.3), (cx + r * 0.85, cy + r * 0.4)])


POSES = {
    "sit": (96, sit), "think": (96, think), "walkRight": (16, lambda f, t: walk(f, t, 1)), "walkLeft": (16, lambda f, t: walk(f, t, -1)),
    "edit": (36, edit), "run": (44, run), "search": (72, search), "ask": (40, ask), "party": (44, party), "dizzy": (48, dizzy),
    "giggle": (24, giggle), "held": (20, held), "look": (1, look), "sweat": (40, sweat),
    # New poses go last: a Herdr that is still running has the old font, and the characters before stay right.
    "job": (32, job), "compact": (100, compact),
}


def main():
    glyphs, widths, chars, poses = {}, {}, {}, {}
    empty = TTGlyphPen(None).glyph()
    for name in (".notdef", "space"):
        glyphs[name], widths[name] = empty, (WIDE * SCALE, 0)
    chars[32] = "space"
    chars[ord("m")] = "space"  # Herdr's text engine turns away a font without an "m"
    code = 0xE000
    for pose, (count, draw) in POSES.items():
        frames = []
        for i in range(count):
            f = Frame()
            draw(f, i / count)
            frames.append(f)
        poses[pose] = {"count": count, "layers": {}}
        for layer in LAYERS:
            if not any(f.shapes[layer] for f in frames):
                continue
            poses[pose]["layers"][layer] = code
            for i, f in enumerate(frames):
                pen = TTGlyphPen(None)
                for points in f.shapes[layer]:
                    pts = [(round((x + WIDE / 2) * SCALE), round(y * SCALE)) for x, y in points]
                    pen.moveTo(pts[0])
                    for p in pts[1:]:
                        pen.lineTo(p)
                    pen.closePath()
                name = f"{pose}.{layer}.{i}"
                glyphs[name] = pen.glyph()
                widths[name] = (WIDE * SCALE, 0)
                chars[code] = name
                code += 1
    # Named after what is in it: a running Herdr keeps the first font it loaded under a name.
    with open(os.path.abspath(__file__), "rb") as me:
        family = f"Claude Buddy {hashlib.sha256(me.read()).hexdigest()[:6]}"
    assert code <= 0xF8FF, "out of private-use characters"
    fb = FontBuilder(TALL * SCALE, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(chars)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (w, getattr(glyphs[n], "xMin", 0) or 0) for n, (w, _) in widths.items()})
    up = TALL * SCALE
    fb.setupHorizontalHeader(ascent=up, descent=0)
    fb.setupNameTable({"familyName": family, "styleName": "Regular", "fullName": family, "psName": family.replace(" ", "")})
    fb.setupOS2(sTypoAscender=up, sTypoDescender=0, sTypoLineGap=0, usWinAscent=up, usWinDescent=0)
    fb.setupPost()
    os.makedirs(os.path.join(HERE, "../fonts"), exist_ok=True)
    for old in glob.glob(os.path.join(HERE, "../fonts/*.ttf")):
        os.remove(old)
    fb.save(os.path.join(HERE, f"../fonts/{family.replace(' ', '-').lower()}.ttf"))
    with open(os.path.join(HERE, "../poses.js"), "w", encoding="utf-8") as out:
        out.write("// Written by art/make.py. The first character of each pose's color layers in the font, and how many frames it has.\n")
        out.write(f"export const FAMILY = {json.dumps(family)};\n")
        out.write(f"export const POSES = {json.dumps(poses, indent=2)};\n")
    print(code - 0xE000, "glyphs")


if __name__ == "__main__":
    main()
