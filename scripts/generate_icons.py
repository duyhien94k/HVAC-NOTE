#!/usr/bin/env python3
"""
Tạo bộ icon ứng dụng Android (ic_launcher.png) cho mọi độ phân giải mipmap
Không phụ thuộc thư viện ngoài (chỉ dùng thư viện chuẩn Python).
"""
import os
import struct
import zlib

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE_RES = os.path.join(BASE_DIR, "app", "src", "main", "res")
PWA_ICONS_DIR = os.path.join(BASE_DIR, "app", "src", "main", "assets", "www", "icons")

MASTER_ICON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app_icon.png")
MASTER_LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app_logo.png")

SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

ADAPTIVE_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

BG_RGB = (15, 79, 131)  # #0F4F83 matching @color/ic_launcher_background


def paeth(a, b, c):
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def read_png_rgba(path):
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"Not a valid PNG: {path}")
    pos = 8
    width = height = bit_depth = color_type = 0
    idat = bytearray()
    while pos < len(data):
        length = struct.unpack("!I", data[pos:pos + 4])[0]
        tag = data[pos + 4:pos + 8]
        chunk_data = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if tag == b"IHDR":
            width, height, bit_depth, color_type, _, _, _ = struct.unpack("!IIBBBBB", chunk_data)
        elif tag == b"IDAT":
            idat.extend(chunk_data)
        elif tag == b"IEND":
            break

    if bit_depth != 8 or color_type not in (2, 6):
        raise ValueError(f"Unsupported PNG format: bit_depth={bit_depth}, color_type={color_type}")

    bpp = 4 if color_type == 6 else 3
    stride = width * bpp
    raw = zlib.decompress(bytes(idat))
    rgba = bytearray(width * height * 4)
    prev = bytearray(stride)

    in_pos = 0
    for y in range(height):
        ftype = raw[in_pos]
        in_pos += 1
        row = bytearray(raw[in_pos:in_pos + stride])
        in_pos += stride
        if ftype == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                up = prev[i]
                up_left = prev[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + paeth(left, up, up_left)) & 0xFF
        elif ftype != 0:
            raise ValueError(f"Unsupported PNG filter type: {ftype}")

        prev = row
        out_base = y * width * 4
        if bpp == 4:
            rgba[out_base:out_base + width * 4] = row
        else:
            for x in range(width):
                s = x * 3
                d = out_base + x * 4
                rgba[d] = row[s]
                rgba[d + 1] = row[s + 1]
                rgba[d + 2] = row[s + 2]
                rgba[d + 3] = 255

    return width, height, bytes(rgba)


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


def downsample_rgba(src_w, src_h, src_rgba, dst_sz, opaque_square=False, content_scale=1.0):
    if src_w == dst_sz and src_h == dst_sz and not opaque_square and abs(content_scale - 1.0) < 1e-6:
        return src_rgba

    buf = bytearray(dst_sz * dst_sz * 4)
    bg_r, bg_g, bg_b = BG_RGB
    if opaque_square:
        for i in range(0, len(buf), 4):
            buf[i] = bg_r
            buf[i + 1] = bg_g
            buf[i + 2] = bg_b
            buf[i + 3] = 255

    draw_sz = dst_sz * content_scale
    offset = (dst_sz - draw_sz) / 2.0

    for dy in range(dst_sz):
        ny0 = (dy - offset) / draw_sz
        ny1 = (dy + 1 - offset) / draw_sz
        if ny1 <= 0.0 or ny0 >= 1.0:
            continue
        sy0 = max(0.0, ny0) * src_h
        sy1 = min(1.0, ny1) * src_h
        iy0 = max(0, int(sy0))
        iy1 = min(src_h - 1, int(sy1))
        cov_y = min(1.0, (min(1.0, ny1) - max(0.0, ny0)) * draw_sz)

        for dx in range(dst_sz):
            nx0 = (dx - offset) / draw_sz
            nx1 = (dx + 1 - offset) / draw_sz
            if nx1 <= 0.0 or nx0 >= 1.0:
                continue
            sx0 = max(0.0, nx0) * src_w
            sx1 = min(1.0, nx1) * src_w
            ix0 = max(0, int(sx0))
            ix1 = min(src_w - 1, int(sx1))
            cov_x = min(1.0, (min(1.0, nx1) - max(0.0, nx0)) * draw_sz)

            ar = ag = ab = aa = wsum = 0.0
            for sy in range(iy0, iy1 + 1):
                wy = min(sy + 1.0, sy1) - max(float(sy), sy0)
                if wy <= 0:
                    continue
                row_off = sy * src_w * 4
                for sx in range(ix0, ix1 + 1):
                    wx = min(sx + 1.0, sx1) - max(float(sx), sx0)
                    if wx <= 0:
                        continue
                    w = wx * wy
                    i = row_off + sx * 4
                    a = src_rgba[i + 3] / 255.0
                    ar += src_rgba[i] * a * w
                    ag += src_rgba[i + 1] * a * w
                    ab += src_rgba[i + 2] * a * w
                    aa += a * w
                    wsum += w

            idx = (dy * dst_sz + dx) * 4
            if aa > 1e-6 and wsum > 0:
                alpha = min(1.0, (aa / wsum) * cov_x * cov_y)
                r = ar / aa
                g = ag / aa
                b = ab / aa
            else:
                alpha = 0.0
                r = g = b = 0.0

            if opaque_square:
                r = r * alpha + bg_r * (1.0 - alpha)
                g = g * alpha + bg_g * (1.0 - alpha)
                b = b * alpha + bg_b * (1.0 - alpha)
                alpha_byte = 255
            else:
                alpha_byte = int(round(alpha * 255.0))

            buf[idx] = max(0, min(255, int(round(r))))
            buf[idx + 1] = max(0, min(255, int(round(g))))
            buf[idx + 2] = max(0, min(255, int(round(b))))
            buf[idx + 3] = alpha_byte

    return bytes(buf)


