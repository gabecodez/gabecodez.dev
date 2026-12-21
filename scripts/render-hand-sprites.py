"""Render the silver cursor, transition, and typing sprites (Python, NumPy, Pillow)."""

from itertools import combinations
from pathlib import Path

import numpy as np
from PIL import Image


WIDTH, HEIGHT = 25, 28
SHEET_COLUMNS = 21
# Keep these steps in sync with the cursor playback in HandCursor.tsx.
KEYFRAMES = tuple(step / 8 for step in range(1, 8))
X, Y = np.meshgrid(np.arange(WIDTH) + 0.5, np.arange(HEIGHT) + 0.5)

# Dorsal view. The index and thumb sit on the left. Positive flex rolls
# the finger tips away from the viewer, into the palm.
KNUCKLES = np.array([(-3.02, -3.58, .42), (-.93, -4.23, .51), (1.45, -3.88, .44), (3.23, -3.09, .17)])
BONES = ((3.5, 2.60, 1.93), (3.57, 2.63, 1.98), (3.23, 2.42, 1.80), (2.62, 1.95, 1.5))
RADII = (1.39, 1.36, 1.28, 1.12)
FOLDED = ((72, 85, 30), (76, 87, 28), (78, 88, 27))
THUMB_CLOSED = np.array([(-2.85, 1.22, -.30), (-4.20, -.28, -.58), (-4.63, -1.61, -1.17), (-3.81, -2.77, -1.42)])
THUMB_OPEN = np.array([(-2.85, 1.22, -.30), (-4.55, -.18, -.22), (-6.14, -1.34, -.03), (-6.95, -2.66, -.09)])

# Finger flexion in degrees, thumb openness, and wrist angle. The order
# matches handFrames in HandCursor.tsx.
POSES = (
    (((-5, 7, 3), *FOLDED), .14, -.37),
    (((-9, 5, 3), *FOLDED), .14, -.34),
    (((-12, 6, 3), *FOLDED), .18, -.39),
    (((5, 15, 8), *FOLDED), .20, -.34),
    (((70, 82, 29), (67, 83, 33), (73, 87, 31), (76, 89, 26)), .04, -.21),
    (((8, 9, 8), (3, 9, 6), (8, 13, 7), (13, 17, 8)), .82, -.20),
    (((13, 20, 9), *FOLDED), .16, -.36),
    (((28, 30, 16), *FOLDED), .12, -.34),
    (((-10, 4, 3), *FOLDED), .17, -.40),
    (((36, 41, 17), (29, 38, 17), (36, 42, 19), (42, 45, 20)), .48, -.21),
)
HOTSPOTS = ((3, 3), (3, 3), (3, 3), (3, 3), (9, 10), (9, 10), (4, 5), (5, 7), (3, 2), (9, 10))
TILTS = tuple(step * .05 for step in range(-4, 5))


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


def rotation(angle):
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def digit_segments(flex, openness):
    spread = np.radians(np.array([-6., -2., 4., 9.]) * (.65 + .92 * openness))
    segments = []
    for i, knuckle in enumerate(KNUCKLES):
        joint = knuckle
        bends = np.cumsum(np.radians(flex[i]))
        for length, bend, taper in zip(BONES[i], bends, (1., .88, .77)):
            advance = length * np.array((np.sin(spread[i]) * np.cos(bend),
                                         -np.cos(spread[i]) * np.cos(bend), -np.sin(bend)))
            tip = joint + advance
            segments.append((joint, tip, RADII[i] * taper))
            joint = tip
    thumb = THUMB_CLOSED * (1 - openness) + THUMB_OPEN * openness
    for i, radius in enumerate((1.39, 1.21, 1.08)):
        segments.append((thumb[i], thumb[i + 1], radius))
    return segments


def glove_surface(flex, openness):
    segments = digit_segments(flex, openness)

    def sample(p):
        palm = ellipsoid(p, (0, .29, .04), (4.14, 4.30, 2.16), 2.65)
        ridge = ellipsoid(p, (.01, -2.89, .08), (3.91, 2.06, 1.85))
        wrist = ellipsoid(p, (.19, 4.44, -.23), (2.87, 2.84, 1.60))
        cuff = ellipsoid(p, (.29, 6.52, -.31), (2.91, 1.25, 1.72), 3.2)
        hand = smooth_union(smooth_union(palm, ridge, .94), wrist, .98)
        for start, end, radius in segments:
            hand = smooth_union(hand, capsule(p, start, end, radius), .58)
        return smooth_union(hand, cuff, .40), np.where(cuff < hand, 2, 0)

    return sample


