"""Optional offline exporter for the two packed, silent cat videos.

Run with Python, NumPy and OpenCV (including WebP and DIS optical flow).
All results are checked in. The Vite build never needs this tool.
"""
from pathlib import Path
import json

import cv2 as cv
import numpy as np

MEDIA = Path(__file__).resolve().parents[1] / 'src' / 'media'
cv.setNumThreads(4)


def read_poses(name, indices, width, height):
    video = cv.VideoCapture(str(MEDIA / (name + '.mp4')))
    poses = {}
    centers = {}
    for i in range(max(indices) + 1):
        success, frame = video.read()
        if not success:
            raise ValueError(f'Missing frame {i} of {name}')
        if i not in indices:
            continue
        rgb, mask = np.split(frame, 2)
        alpha = np.clip((mask[:, :, 0].astype(np.float32) - 6) / 243, 0, 1)
        if name == 'scuba':
            # Tight crops save GPU memory. Preserve the actual movement via
            # per-pose origins, including the vertical bob and lateral steps.
            x, y, w, h = cv.boundingRect((alpha > 0.04).astype(np.uint8))
            cx = np.clip(x + w // 2, width // 2, 768 - width // 2)
            cy = np.clip(y + h // 2, height // 2, 768 - height // 2)
            if w > width or h > height:
                raise ValueError('Pose clipped by crop')
        else:
            cx = cy = 384
        centers[i] = [int(cx) - 384, int(cy) - 384]
        roi = np.s_[cy-height//2:cy+height//2, cx-width//2:cx+width//2]
        alpha = alpha[roi]
        # WebP stores straight color. WebGL premultiplies during upload.
        color = rgb[roi].astype(np.float32) / np.maximum(0.06, alpha[:, :, None])
        if name == 'dance':
            # Make the dark rolling poses readable against the black stage.
            color *= 1.15
        poses[i] = np.clip(np.dstack((color, alpha * 255)), 0, 255).astype(np.uint8)
    video.release()
    return [poses[i] for i in indices], [centers[i] for i in indices]


def guide(pose):
    small = cv.resize(pose, (256, 256), interpolation=cv.INTER_AREA)
    light = cv.cvtColor(small[:, :, :3], cv.COLOR_BGR2GRAY)
    return cv.addWeighted(light, 0.62, small[:, :, 3], 0.38, 0)


def midpoint_flow(first, second, solver):
    # Evaluate both directions at their matching coordinates. The result is
    # one displacement field at the midpoint between two successive poses.
    f = solver.calc(first, second, None)
    b = solver.calc(second, first, None)
    yy, xx = np.mgrid[:256, :256].astype(np.float32)
    grid = np.dstack((xx, yy))
    delta = (f - b) * 0.5
    for _ in range(3):
        before = cv.remap(f, grid - delta * 0.5, None, cv.INTER_LINEAR)
        after = cv.remap(b, grid + delta * 0.5, None, cv.INTER_LINEAR)
        delta = (before - after) * 0.5
    delta = cv.resize(delta, (96, 96), interpolation=cv.INTER_AREA)
    # Store signed offsets in R/G, 1.5 units per pixel on the 256px guide.
    out = np.zeros((96, 96, 3), dtype=np.uint8)
    out[:, :, 2:0:-1] = np.clip(np.rint(delta * 1.5 + 128), 0, 255)
    return out


def export(name, indices, columns, crop, cell, steps):
    poses, centers = read_poses(name, indices, *crop)
    rows = len(indices) // columns
    assert len(indices) == columns * rows
    atlas = np.empty((cell[1] * rows, cell[0] * columns, 4), dtype=np.uint8)
    vectors = np.zeros((96 * rows, 96 * columns, 3), dtype=np.uint8)
    solver = cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_MEDIUM)
    guides = [guide(pose) for pose in poses]
    for i, pose in enumerate(poses):
        y, x = divmod(i, columns)
        tile = cv.resize(pose, cell, interpolation=cv.INTER_AREA)
        atlas[y*cell[1]:(y+1)*cell[1], x*cell[0]:(x+1)*cell[0]] = tile
        if i < steps:
            flow = midpoint_flow(guides[i], guides[(i + 1) % steps], solver)
            vectors[y*96:(y+1)*96, x*96:(x+1)*96] = flow
        else:
            vectors[y*96:(y+1)*96, x*96:(x+1)*96, 1:] = 128
    assert cv.imwrite(str(MEDIA / f'{name}.webp'), atlas, [cv.IMWRITE_WEBP_QUALITY, 91])
    assert cv.imwrite(str(MEDIA / f'{name}-flow.png'), vectors, [cv.IMWRITE_PNG_COMPRESSION, 9])
    metadata = dict(columns=columns, rows=rows, crop=crop, centers=centers, steps=steps)
    (MEDIA / f'{name}.json').write_bytes((json.dumps(metadata) + '\n').encode('utf-8'))
    print(name, len(indices), atlas.shape, flush=True)


if __name__ == '__main__':
    # One side-to-side step spans four bounces. Remove the 25→30 fps repeats.
    export('scuba', [f for f in range(16, 70) if f % 6 != 5], 9, (484, 660), (352, 480), 45)
    # Use the slowest, most detailed turn. Keep the intentional stand as a
    # separate pose. Interpolating through that jump would produce a ghost.
    export('dance', list(range(223, 242)) + [60], 5, (768, 768), (448, 448), 19)
