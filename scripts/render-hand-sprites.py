"""Render the silver cursor, transition, and typing sprites (Python, NumPy, Pillow)."""

from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image


WIDTH, HEIGHT = 25, 28
SHEET_COLUMNS = 15
KEYFRAMES = (0.25, 0.5, 0.75)
X, Y = np.meshgrid(np.arange(WIDTH) + 0.5, np.arange(HEIGHT) + 0.5)

# Each finger is a knuckle, middle joint, and tip, in screen X/Y and depth.
# The fingertips curl away in Z, so the camera still sees the glove's back.
POINTING_FINGERS = (
    ((12.18, 11.38, 0.06), (12.20, 10.65, -1.98), (12.60, 12.51, -3.53)),
    ((15.29, 12.56, 0.06), (15.31, 11.83, -1.98), (15.71, 13.69, -3.53)),
    ((18.03, 14.25, 0.06), (18.05, 13.52, -1.98), (18.45, 15.38, -3.53)),
    ((7.50, 18.20, -0.82), (5.84, 15.88, -1.92), (7.12, 14.91, -2.22)),
)
OPEN_FINGERS = (
    ((12.70, 13.20, 0.28), (12.10, 8.15, 0.59), (11.65, 5.38, 0.82)),
    ((15.91, 13.66, 0.19), (16.09, 9.25, 0.36), (16.33, 6.56, 0.51)),
    ((18.43, 15.50, -0.20), (19.65, 11.70, 0.02), (20.55, 9.10, 0.16)),
    ((7.70, 18.10, -0.53), (5.73, 15.58, -0.17), (4.37, 13.70, 0.04)),
)
GRASPING_FINGERS = (
    ((12.51, 13.16, 0.18), (12.37, 9.92, 0.91), (12.15, 8.66, 1.03)),
    ((15.82, 14.17, 0.09), (15.85, 11.60, 0.44), (15.91, 10.02, 0.53)),
    ((18.32, 15.60, -0.39), (18.68, 13.72, -0.05), (19.06, 12.39, 0.12)),
    ((7.70, 18.10, -0.53), (6.18, 15.86, -0.78), (5.16, 14.68, -0.99)),
)

# Sprite-column order matches handFrames in HandCursor.tsx.
POSES = np.array([
    (((10.76, 15., .11), (7.59, 9.16, .83), (4.65, 5., .58)), *POINTING_FINGERS),
    (((11.11, 15., .11), (7.73, 9.13, .83), (4.65, 4.8, .58)), *POINTING_FINGERS),
    (((10.52, 15., .11), (7.47, 9.14, .91), (4.65, 4.75, .64)), *POINTING_FINGERS),
    (((10.91, 15., .11), (7.65, 9.28, .83), (4.65, 5.6, .58)), *POINTING_FINGERS),
    (((10.9, 13.99, -2.54), (9.48, 11.38, .19), (9.77, 12.28, -.72)), *POINTING_FINGERS),
    (((9.7, 13.4, .14), (8.25, 9.92, .43), (7.15, 7.45, .55)), *OPEN_FINGERS),
    (((10.76, 15., .11), (7.76, 9.05, 1.51), (5.4, 6.7, .12)), *POINTING_FINGERS),
    (((10.76, 15., .11), (7.76, 9.05, 1.51), (6.2, 8.2, -.5)), *POINTING_FINGERS),
    (((10.42, 14.82, .42), (7.28, 8.58, 1.31), (4.2, 4.05, .83)), *POINTING_FINGERS),
    (((9.05, 13.35, .24), (8.35, 9.26, 1.34), (8.12, 9.54, -.16)), *GRASPING_FINGERS),
])
RADIUS = np.array([
    (1.98, 1.76, 1.62, 1.45, 1.79),
    (1.98, 1.76, 1.62, 1.45, 1.79),
    (1.98, 1.76, 1.62, 1.45, 1.79),
    (1.98, 1.76, 1.62, 1.45, 1.79),
    (1.97, 1.76, 1.62, 1.45, 1.79),
    (1.47, 1.49, 1.38, 1.29, 1.56),
    (2.02, 1.76, 1.62, 1.45, 1.79),
    (2.02, 1.76, 1.62, 1.45, 1.79),
    (1.86, 1.76, 1.62, 1.45, 1.79),
    (1.61, 1.68, 1.51, 1.39, 1.73),
])
SWAY = np.array([0, .35, -.24, .15, 0, 0, .19, .46, -.28, 0])
HOTSPOTS = ((3, 3), (3, 3), (3, 3), (3, 3), (9, 10), (9, 10), (4, 5), (5, 7), (3, 2), (9, 10))
TILTS = (-.20, -.10, 0, .10, .20)


