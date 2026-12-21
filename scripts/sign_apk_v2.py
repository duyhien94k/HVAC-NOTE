#!/usr/bin/env python3
"""
Pure-Python APK Signature Scheme v2 Signer (RSA-2048 + SHA-256, PKCS#1 v1.5)
- Không phụ thuộc OpenSSL binary hay Java JDK
- Tương thích hoàn toàn chuẩn Android APK Signature Scheme v2 (Android 7.0 - Android 16)
- Tự động căn chỉnh APK Signing Block theo bội số 4096 byte (giữ nguyên zipalign)
"""
import hashlib
import json
import os
import secrets
import struct
import sys


# ==================== RSA-2048 KEYGEN & SIGNING ====================
def _is_probable_prime(n, k=32):
    if n < 2:
        return False
    small_primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]
    for p in small_primes:
        if n == p:
            return True
        if n % p == 0:
            return False
    r, d = 0, n - 1
    while d % 2 == 0:
        r += 1
        d //= 2
    for _ in range(k):
        a = secrets.randbelow(n - 3) + 2
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _gen_prime(bits):
    while True:
        cand = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if _is_probable_prime(cand):
            return cand


def load_or_create_key(key_path, require_existing=False):
    if os.path.exists(key_path):
        with open(key_path, "r") as f:
            data = json.load(f)
        missing = [k for k in ("n", "e", "d") if not data.get(k)]
        if missing:
            raise SystemExit(
                f"ERROR: Signing key file {key_path} is missing field(s): {', '.join(missing)}. "
                "Refusing to sign with an incomplete key."
            )
        return int(data["n"], 16), int(data["e"], 16), int(data["d"], 16)

    if require_existing:
        raise SystemExit(
            f"ERROR: Signing key file not found: {key_path}. "
            "Refusing to generate a new key because the APK signature would change "
            "and users could not install it as an update. "
            "Provide the existing release key (CI secret HVAC_KEYSTORE_JSON)."
        )

    print("Generating persistent RSA-2048 signing keypair...")
    e = 65537
    while True:
        p = _gen_prime(1024)
        q = _gen_prime(1024)
        if p == q:
            continue
        phi = (p - 1) * (q - 1)
        if phi % e != 0:
            n = p * q
            if n.bit_length() == 2048:
                d = pow(e, -1, phi)
                break

    os.makedirs(os.path.dirname(key_path), exist_ok=True)
    with open(key_path, "w") as f:
        json.dump({"n": hex(n), "e": hex(e), "d": hex(d)}, f)
    return n, e, d


def rsa_sign_pkcs1v15_sha256(message: bytes, n: int, d: int) -> bytes:
    # DigestInfo prefix for SHA-256 (RFC 8017)
    prefix = bytes.fromhex("3031300d060960864801650304020105000420")
    t = prefix + hashlib.sha256(message).digest()
    k = (n.bit_length() + 7) // 8
    ps_len = k - len(t) - 3
    assert ps_len >= 8
    em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t
    m_int = int.from_bytes(em, "big")
    s_int = pow(m_int, d, n)
    return s_int.to_bytes(k, "big")


# ==================== ASN.1 DER & X.509 v3 CERT ====================
def der_len(length: int) -> bytes:
    if length < 0x80:
        return bytes([length])
    b = length.to_bytes((length.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(b)]) + b


def der_tlv(tag: int, val: bytes) -> bytes:
    return bytes([tag]) + der_len(len(val)) + val


