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

# The rest pose is palm-forward: thumb at the right, three curled fingertips
# visible on the palm, and the index pointing straight up from the wrist.
INDEX = np.array(((13.26, 13.37, .15), (13.42, 8.27, .86), (12.69, 2.34, 1.12)))
CURLED = (
    ((10.79, 13.90, .40), (9.83, 10.40, 2.81), (9.02, 15.40, 3.72)),
    ((8.77, 14.82, .40), (7.82, 11.93, 2.43), (7.48, 16.53, 3.12)),
    ((7.25, 16.15, .25), (6.42, 13.47, 1.82), (6.37, 17.33, 2.32)),
)
THUMB = ((13.65, 19.25, 1.00), (16.88, 15.11, 2.47), (20.22, 12.91, 2.06))
POINT = np.array((INDEX, *CURLED, THUMB))
OPEN = np.array((
    ((13.30, 13.4, .08), (14.40, 8.7, .20), (15.36, 4.47, .09)),
    ((10.81, 13.8, .26), (10.82, 7.1, .42), (10.57, 3.53, .34)),
    ((8.78, 14.7, .25), (7.6, 8.9, .44), (7.00, 5.33, .33)),
    ((7.29, 15.9, .19), (5.66, 11.33, .42), (4.44, 8.36, .31)),
    ((13.65, 19.25, 1.00), (17.06, 16.2, 1.62), (20.19, 14.34, 1.20)),
))
FIST = np.array((
    ((13.26, 13.35, .36), (13.75, 11.58, 2.86), (13.41, 15.74, 3.17)),
    ((10.79, 13.90, .40), (10.30, 11.51, 2.97), (10.04, 16.49, 3.10)),
    ((8.77, 14.82, .40), (7.83, 12.59, 2.53), (7.76, 16.85, 2.71)),
    ((7.25, 16.15, .25), (6.65, 14.04, 2.20), (6.71, 17.29, 2.63)),
    ((13.65, 19.25, 1.00), (14.88, 16.47, 3.23), (12.93, 15.99, 4.09)),
))
RADIUS = (1.43, 1.43, 1.26, 1.1, 1.65)
TILTS = tuple(step * .05 for step in range(-4, 5))
PIVOT = np.array((12.5, 14.0, 0.0))
HOTSPOT = np.array((12, 1, 0))
CLICK_STEPS = 12
CLICK_COLUMNS = 4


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


def view_rotation(yaw=0, pitch=0, roll=0):
    cy, sy = np.cos(yaw), np.sin(yaw)
    cx, sx = np.cos(pitch), np.sin(pitch)
    cz, sz = np.cos(roll), np.sin(roll)
    yaw_matrix = np.array(((cy, 0, -sy), (0, 1, 0), (sy, 0, cy)))
    pitch_matrix = np.array(((1, 0, 0), (0, cx, sx), (0, -sx, cx)))
    roll_matrix = np.array(((cz, -sz, 0), (sz, cz, 0), (0, 0, 1)))
    return roll_matrix @ pitch_matrix @ yaw_matrix


def model(joints):
    def sample(p):
        palm = ellipsoid(p, (11.59, 18.28, .02), (4.77, 5.42, 2.43), 2.42)
        knuckles = ellipsoid(p, (11.13, 14.54, .24), (4.43, 2.98, 2.08))
        wrist = ellipsoid(p, (11.72, 23.30, -.35), (3.36, 4.89, 1.99), 2.55)
        thumb_pad = ellipsoid(p, (14.00, 17.35, 1.06), (2.21, 3.62, 1.77))
        hand = smooth_union(smooth_union(palm, knuckles, 1.35), wrist, 1.32)
        hand = smooth_union(hand, thumb_pad, 1.22)
        for i, ((a, b, c), radius) in enumerate(zip(joints, RADIUS)):
            digit = smooth_union(capsule(p, a, b, radius), capsule(p, b, c, radius * .87), .47)
            hand = smooth_union(hand, digit, .83 if i in (0, 4) else .48)
        # A straight wrist end like the cast-metal reference.
        return np.maximum(hand, p[..., 1] - 26.25)

    return sample


# Column order matches handFrames in HandCursor.tsx.
IDLE = POINT.copy()
IDLE[0, 2] += (.19, .17, .14)
READY = POINT.copy()
READY[0, 2] += (.10, -.32, .18)
TAP = READY.copy()
TAP[0, 1:] += ((0, .13, .33), (.18, .39, .50))
POSES = (POINT, IDLE, READY, TAP, FIST, OPEN, .57 * FIST + .43 * OPEN)
GRAB_YAW = np.pi - .17
VIEWS = ((-.17, -.04), (-.12, -.04), (-.23, -.07), (-.21, -.06),
         (GRAB_YAW, .13), (GRAB_YAW, -.02), (GRAB_YAW, .06))


def cursor_surface(from_pose, to_pose, fraction, angle=0):
    joints = POSES[from_pose] * (1 - fraction) + POSES[to_pose] * fraction
    yaw, pitch = np.asarray(VIEWS[from_pose]) * (1 - fraction) + np.asarray(VIEWS[to_pose]) * fraction
    shape = model(joints)
    camera = view_rotation(yaw, pitch, angle)

    def sample(p):
        return shape((p - HOTSPOT - (0, 1, 0)) @ camera + HOTSPOT)

    return sample


def click_surface(step):
    # Lift is handled by the cursor hotspot. The mesh rolls a half turn
    # around the wrist before the index folds down into the click.
    turn = np.clip((step - 2) / 6, 0, 1)
    turn = turn * turn * (3 - 2 * turn)
    down = np.clip((step - 8) / 4, 0, 1)
    joints = POINT.copy()
    joints[0, 1] += np.array((-.15, 1.05, .92)) * down
    joints[0, 2] += np.array((-.45, 4.10, 3.8)) * down
    joints[4] = joints[4] * (1 - .20 * down) + FIST[4] * (.20 * down)
    shape = model(joints)
    camera = view_rotation(-.17 + np.pi * turn, -.04 + .23 * turn + .26 * down,
                           -.12 * np.sin(np.pi * turn))

    def sample(p):
        return shape((p - PIVOT - (0, 1, 0)) @ camera + PIVOT)

    return sample


def typing_glove(strike):
    joints = OPEN * .72 + FIST * .28
    joints[0, 1] += (0, .45 * strike, .64 * strike)
    joints[0, 2] += (0, 2.65 * strike, 2.35 * strike)
    shape = model(joints)
    camera = view_rotation(np.pi + .15, .60, -.13)
    scale = .63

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
    high = np.array((255, 254, 251))
    levels = np.rint(np.clip(brightness, 0, 1) * 36) / 36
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
               [cursor_surface(start, end, fraction)
                for start, end in combinations(poses, 2) for fraction in KEYFRAMES], SHEET_COLUMNS)
    save_sheet(assets / "hand-click.png", [click_surface(step) for step in range(CLICK_STEPS + 1)], CLICK_COLUMNS)
    depths = [step / 6 for step in range(7)]
    save_sheet(assets / "typing-hands.png",
               [typing_surface(left, right) for right in depths for left in depths], len(depths))


if __name__ == "__main__":
    main()