GRAD_TL = (14.0, 147.0, 197.0)   # #0E93C5
GRAD_MID = (15.0, 86.0, 140.0)   # #0F568C
GRAD_BR = (20.0, 38.0, 84.0)     # #142654


def make_gradient_bg(dst_sz):
    buf = bytearray(dst_sz * dst_sz * 4)
    denom = float(max(1, dst_sz - 1))
    for y in range(dst_sz):
        ny = y / denom
        row_off = y * dst_sz * 4
        for x in range(dst_sz):
            nx = x / denom
            t = 0.5 * (nx + ny)
            if t <= 0.5:
                u = t * 2.0
                r = GRAD_TL[0] * (1.0 - u) + GRAD_MID[0] * u
                g = GRAD_TL[1] * (1.0 - u) + GRAD_MID[1] * u
                b = GRAD_TL[2] * (1.0 - u) + GRAD_MID[2] * u
            else:
                u = (t - 0.5) * 2.0
                r = GRAD_MID[0] * (1.0 - u) + GRAD_BR[0] * u
                g = GRAD_MID[1] * (1.0 - u) + GRAD_BR[1] * u
                b = GRAD_MID[2] * (1.0 - u) + GRAD_BR[2] * u
            i = row_off + x * 4
            buf[i] = int(round(r))
            buf[i + 1] = int(round(g))
            buf[i + 2] = int(round(b))
            buf[i + 3] = 255
    return buf


def composite_logo(logo_w, logo_h, logo_rgba, dst_sz, content_scale=1.0, on_gradient=False):
    fg = downsample_rgba(logo_w, logo_h, logo_rgba, dst_sz, opaque_square=False, content_scale=content_scale)
    if not on_gradient:
        return fg
    bg = make_gradient_bg(dst_sz)
    for i in range(0, len(bg), 4):
        a = fg[i + 3] / 255.0
        if a > 0:
            bg[i] = max(0, min(255, int(round(fg[i] * a + bg[i] * (1.0 - a)))))
            bg[i + 1] = max(0, min(255, int(round(fg[i + 1] * a + bg[i + 1] * (1.0 - a)))))
            bg[i + 2] = max(0, min(255, int(round(fg[i + 2] * a + bg[i + 2] * (1.0 - a)))))
        bg[i + 3] = 255
    return bytes(bg)


if __name__ == "__main__":
    src_w, src_h, src_rgba = read_png_rgba(MASTER_ICON)
    if os.path.exists(MASTER_LOGO):
        logo_w, logo_h, logo_rgba = read_png_rgba(MASTER_LOGO)
    else:
        logo_w, logo_h, logo_rgba = src_w, src_h, src_rgba

    for folder, sz in SIZES.items():
        out = os.path.join(BASE_RES, folder, "ic_launcher.png")
        write_png(out, sz, sz, composite_logo(logo_w, logo_h, logo_rgba, sz, content_scale=0.84, on_gradient=True))
        print(f"Generated {out} ({sz}x{sz})")

    for folder, sz in ADAPTIVE_SIZES.items():
        out = os.path.join(BASE_RES, folder, "ic_launcher_foreground.png")
        write_png(out, sz, sz, composite_logo(logo_w, logo_h, logo_rgba, sz, content_scale=0.66, on_gradient=False))
        print(f"Generated {out} ({sz}x{sz})")

    pwa_targets = [
        ("icon-192.png", 192, False, 0.96),
        ("icon-512.png", 512, False, 0.96),
        ("icon-512-maskable.png", 512, True, 0.78),
        ("apple-touch-icon.png", 180, True, 0.84),
    ]
    for fname, sz, on_grad, sc in pwa_targets:
        out = os.path.join(PWA_ICONS_DIR, fname)
        write_png(out, sz, sz, composite_logo(logo_w, logo_h, logo_rgba, sz, content_scale=sc, on_gradient=on_grad))
        print(f"Generated {out} ({sz}x{sz})")

    if os.path.exists(MASTER_LOGO):
        out_logo = os.path.join(PWA_ICONS_DIR, "app-logo.png")
        write_png(out_logo, 256, 256, composite_logo(logo_w, logo_h, logo_rgba, 256, content_scale=1.0, on_gradient=False))
        print(f"Generated {out_logo} (256x256)")