def der_int(val: int) -> bytes:
    if val == 0:
        b = b"\x00"
    else:
        b = val.to_bytes((val.bit_length() + 7) // 8, "big")
        if b[0] & 0x80:
            b = b"\x00" + b
    return der_tlv(0x02, b)


def der_oid(oid_str: str) -> bytes:
    parts = [int(x) for x in oid_str.split(".")]
    out = bytearray([40 * parts[0] + parts[1]])
    for p in parts[2:]:
        if p == 0:
            out.append(0)
        else:
            enc = []
            while p:
                enc.append(p & 0x7F)
                p >>= 7
            enc.reverse()
            for i in range(len(enc) - 1):
                out.append(enc[i] | 0x80)
            out.append(enc[-1])
    return der_tlv(0x06, bytes(out))


def der_seq(items) -> bytes:
    return der_tlv(0x30, b"".join(items))


def der_set(items) -> bytes:
    return der_tlv(0x31, b"".join(items))


def der_bit_string(data: bytes) -> bytes:
    return der_tlv(0x03, b"\x00" + data)


def der_utf8(s: str) -> bytes:
    return der_tlv(0x0C, s.encode("utf-8"))


def der_printable(s: str) -> bytes:
    return der_tlv(0x13, s.encode("ascii"))


def der_utctime(s: str) -> bytes:
    return der_tlv(0x17, s.encode("ascii"))


def der_gentime(s: str) -> bytes:
    return der_tlv(0x18, s.encode("ascii"))


def build_spki_der(n: int, e: int) -> bytes:
    alg_rsa = der_seq([der_oid("1.2.840.113549.1.1.1"), b"\x05\x00"])
    rsa_pub = der_seq([der_int(n), der_int(e)])
    return der_seq([alg_rsa, der_bit_string(rsa_pub)])


def build_x509_cert_der(n: int, e: int, d: int):
    spki = build_spki_der(n, e)
    alg_sha256_rsa = der_seq([der_oid("1.2.840.113549.1.1.11"), b"\x05\x00"])

    def rdn(oid, val_der):
        return der_set([der_seq([der_oid(oid), val_der])])

    name = der_seq([
        rdn("2.5.4.6", der_printable("VN")),
        rdn("2.5.4.10", der_utf8("Dien Lanh Tech")),
        rdn("2.5.4.3", der_utf8("So Tay HVAC")),
    ])
    validity = der_seq([
        der_utctime("250101000000Z"),
        der_gentime("20550101000000Z"),
    ])
    tbs = der_seq([
        der_tlv(0xA0, der_int(2)),  # X.509 v3
        der_int(0x485641430001),
        alg_sha256_rsa,
        name,
        validity,
        name,
        spki,
    ])
    sig = rsa_sign_pkcs1v15_sha256(tbs, n, d)
    cert = der_seq([tbs, alg_sha256_rsa, der_bit_string(sig)])
    return cert, spki


# ==================== APK SIGNATURE SCHEME V2 ====================
def lp32(data: bytes) -> bytes:
    return struct.pack("<I", len(data)) + data


def find_eocd(apk_bytes: bytes) -> int:
    # Search backwards for EOCD signature 0x06054b50
    min_pos = max(0, len(apk_bytes) - 65557)
    for pos in range(len(apk_bytes) - 22, min_pos - 1, -1):
        if apk_bytes[pos:pos + 4] == b"PK\x05\x06":
            comment_len = struct.unpack_from("<H", apk_bytes, pos + 20)[0]
            if pos + 22 + comment_len == len(apk_bytes):
                return pos
    raise ValueError("Invalid ZIP/APK: EOCD not found")


def chunked_sha256(sections) -> bytes:
    chunk_size = 1024 * 1024
    digests = []
    for sec in sections:
        view = memoryview(sec)
        pos = 0
        total = len(view)
        while pos < total:
            chunk = view[pos:pos + chunk_size]
            h = hashlib.sha256()
            h.update(b"\xa5")
            h.update(struct.pack("<I", len(chunk)))
            h.update(chunk)
            digests.append(h.digest())
            pos += len(chunk)
    top = hashlib.sha256()
    top.update(b"\x5a")
    top.update(struct.pack("<I", len(digests)))
    for d in digests:
        top.update(d)
    return top.digest()


def sign_apk_v2(input_apk: str, output_apk: str, key_path: str, require_existing_key: bool = False):
    n, e, d = load_or_create_key(key_path, require_existing=require_existing_key)
    cert_der, spki_der = build_x509_cert_der(n, e, d)

    with open(input_apk, "rb") as f:
        apk_data = f.read()

    eocd_offset = find_eocd(apk_data)
    cd_size, cd_offset = struct.unpack_from("<II", apk_data, eocd_offset + 12)
    if cd_offset + cd_size != eocd_offset:
        raise ValueError("Unexpected APK structure: Central Directory does not immediately precede EOCD")

    sec1 = apk_data[:cd_offset]
    sec3 = apk_data[cd_offset:eocd_offset]
    sec4_for_digest = bytearray(apk_data[eocd_offset:])
    # Per APK Sig v2 spec: EOCD CD offset field is treated as offset of APK Signing Block (= cd_offset)
    struct.pack_into("<I", sec4_for_digest, 16, cd_offset)

    content_digest = chunked_sha256([sec1, sec3, bytes(sec4_for_digest)])

    SIG_ALG_RSA_PKCS1_V1_5_SHA256 = 0x0103
    digests_field = lp32(lp32(struct.pack("<I", SIG_ALG_RSA_PKCS1_V1_5_SHA256) + lp32(content_digest)))
    certs_field = lp32(lp32(cert_der))
    attrs_field = lp32(b"")

    signed_data = digests_field + certs_field + attrs_field
    signature_bytes = rsa_sign_pkcs1v15_sha256(signed_data, n, d)
    signatures_field = lp32(lp32(struct.pack("<I", SIG_ALG_RSA_PKCS1_V1_5_SHA256) + lp32(signature_bytes)))

    signer = lp32(signed_data) + signatures_field + lp32(spki_der)
    v2_value = lp32(lp32(signer))

    APK_SIG_SCHEME_V2_ID = 0x7109871A
    VERITY_PADDING_ID = 0x42726577

    v2_pair = struct.pack("<QI", 4 + len(v2_value), APK_SIG_SCHEME_V2_ID) + v2_value

    # Pad total APK Signing Block to a multiple of 4096 bytes so zipalign stays intact
    base_total = 8 + len(v2_pair) + 8 + 16
    rem = base_total % 4096
    pairs = v2_pair
    if rem != 0:
        pad_needed = 4096 - rem
        if pad_needed < 12:
            pad_needed += 4096
        pad_val = b"\x00" * (pad_needed - 12)
        pad_pair = struct.pack("<QI", 4 + len(pad_val), VERITY_PADDING_ID) + pad_val
        pairs += pad_pair

    size_of_block = len(pairs) + 8 + 16
    signing_block = (
        struct.pack("<Q", size_of_block)
        + pairs
        + struct.pack("<Q", size_of_block)
        + b"APK Sig Block 42"
    )
    assert len(signing_block) % 4096 == 0

    new_cd_offset = cd_offset + len(signing_block)
    sec4_final = bytearray(apk_data[eocd_offset:])
    struct.pack_into("<I", sec4_final, 16, new_cd_offset)

    os.makedirs(os.path.dirname(os.path.abspath(output_apk)), exist_ok=True)
    with open(output_apk, "wb") as f:
        f.write(sec1)
        f.write(signing_block)
        f.write(sec3)
        f.write(sec4_final)

    print(f"Signed APK (v2) written to: {output_apk} ({os.path.getsize(output_apk):,} bytes)")
    print(f"Cert SHA-256 fingerprint: {hashlib.sha256(cert_der).hexdigest()[:32]}...")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--require-existing-key"]
    require_existing_key = "--require-existing-key" in sys.argv[1:]
    if len(args) != 3:
        print("Usage: python3 sign_apk_v2.py <aligned_unsigned.apk> <signed.apk> <key.json> [--require-existing-key]")
        sys.exit(1)
    sign_apk_v2(args[0], args[1], args[2], require_existing_key=require_existing_key)