def smooth_union(a, b, softness):
    overlap = np.maximum(0, softness - np.abs(a - b))
    return np.minimum(a, b) - overlap ** 2 / (4 * softness)


def ellipsoid(p, center, size, power=2):
    r = np.abs((p - center) / size)
    return (np.sum(r ** power, axis=-1) ** (1 / power) - 1) * min(size)


def capsule(p, start, end, radius):
    bone = end - start
    v = p - start
    projection = np.clip(np.sum(v * bone, axis=-1) / np.dot(bone, bone), 0, 1)
    return np.linalg.norm(v - projection[..., None] * bone, axis=-1) - radius


def cursor_surface(from_pose, to_pose, fraction, angle=0):
    # Interpolate joint positions before ray marching. The fingers move in 3D
    # and occlude each other naturally before we sample the logical pixel grid.
    joints = POSES[from_pose] * (1 - fraction) + POSES[to_pose] * fraction
    radii = RADIUS[from_pose] * (1 - fraction) + RADIUS[to_pose] * fraction
    sway = SWAY[from_pose] * (1 - fraction) + SWAY[to_pose] * fraction
    pivot = np.array([*HOTSPOTS[from_pose], 0])
    c, s = np.cos(angle), np.sin(angle)
    rotation = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

    def sample(p):
        p = (p - pivot) @ rotation + pivot
        hand = ellipsoid(p, (13.19 + sway, 17.78, .08), (6., 5.89, 2.72), 3.15)
        hand = smooth_union(hand, ellipsoid(p, (13.7 + sway, 13.32, .3), (5.43, 2.65, 2.24)), 1.4)
        hand = smooth_union(hand, ellipsoid(p, (14.95 + sway, 22., -.48), (4.9, 4.17, 2.35)), 1.4)
        for index, ((a, b, c), radius) in enumerate(zip(joints, radii)):
            digit = smooth_union(capsule(p, a, b, radius), capsule(p, b, c, radius * .93), .58)
            if index == 4:
                thumb = digit
            else:
                hand = smooth_union(hand, digit, 1.25 if index == 0 else .76)
        cuff = ellipsoid(p, (15.35 + sway, 24.1, -.18), (4.52, 1.66, 2.64))
        parts = np.stack([hand, thumb, cuff], axis=-1)
        return np.min(parts, axis=-1), np.argmin(parts, axis=-1)

    return sample


