"""Render the silver cursor, transition, and typing sprites (Python, NumPy, Pillow)."""

from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image


WIDTH, HEIGHT = 28, 31
PROJECTION_SCALE = 1.10
SHEET_COLUMNS = 21
# Keep these steps in sync with the cursor playback in HandCursor.tsx.
KEYFRAMES = tuple(step / 8 for step in range(1, 8))
X, Y = np.meshgrid((np.arange(WIDTH) + .5) / PROJECTION_SCALE,
                   (np.arange(HEIGHT) + .5) / PROJECTION_SCALE)

# Right hand viewed from the back. Each pose bends the same skeleton;
# positive flex turns toward the palm, away from the camera.
KNUCKLES = np.array(((9.6, 13.25, .28), (12.05, 12.45, .43),
                     (14.36, 13.12, .25), (16.21, 14.07, .02)))
LENGTHS = np.array(((4.31, 3.14, 2.31), (4.4, 3.2, 2.49),
                    (4.01, 2.81, 2.28), (3.4, 2.24, 1.88)))
RADII = np.array(((1.31, 1.22, 1.1, .95), (1.31, 1.19, 1.06, .94),
                  (1.22, 1.10, .97, .82), (1.03, .94, .82, .70)))
THUMB_TUCK = np.array(((9.25, 19.0, -.72), (7.55, 17.68, -.69),
                      (6.90, 16.15, -1.08), (7.26, 14.44, -1.84)))
THUMB_OPEN = np.array(((9.25, 19.0, -.72), (7.30, 17.38, -.44),
                      (5.43, 15.68, -.25), (4.82, 13.85, -.39)))
THUMB_GRIP = np.array(((9.25, 19.0, -.72), (7.91, 17.55, -1.23),
                      (8.41, 15.99, -2.15), (9.73, 15.11, -3.17)))

CURL = ((69, 73, 27), (74, 75, 28), (76, 77, 26))
POINT = np.array(((-4, 7, 5), *CURL))
OPEN = np.array(((7, 10, 5), (5, 9, 6), (12, 11, 6), (17, 14, 7)))
GRIP = np.array(((70, 75, 30), (68, 77, 28), (73, 78, 26), (80, 74, 22)))
TAP = np.array(((17, 25, 12), *CURL))
READY = np.array(((-9, 6, 5), *CURL))
# Column order matches HandCursor.tsx.
POSES = (
    (POINT, THUMB_TUCK, .52, -.04),
    (READY, THUMB_TUCK, .58, -.07), (TAP, THUMB_TUCK, .52, .02),
    (GRIP, THUMB_GRIP, .28, .13), (OPEN, THUMB_OPEN, 1, -.02),
    ((OPEN + GRIP) / 2, (THUMB_OPEN + THUMB_GRIP) / 2, .64, .06),
)
TILTS = tuple(step * .05 for step in range(-4, 5))
TRANSITION_TILTS = TILTS[::2]
PIVOT = np.array((12.2, 15.0, 0.0))
HOTSPOT = np.array((8.4, 3.2, 0.0))
CLICK_STEPS = 12
CLICK_COLUMNS = 4
WAVE_STEPS = 28
WAVE_COLUMNS = 7


def smooth_union(a, b, softness):
    overlap = np.maximum(0, softness - np.abs(a - b))
    return np.minimum(a, b) - overlap ** 2 / (4 * softness)


def ellipsoid(p, center, size, power=2):
    r = np.abs((p - center) / size)
    return (np.sum(r ** power, axis=-1) ** (1 / power) - 1) * min(size)


def view_rotation(yaw=0, pitch=0, roll=0):
    cy, sy = np.cos(yaw), np.sin(yaw)
    cx, sx = np.cos(pitch), np.sin(pitch)
    cz, sz = np.cos(roll), np.sin(roll)
    yaw_matrix = np.array(((cy, 0, -sy), (0, 1, 0), (sy, 0, cy)))
    pitch_matrix = np.array(((1, 0, 0), (0, cx, sx), (0, -sx, cx)))
    roll_matrix = np.array(((cz, -sz, 0), (sz, cz, 0), (0, 0, 1)))
    return roll_matrix @ pitch_matrix @ yaw_matrix


