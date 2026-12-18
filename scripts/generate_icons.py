#!/usr/bin/env python3
"""
Tạo bộ icon ứng dụng Android (ic_launcher.png) cho mọi độ phân giải mipmap
Không phụ thuộc thư viện ngoài (chỉ dùng thư viện chuẩn Python).
"""
import math
import os
import struct
import zlib

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE_RES = os.path.join(BASE_DIR, "app", "src", "main", "res")
PWA_ICONS_DIR = os.path.join(BASE_DIR, "app", "src", "main", "assets", "www", "icons")

SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def write_png(path, width, height, rgba_bytes):
    def chunk(tag, data):
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride:(y + 1) * stride])

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def dist_segment(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def render_icon(size, opaque_square=False):
    buf = bytearray(size * size * 4)
    cx = cy = (size - 1) / 2.0
    radius = size * 0.45
    corner_r = size * 0.22
    half_box = size * 0.44 - corner_r

    # Precompute 6 snowflake branches + chevrons
    segments = []
    arm_len = size * 0.30
    for k in range(6):
        ang = math.radians(k * 60 - 90)
        ex = cx + math.cos(ang) * arm_len
        ey = cy + math.sin(ang) * arm_len
        segments.append((cx, cy, ex, ey))
        # Branches on each arm
        for frac, blen in [(0.56, arm_len * 0.34), (0.80, arm_len * 0.22)]:
            bx = cx + math.cos(ang) * (arm_len * frac)
            by = cy + math.sin(ang) * (arm_len * frac)
            for side in (-1, 1):
                bang = ang + side * math.radians(48)
                segments.append((bx, by, bx + math.cos(bang) * blen, by + math.sin(bang) * blen))

    stroke = max(1.6, size * 0.036)

    for y in range(size):
        for x in range(size):
            if opaque_square:
                alpha_bg = 1.0
            else:
                # Rounded square SDF
                qx = abs(x - cx) - half_box
                qy = abs(y - cy) - half_box
                sdf = math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - corner_r
                if sdf > 1.0:
                    continue
                alpha_bg = max(0.0, min(1.0, 0.5 - sdf))

            # Rich cyan-to-deep-navy diagonal gradient
            t = max(0.0, min(1.0, (x + y) / (2.0 * size)))
            r = int(14 * (1 - t) + 15 * t)
            g = int(165 * (1 - t) + 23 * t)
            b = int(233 * (1 - t) + 42 * t)

            # Subtle outer ring glow
            d_center = math.hypot(x - cx, y - cy)
            ring_dist = abs(d_center - radius * 0.80)
            if ring_dist < stroke * 0.7:
                glow = max(0.0, 1.0 - ring_dist / (stroke * 0.7)) * 0.25
                r = int(r * (1 - glow) + 56 * glow)
                g = int(g * (1 - glow) + 189 * glow)
                b = int(b * (1 - glow) + 248 * glow)

            # Snowflake foreground
            min_d = 9999.0
            for x1, y1, x2, y2 in segments:
                d = dist_segment(x, y, x1, y1, x2, y2)
                if d < min_d:
                    min_d = d

            # Center hex hub
            hub_d = d_center - size * 0.065
            fg_d = min(min_d - stroke * 0.5, hub_d)

            if fg_d < 1.0:
                fg_a = max(0.0, min(1.0, 0.5 - fg_d))
                r = int(r * (1 - fg_a) + 248 * fg_a)
                g = int(g * (1 - fg_a) + 250 * fg_a)
                b = int(b * (1 - fg_a) + 252 * fg_a)

            idx = (y * size + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = int(alpha_bg * 255)

    return bytes(buf)


if __name__ == "__main__":
    for folder, sz in SIZES.items():
        out = os.path.join(BASE_RES, folder, "ic_launcher.png")
        write_png(out, sz, sz, render_icon(sz))
        print(f"Generated {out} ({sz}x{sz})")

    pwa_targets = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("apple-touch-icon.png", 180, True),
    ]
    for fname, sz, sq in pwa_targets:
        out = os.path.join(PWA_ICONS_DIR, fname)
        write_png(out, sz, sz, render_icon(sz, opaque_square=sq))
        print(f"Generated {out} ({sz}x{sz})")