def typing_glove(p, strike):
    palm = ellipsoid(p, (5.6, 17.6, .05), (3.65, 3.45, 1.84))
    wrist = ellipsoid(p, (4.8, 20.7, -.38), (2.51, 2.63, 1.46))
    hand = smooth_union(palm, wrist, .74)
    for i, (bx, by, tx, ty, radius) in enumerate((
        (3.10, 16.2, 1.82, 13.35, .82),
        (4.41, 15.25, 3.86, 11.8, .91),
        (5.83, 15.1, 5.87, 11.35, .95),
        (7.23, 15.8, 8.25, 11.9, .96),
    )):
        bend = strike * (0, 0, .27, 1)[i]
        base = np.array((bx, by, .38))
        joint = np.array(((bx + tx) / 2, (by + ty) / 2 - .28, 1.36))
        end = np.array((tx + bend * .4, ty + bend * 1.52, .35 - bend * 1.48))
        digit = smooth_union(capsule(p, base, joint, radius), capsule(p, joint, end, radius * .89), .36)
        hand = smooth_union(hand, digit, .43)
    base = np.array((7.3, 18.4, .41))
    joint = np.array((8.29, 16.88, .33))
    end = np.array((9.42, 16.27, -.44))
    thumb = smooth_union(capsule(p, base, joint, 1.01), capsule(p, joint, end, .88), .35)
    cuff = ellipsoid(p, (4.38, 22.62, -.03), (2.6, 1.25, 1.48))
    parts = np.stack([hand, thumb, cuff], axis=-1)
    return np.min(parts, axis=-1), np.argmin(parts, axis=-1)


def typing_surface(left, right):
    def sample(p):
        a, left_part = typing_glove(p - (.5, 0, 0), left)
        b, right_part = typing_glove(p * (-1, 1, 1) + (24.1, .65, 0), right)
        return np.minimum(a, b), np.where(a <= b, left_part, right_part)

    return sample


def smoothstep(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def silver(normal, position, part):
    nx, ny, nz = np.moveaxis(normal, -1, 0)
    rx, ry = 2 * nx * nz, 2 * ny * nz
    band = ry + .26 * rx + .018 * (position[..., 1] - 17)

    # A bright softbox, dark studio horizon, and lower bounce reflected in
    # the silver. Narrow bright strips give the highlights hard metal edges.
    upper = .52 * (1 - smoothstep(-.10, .23, band))
    bounce = .46 * smoothstep(.36, .80, band)
    strip = .38 * np.exp(-((band + .30) / .12) ** 2)
    flash = .32 * np.exp(-((rx + .48) / .38) ** 2 - ((ry + .26) / .22) ** 2)
    rim = .22 * smoothstep(.62, .96, rx) * smoothstep(0, .48, nz)
    brightness = .19 + upper + bounce + strip + flash + rim
    brightness += np.where(part == 2, -.07 + .15 * np.exp(-((band - .30) / .15) ** 2), 0)
    low = np.array((30, 37, 50))
    high = np.array((250, 253, 255))
    return low + (high - low) * np.clip(brightness, 0, 1)[..., None]


def render(sample):
    p = np.stack([X, Y, np.full_like(X, 8.)], axis=-1)
    for _ in range(90):
        distance, _ = sample(p)
        marching = (distance >= .04) & (p[..., 2] > -6)
        if not np.any(marching):
            break
        p[..., 2] -= np.where(marching, np.maximum(.13, distance * .8), 0)
    distance, part = sample(p)
    hit = (p[..., 2] > -6) & (distance < .04)
    gradient = np.stack([sample(p + offset)[0] - sample(p - offset)[0] for offset in np.eye(3) * .16], -1)
    normal = gradient / np.maximum(1e-8, np.linalg.norm(gradient, axis=-1, keepdims=True))
    rgba = np.zeros((HEIGHT, WIDTH, 4), dtype=np.uint8)
    mask = np.pad(hit, 1)
    outline = (mask[1:-1,:-2] | mask[1:-1,2:] | mask[:-2,1:-1] | mask[2:,1:-1]) & ~hit
    rgba[outline] = [29, 27, 44, 255]
    rgba[hit, :3] = np.rint(silver(normal, p, part)[hit]).astype(np.uint8)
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
               [cursor_surface(start, end, fraction)
                for start, end in combinations(poses, 2) for fraction in KEYFRAMES], SHEET_COLUMNS)
    strikes = [(0, 0), (1, 0), (.48, 0), (0, 1), (0, .48)]
    save_sheet(assets / "typing-hands.png", [typing_surface(left, right) for left, right in strikes], len(strikes))


if __name__ == "__main__":
    main()