def bones(flex, thumb, spread):
    segments = []
    splays = np.radians(np.array((-8., -2., 5., 12.)) * spread)
    for i, angles in enumerate(flex):
        base = KNUCKLES[i]
        for j, bend in enumerate(np.cumsum(np.radians(angles))):
            advance = np.array((np.sin(splays[i]) * np.cos(bend),
                                -np.cos(splays[i]) * np.cos(bend), -np.sin(bend))) * LENGTHS[i, j]
            tip = base + advance
            segments.append((base, tip, RADII[i,j], RADII[i,j+1]))
            base = tip
    sizes = (1.52, 1.36, 1.19, 1.03)
    segments.extend((thumb[i], thumb[i+1], sizes[i], sizes[i+1]) for i in range(3))
    return [(start, end - start, (end - start) / np.dot(end - start, end - start), low, high - low)
            for start, end, low, high in segments]


def model(flex, thumb, spread):
    segments = bones(flex, thumb, spread)

    def sample(p):
        palm = ellipsoid(p, (12.82, 17.16, -.01), (4.67, 5.0, 2.24), 2.43)
        knuckles = ellipsoid(p, (12.60, 13.69, -.11), (4.25, 2.32, 1.77), 2.22)
        wrist = ellipsoid(p, (13.21, 22.56, -.22), (2.47, 4.31, 1.67), 2.33)
        cuff = ellipsoid(p, (13.31, 25.11, -.22), (2.63, 1.37, 1.78), 2.55)
        hand = smooth_union(smooth_union(palm, knuckles, 1.04), wrist, .77)
        for start, bone, normalized, radius, taper in segments:
            v = p - start
            t = np.clip(np.sum(v * normalized, axis=-1), 0, 1)
            distance = np.linalg.norm(v - t[..., None] * bone, axis=-1) - (radius + t * taper)
            hand = smooth_union(hand, distance, .42)
        return np.maximum(smooth_union(hand, cuff, .34), p[..., 1] - 26.25)

    return sample


def cursor_surface(from_pose, to_pose, fraction, angle=0):
    start = POSES[from_pose]
    end = POSES[to_pose]
    flex, thumb, spread, pitch = [a * (1 - fraction) + b * fraction for a,b in zip(start,end)]
    shape = model(flex, thumb, spread)
    bank = angle / .20
    camera = view_rotation(-.11 + bank * .68, pitch + bank * .19, bank * .07)

    def sample(p):
        return shape((p - HOTSPOT) @ camera + HOTSPOT)

    return sample


def click_surface(step):
    down = np.clip((step - 3) / 9, 0, 1)
    down = down * down * (3 - 2 * down)
    flex = POINT.copy().astype(float)
    flex[0] += down * np.array((27, 29, 13))
    shape = model(flex, THUMB_TUCK, .52)
    camera = view_rotation(-.11, -.04 + .13 * down)

    def sample(p):
        return shape((p - HOTSPOT) @ camera + HOTSPOT)

    return sample


def wave_surface(step):
    phase = step / WAVE_STEPS

    def ease(value):
        t = np.clip(value, 0, 1)
        return t * t * (3 - 2 * t)

    # The index dips first, followed by a fan from index to pinky.
    opened = np.array([ease((phase - start) / .17) * (1 - ease((phase - end) / .17))
                       for start, end in ((.08, .80), (.17, .73), (.26, .66), (.35, .59))])
    flex = POINT * (1 - opened[:, None]) + OPEN * opened[:, None]
    flex[0] += np.array((26, 26, 9)) * ease(phase / .09) * (1 - ease((phase - .07) / .13))
    thumb = THUMB_TUCK + (THUMB_OPEN - THUMB_TUCK) * (.38 * opened[3])
    shape = model(flex, thumb, .52 + .42 * np.max(opened[1:]))
    camera = view_rotation(-.11, -.04)

    def sample(p):
        return shape((p - HOTSPOT) @ camera + HOTSPOT)

    return sample


def typing_glove(strike):
    flex = np.array(((17., 22., 8.), (21., 26., 11.), (24., 29., 12.), (29., 34., 15.)))
    flex[0] += strike * np.array((25, 23, 15))
    flex[1] += strike * np.array((4, 5, 2))
    shape = model(flex, THUMB_TUCK, .74)
    camera = view_rotation(.14, .49, -.09)
    scale = .66

    def sample(p):
        return scale * shape((p / scale) @ camera + PIVOT)

    return sample


