/**
 * Sổ Tay HVAC - mã hoá bản sao lưu bằng mật khẩu (tuỳ chọn).
 *
 * Định dạng token: HVACENC1:<base64url(salt | iterations | iv | ciphertext)>
 *   salt       16 byte ngẫu nhiên (crypto.getRandomValues)
 *   iterations 4 byte big-endian, số vòng PBKDF2 (>= 150.000)
 *   iv         12 byte ngẫu nhiên cho AES-GCM
 *   ciphertext AES-GCM 256-bit, khoá dẫn xuất PBKDF2-HMAC-SHA256
 *
 * AES-GCM có xác thực: sai mật khẩu hoặc sửa 1 byte ciphertext đều giải
 * mã thất bại và ném lỗi — không bao giờ trả dữ liệu một phần. Backup cũ
 * (HVACZ1:/HVACB1:/JSON thuần) không đi qua file này, vẫn đọc như trước.
 *
 * Node test: require() được; globalThis.crypto (WebCrypto) có sẵn từ
 * Node 19+, TextEncoder/TextDecoder là global.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HvacBackupCrypto = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null),
function (root) {
  'use strict';

  const PREFIX = 'HVACENC1:';
  const ITERATIONS = 210000; // >= 150k vòng PBKDF2
  const MIN_ITERATIONS = 150000;
  const MAX_ITERATIONS = 2000000; // chặn token độc hại bắt máy chạy PBKDF2 vô hạn
  const SALT_BYTES = 16;
  const IV_BYTES = 12;

  function subtle() {
    const c = (root && root.crypto) ||
      (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
    if (!c || !c.subtle || typeof c.getRandomValues !== 'function') {
      const err = new Error('Thiết bị/trình duyệt này không hỗ trợ WebCrypto nên không mã hoá/giải mã được bản sao lưu.');
      err.code = 'HVAC_CRYPTO_UNAVAILABLE';
      throw err;
    }
    return c;
  }

  function bytesToBase64Url(bytes) {
    let bin = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToBytes(text) {
    if (!/^[A-Za-z0-9_-]+$/.test(text)) {
      const err = new Error('Bản sao lưu mã hoá không đúng định dạng.');
      err.code = 'HVAC_ENCRYPTED_FORMAT';
      throw err;
    }
    let b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    let bin;
    try {
      bin = atob(b64);
    } catch (_) {
      const err = new Error('Bản sao lưu mã hoá không đúng định dạng.');
      err.code = 'HVAC_ENCRYPTED_FORMAT';
      throw err;
    }
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function isEncryptedToken(text) {
    return typeof text === 'string' && text.trim().startsWith(PREFIX);
  }

  async function deriveKey(cryptoObj, password, salt, iterations) {
    const material = await cryptoObj.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return cryptoObj.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']);
  }

  async function encryptText(plaintext, password) {
    if (!password) {
      const err = new Error('Hãy nhập mật khẩu để mã hoá bản sao lưu.');
      err.code = 'HVAC_PASSWORD_REQUIRED';
      throw err;
    }
    const cryptoObj = subtle();
    const salt = cryptoObj.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = cryptoObj.getRandomValues(new Uint8Array(IV_BYTES));
    const key = await deriveKey(cryptoObj, String(password), salt, ITERATIONS);
    const cipher = new Uint8Array(await cryptoObj.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(String(plaintext))));

    const payload = new Uint8Array(SALT_BYTES + 4 + IV_BYTES + cipher.length);
    payload.set(salt, 0);
    payload[SALT_BYTES] = (ITERATIONS >>> 24) & 0xff;
    payload[SALT_BYTES + 1] = (ITERATIONS >>> 16) & 0xff;
    payload[SALT_BYTES + 2] = (ITERATIONS >>> 8) & 0xff;
    payload[SALT_BYTES + 3] = ITERATIONS & 0xff;
    payload.set(iv, SALT_BYTES + 4);
    payload.set(cipher, SALT_BYTES + 4 + IV_BYTES);
    return PREFIX + bytesToBase64Url(payload);
  }

  async function decryptText(token, password) {
    const text = String(token || '').trim();
    if (!isEncryptedToken(text)) {
      const err = new Error('Đây không phải bản sao lưu mã hoá HVACENC1.');
      err.code = 'HVAC_ENCRYPTED_FORMAT';
      throw err;
    }
    if (!password) {
      const err = new Error('Bản sao lưu này đã được mã hoá — hãy nhập mật khẩu để phục hồi.');
      err.code = 'HVAC_ENCRYPTED_NEEDS_PASSWORD';
      throw err;
    }
    const payload = base64UrlToBytes(text.slice(PREFIX.length));
    // Tối thiểu: salt + iterations + iv + thẻ xác thực GCM 16 byte.
    if (payload.length < SALT_BYTES + 4 + IV_BYTES + 16) {
      const err = new Error('Bản sao lưu mã hoá bị thiếu dữ liệu hoặc đã hỏng.');
      err.code = 'HVAC_ENCRYPTED_FORMAT';
      throw err;
    }
    const salt = payload.subarray(0, SALT_BYTES);
    const iterations =
      (payload[SALT_BYTES] << 24) | (payload[SALT_BYTES + 1] << 16) |
      (payload[SALT_BYTES + 2] << 8) | payload[SALT_BYTES + 3];
    if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
      const err = new Error('Bản sao lưu mã hoá không đúng định dạng.');
      err.code = 'HVAC_ENCRYPTED_FORMAT';
      throw err;
    }
    const iv = payload.subarray(SALT_BYTES + 4, SALT_BYTES + 4 + IV_BYTES);
    const cipher = payload.subarray(SALT_BYTES + 4 + IV_BYTES);

    const cryptoObj = subtle();
    const key = await deriveKey(cryptoObj, String(password), salt, iterations);
    let plain;
    try {
      plain = await cryptoObj.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    } catch (_) {
      // Sai mật khẩu và dữ liệu bị sửa đổi cho cùng một lỗi (GCM không
      // phân biệt được) — báo rõ và không khôi phục bất cứ phần nào.
      const err = new Error('Mật khẩu không đúng hoặc bản sao lưu đã bị sửa đổi/hỏng. Chưa khôi phục dữ liệu nào.');
      err.code = 'HVAC_DECRYPT_FAILED';
      throw err;
    }
    return new TextDecoder().decode(plain);
  }

  return {
    PREFIX,
    ITERATIONS,
    MIN_ITERATIONS,
    SALT_BYTES,
    IV_BYTES,
    isEncryptedToken,
    encryptText,
    decryptText,
    bytesToBase64Url,
    base64UrlToBytes
  };
});