def cursor_surface(from_pose, to_pose, fraction, angle=0):
    first, thumb_start, wrist_start = POSES[from_pose]
    last, thumb_end, wrist_end = POSES[to_pose]
    arc = np.sin(np.pi * fraction)
    # The middle finger leads the opening. The little finger follows.
    timing = np.clip(fraction + arc * np.array((.04, .09, .01, -.08)), 0, 1)[:, None]
    flex = np.asarray(first) * (1 - timing) + np.asarray(last) * timing
    openness = thumb_start * (1 - fraction) + thumb_end * fraction
    surface = glove_surface(flex, openness)
    turn = rotation(wrist_start * (1 - fraction) + wrist_end * fraction)
    tilt = rotation(angle)
    a, b = np.array(HOTSPOTS[from_pose]), np.array(HOTSPOTS[to_pose])
    pivot = np.append(a * (1 - fraction) + b * fraction, 0)
    center = (12.92, 15.45, 0)

    def sample(p):
        point = (p - pivot) @ tilt + pivot
        return surface((point - center) @ turn)

    return sample


def typing_glove(strike):
    flex = np.array(((13., 19., 10.), (18., 25., 11.), (23., 29., 13.), (33., 31., 18.)))
    # The index hinges down toward the key with a smaller sympathetic motion
    # in the middle finger. The wrist stays planted through the strike.
    flex[0] += strike * np.array((29, 24, 15))
    flex[1] += strike * np.array((3, 5, 3))
    turn = rotation(-.12)
    surface = glove_surface(flex, .24)
    scale = .68

    def sample(p):
        distance, part = surface((p @ turn) / scale)
        return distance * scale, part

    return sample


def typing_surface(left, right):
    left_glove = typing_glove(left)
    right_glove = typing_glove(right)

    def sample(p):
        a, left_part = left_glove((p - (5.52, 19.0, 0)) * (-1, 1, 1))
        b, right_part = right_glove(p - (19.28, 19.0, 0))
        return np.minimum(a, b), np.where(a <= b, left_part, right_part)

    return sample


def silver(normal, part):
    nx, ny, nz = np.moveaxis(normal, -1, 0)
    rx, ry = 2 * nx * nz, 2 * ny * nz
    across = .91 * rx + .41 * ry
    along = -.41 * rx + .91 * ry

    # One large diagonal softbox and a reflected fill keep the highlight
    # continuous across the palm, knuckles, and wrist.
    softbox = np.exp(-((across + .21) / .94) ** 2 - ((along + .19) / .62) ** 2)
    shine = np.exp(-((across + .33) / .50) ** 2 - ((along + .12) / .27) ** 2)
    core = np.exp(-((across + .37) / .27) ** 2 - ((along + .12) / .18) ** 2)
    bounce = np.exp(-((rx - .46) / .71) ** 2 - ((ry - .54) / .71) ** 2)
    edge = np.exp(-((rx - .77) / .26) ** 2 - ((ry + .15) / .54) ** 2)
    brightness = .17 + .44 * softbox + .39 * shine + .46 * core + .22 * bounce + .18 * edge
    brightness *= np.where(part == 2, .94, 1)
    low = np.array((81, 99, 134))
    high = np.array((253, 254, 255))
    return low + (high - low) * np.clip(brightness, 0, 1)[..., None]


def render(sample):
    center = np.stack([X, Y, np.full_like(X, 8.)], axis=-1)
    offsets = np.array([(0, 0, 0), (-.24, -.24, 0), (.24, -.24, 0), (-.24, .24, 0), (.24, .24, 0)])
    p = center + offsets[:, None, None, :]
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
    # Average lighting samples inside the hand. The center ray alone decides
    # the silhouette, so the pixel outline and transparency stay crisp.
    colors = silver(normal, part)
    color = np.sum(np.where(hit[..., None], colors, 0), axis=0) / np.maximum(np.sum(hit, axis=0)[..., None], 1)
    hit = hit[0]
    rgba = np.zeros((HEIGHT, WIDTH, 4), dtype=np.uint8)
    mask = np.pad(hit, 1)
    outline = (mask[1:-1,:-2] | mask[1:-1,2:] | mask[:-2,1:-1] | mask[2:,1:-1]) & ~hit
    rgba[outline] = [29, 27, 44, 255]
    rgba[hit, :3] = np.rint(color[hit]).astype(np.uint8)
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
    depths = [step / 6 for step in range(7)]
    save_sheet(assets / "typing-hands.png",
               [typing_surface(left, right) for right in depths for left in depths], len(depths))


if __name__ == "__main__":
    main()