def typing_surface(left, right):
    left_hand = typing_glove(left)
    right_hand = typing_glove(right)

    def sample(p):
        a = left_hand((p - (5.86, 17.46, 0)) * (-1, 1, 1))
        b = right_hand(p - (18.93, 17.46, 0))
        return np.minimum(a, b)

    return sample


def silver(normal):
    nx, ny, nz = np.moveaxis(normal, -1, 0)
    rx, ry = 2 * nx * nz, 2 * ny * nz
    across = .88 * rx - .47 * ry
    along = .47 * rx + .88 * ry

    # Reflected studio lights are evaluated from the surface normal. A
    # bright center on a broad softbox gives the curve a continuous glint.
    softbox = np.exp(-((across + .22) / .81) ** 2 - ((along + .13) / .56) ** 2)
    glint = np.exp(-((across + .29) / .37) ** 2 - ((along + .16) / .23) ** 2)
    bounce = np.exp(-((rx - .69) / .54) ** 2 - ((ry - .43) / .77) ** 2)
    brightness = .18 + .52 * softbox + .54 * glint + .29 * bounce
    low = np.array((65, 69, 80))
    high = np.array((255, 255, 255))
    contrast = (brightness - .45) * 1.14 + .478
    levels = np.rint(np.clip(contrast, 0, 1) * 36) / 36
    return low + (high - low) * levels[..., None]


def render(sample):
    p = np.stack([X, Y, np.full_like(X, 8.)], axis=-1)
    for _ in range(90):
        distance = sample(p)
        marching = (distance >= .04) & (p[..., 2] > -6)
        if not np.any(marching):
            break
        p[..., 2] -= np.where(marching, np.maximum(.13, distance * .8), 0)
    distance = sample(p)
    hit = (p[..., 2] > -6) & (distance < .04)
    gradient = np.stack([sample(p + offset) - sample(p - offset) for offset in np.eye(3) * .19], -1)
    normal = gradient / np.maximum(1e-8, np.linalg.norm(gradient, axis=-1, keepdims=True))
    rgba = np.zeros((HEIGHT, WIDTH, 4), dtype=np.uint8)
    mask = np.pad(hit, 1)
    outline = (mask[1:-1,:-2] | mask[1:-1,2:] | mask[:-2,1:-1] | mask[2:,1:-1]) & ~hit
    rgba[outline] = [31, 26, 43, 255]
    rgba[hit, :3] = np.rint(silver(normal)[hit]).astype(np.uint8)
    rgba[hit, 3] = 255
    return Image.fromarray(rgba)


def save_sheet(path, surfaces, columns):
    rows = (len(surfaces) + columns - 1) // columns
    sheet = Image.new("RGBA", (WIDTH * columns, HEIGHT * rows))
    for cell, surface in enumerate(surfaces):
        position = (cell % columns * WIDTH, cell // columns * HEIGHT)
        sheet.paste(render(surface), position)
    sheet.save(path, optimize=True)


def main():
    assets = Path(__file__).resolve().parents[1] / "src/assets"
    poses = range(len(POSES))
    save_sheet(assets / "pointing-hand.png",
               [cursor_surface(pose, pose, 0, tilt) for tilt in TILTS for pose in poses], len(POSES))
    save_sheet(assets / "hand-transitions.png",
               [cursor_surface(start, end, fraction, tilt)
                for start, end in combinations(poses, 2) for fraction in KEYFRAMES
                for tilt in TRANSITION_TILTS], SHEET_COLUMNS)
    save_sheet(assets / "hand-click.png", [click_surface(step) for step in range(CLICK_STEPS + 1)], CLICK_COLUMNS)
    save_sheet(assets / "hand-idle-wave.png", [wave_surface(step) for step in range(WAVE_STEPS + 1)], WAVE_COLUMNS)
    depths = [step / 6 for step in range(7)]
    save_sheet(assets / "typing-hands.png",
               [typing_surface(left, right) for right in depths for left in depths], len(depths))


if __name__ == "__main__":
    main()
