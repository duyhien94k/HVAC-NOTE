/**
 * Sổ Tay HVAC - Tính vật tư / Báo giá (100% offline)
 * Giá vật tư do người dùng tự điền (không hardcode giá thị trường).
 * Xuất PDF (vẽ canvas -> JPEG -> PDF, giữ dấu tiếng Việt) và Excel .xlsx
 * (OOXML tự tạo, không thư viện ngoài) ngay trên máy.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HVAC_QUOTE = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const STORE_KEY = 'hvac_quote_stores_v1';
  const PRICE_KEY = 'hvac_quote_prices_v1';
  const QUOTES_KEY = 'hvac_quotes_v1';
  const CUSTOMER_KEY = 'hvac_quote_customers_v1';
  const CATALOG_KEY = 'hvac_quote_catalog_v1';

  // Mẫu hạng mục vật tư: chỉ có tên/đơn vị/số lượng gợi ý, giá để trống.
  const PRESET_ITEMS = [
    { name: 'Ống đồng', unit: 'm', qty: 3 },
    { name: 'Bảo ôn ống đồng', unit: 'm', qty: 3 },
    { name: 'Dây điện', unit: 'm', qty: 5 },
    { name: 'Co / cút đồng', unit: 'cái', qty: 2 },
    { name: 'Giá đỡ dàn nóng', unit: 'bộ', qty: 1 },
    { name: 'Ống thoát nước', unit: 'm', qty: 3 },
    { name: 'Gas bổ sung', unit: 'kg', qty: 0 },
    { name: 'CB / aptomat', unit: 'cái', qty: 1 },
    { name: 'Công lắp đặt', unit: 'lần', qty: 1 }
  ];

  function parseMoney(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const digits = String(v == null ? '' : v).replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }
  function parseQty(v) {
    const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
    return isFinite(n) && n > 0 ? n : 0;
  }
  function formatVND(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN') + ' đ';
  }
  function formatNum(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN');
  }
  function normalizeName(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
  }

  // ---------- Khách hàng đã nhớ (gợi ý tự điền) ----------
  function normalizePhone(s) {
    let d = String(s || '').replace(/\D/g, '');
    if (d.startsWith('84') && d.length >= 11) d = '0' + d.slice(2);
    return d;
  }
  function sanitizeCustomer(c) {
    c = c || {};
    return {
      id: String(c.id || ''),
      name: String(c.name || '').trim(),
      phone: String(c.phone || '').trim(),
      address: String(c.address || '').trim(),
      note: String(c.note || '').trim(),
      updatedAt: Number(c.updatedAt) || 0
    };
  }
  function customerKey(c) {
    const s = sanitizeCustomer(c);
    const phone = normalizePhone(s.phone);
    if (phone.length >= 9) return 'p:' + phone;
    const name = normalizeName(s.name);
    if (!name && !phone) return null;
    return 'n:' + name + '|' + normalizeName(s.address);
  }
  // Thêm/cập nhật 1 khách vào danh sách (không sửa list gốc).
  // Trùng SĐT (hoặc trùng tên+địa chỉ khi không có SĐT) thì gộp, giữ id cũ,
  // trường trống không ghi đè dữ liệu đã có. forceId: sửa đúng bản ghi đó.
  function upsertCustomer(list, customer, now, forceId) {
    const incoming = sanitizeCustomer(customer);
    const key = customerKey(incoming);
    if (!key && !forceId) return (list || []).map(sanitizeCustomer);
    const out = (list || []).map(sanitizeCustomer);
    let idx = forceId ? out.findIndex(c => c.id === forceId) : -1;
    if (idx < 0 && key) idx = out.findIndex(c => customerKey(c) === key);
    const ts = Number(now) || Date.now();
    if (idx >= 0) {
      const old = out[idx];
      out[idx] = {
        id: old.id || incoming.id || ('cust_' + ts),
        name: incoming.name || old.name,
        phone: incoming.phone || old.phone,
        address: incoming.address || old.address,
        note: incoming.note || old.note,
        updatedAt: ts
      };
    } else {
      out.push({ ...incoming, id: incoming.id || ('cust_' + ts + '_' + out.length), updatedAt: ts });
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 500);
  }
  function mergeCustomers(a, b) {
    let out = (a || []).map(sanitizeCustomer).filter(c => customerKey(c));
    (b || []).forEach(c => { out = upsertCustomer(out, c, sanitizeCustomer(c).updatedAt || 1); });
    return out;
  }
  function deriveCustomersFromQuotes(quotes) {
    let out = [];
    (quotes || []).slice().reverse().forEach((q, i) => {
      if (q && q.customer) out = upsertCustomer(out, q.customer, i + 1);
    });
    return out;
  }
  // Tìm khách: không dấu, khớp từng phần tên/SĐT/địa chỉ/ghi chú.
  function searchCustomers(list, query, limit) {
    const all = (list || []).map(sanitizeCustomer)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const q = normalizeName(query);
    const qDigits = normalizePhone(query);
    if (!q && !qDigits) return all.slice(0, limit || all.length);
    const tokens = q.split(' ').filter(Boolean);
    const scored = [];
    all.forEach(c => {
      const name = normalizeName(c.name);
      const hay = name + ' ' + normalizeName(c.address) + ' ' + normalizeName(c.note);
      const phone = normalizePhone(c.phone);
      let score = 0;
      if (qDigits.length >= 2 && phone.includes(qDigits)) score += phone.startsWith(qDigits) ? 60 : 40;
      if (q && name.startsWith(q)) score += 50;
      else if (q && name.includes(q)) score += 30;
      if (tokens.length && tokens.every(t => hay.includes(t) || phone.includes(t))) score += 20;
      else if (!score) return;
      scored.push({ c, score });
    });
    return scored.sort((a, b) => b.score - a.score || b.c.updatedAt - a.c.updatedAt)
      .slice(0, limit || 8).map(x => x.c);
  }


  // ---------- Vật tư đã nhớ + gợi ý tự tìm ----------
  // Danh mục gợi ý sẵn: chỉ có TÊN/đơn vị, tuyệt đối không có giá.
  // Gõ "aqua" -> Máy lạnh Aqua / Tủ lạnh Aqua / Máy giặt Aqua...
  const CATALOG_BRANDS = ['Aqua', 'Daikin', 'Panasonic', 'LG', 'Samsung', 'Toshiba',
    'Sharp', 'Mitsubishi Electric', 'Mitsubishi Heavy', 'Hitachi', 'Casper', 'Gree',
    'Midea', 'TCL', 'Funiki', 'Nagakawa', 'Electrolux', 'Beko', 'Xiaomi'];
  const CATALOG_SEED_EXTRA = [
    ['Tụ điện máy lạnh', 'cái'], ['Tụ điện quạt', 'cái'], ['Tụ điện máy giặt', 'cái'],
    ['Cảm biến nhiệt độ', 'cái'], ['Cảm biến dàn lạnh', 'cái'], ['Cảm biến dàn nóng', 'cái'],
    ['Board mạch máy lạnh', 'cái'], ['Board mạch tủ lạnh', 'cái'], ['Board mạch máy giặt', 'cái'],
    ['Sửa board mạch', 'lần'], ['Remote máy lạnh', 'cái'], ['Remote đa năng', 'cái'],
    ['Quạt dàn nóng', 'cái'], ['Quạt dàn lạnh', 'cái'], ['Motor quạt dàn nóng', 'cái'],
    ['Motor quạt dàn lạnh', 'cái'], ['Block / máy nén', 'cái'], ['Van đảo chiều', 'cái'],
    ['Van tiết lưu', 'cái'], ['Cáp tiết lưu', 'cái'], ['Phin lọc gas', 'cái'],
    ['Ống đồng 6mm', 'm'], ['Ống đồng 10mm', 'm'], ['Ống đồng 12mm', 'm'],
    ['Ống đồng 16mm', 'm'], ['Ống đồng 19mm', 'm'], ['Bảo ôn ống đồng', 'm'],
    ['Băng quấn bảo ôn', 'cuộn'], ['Dây điện 1.5mm', 'm'], ['Dây điện 2.5mm', 'm'],
    ['Dây điện 4mm', 'm'], ['Giá đỡ dàn lạnh', 'bộ'], ['Chân đế dàn nóng', 'bộ'],
    ['Ống thoát nước mềm', 'm'], ['Bơm thoát nước ngưng', 'cái'], ['Máng thoát nước', 'm'],
    ['Gas R32', 'kg'], ['Gas R410A', 'kg'], ['Gas R22', 'kg'], ['Gas R600a', 'kg'],
    ['Gas R134a', 'kg'], ['Nạp gas R32', 'lần'], ['Nạp gas R410A', 'lần'],
    ['Nạp gas R22', 'lần'], ['Nạp gas tủ lạnh', 'lần'], ['Hút chân không', 'lần'],
    ['Vệ sinh máy lạnh', 'lần'], ['Vệ sinh máy giặt', 'lần'], ['Tháo lắp máy lạnh', 'lần'],
    ['Di dời máy lạnh', 'lần'], ['Thay tụ điện', 'lần'], ['Thay cảm biến', 'lần'],
    ['Thay quạt dàn nóng', 'lần'], ['Thay block / máy nén', 'lần'],
    ['Hàn ống đồng', 'lần'], ['Xử lý xì gas', 'lần'], ['Kiểm tra / sửa chữa', 'lần'],
    ['Công sửa chữa', 'lần'], ['Phí đi lại / khảo sát', 'lần'],
    ['Máy nước nóng', 'cái'], ['Máy lọc nước', 'cái'], ['Quạt điều hoà', 'cái'],
    ['Tủ đông', 'cái'], ['Tủ mát', 'cái'], ['Máy sấy quần áo', 'cái']
  ];
  function seedCatalog() {
    const out = [];
    CATALOG_BRANDS.forEach(b => {
      out.push({ name: 'Máy lạnh ' + b, unit: 'bộ', price: 0, useCount: 0, lastUsed: 0, seed: true });
      out.push({ name: 'Tủ lạnh ' + b, unit: 'cái', price: 0, useCount: 0, lastUsed: 0, seed: true });
      out.push({ name: 'Máy giặt ' + b, unit: 'cái', price: 0, useCount: 0, lastUsed: 0, seed: true });
    });
    PRESET_ITEMS.forEach(it => out.push(
      { name: it.name, unit: it.unit, price: 0, useCount: 0, lastUsed: 0, seed: true }));
    CATALOG_SEED_EXTRA.forEach(([name, unit]) => out.push(
      { name, unit, price: 0, useCount: 0, lastUsed: 0, seed: true }));
    const seen = new Set();
    return out.filter(it => {
      const k = normalizeName(it.name);
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
  }
  function sanitizeCatalogItem(it) {
    it = it || {};
    return {
      name: String(it.name || '').trim(),
      unit: String(it.unit || '').trim(),
      price: parseMoney(it.price),
      useCount: Math.max(0, parseInt(it.useCount, 10) || 0),
      lastUsed: Number(it.lastUsed) || 0,
      seed: !!it.seed
    };
  }
  // Thêm/cập nhật 1 vật tư đã nhớ (chống trùng theo tên không dấu).
  // bump=true khi thật sự dùng trong báo giá: tăng số lần dùng.
  function upsertCatalogItem(list, item, now, bump) {
    const incoming = sanitizeCatalogItem(item);
    const key = normalizeName(incoming.name);
    const out = (list || []).map(sanitizeCatalogItem).filter(x => normalizeName(x.name));
    if (!key) return out;
    const ts = Number(now) || Date.now();
    const idx = out.findIndex(x => normalizeName(x.name) === key);
    if (idx >= 0) {
      const old = out[idx];
      out[idx] = {
        // Giữ tên hiển thị đẹp hơn (có dấu) khi gộp trùng không dấu.
        name: /[^\x00-\x7F]/.test(old.name) && !/[^\x00-\x7F]/.test(incoming.name)
          ? old.name : (incoming.name || old.name),
        unit: incoming.unit || old.unit,
        price: incoming.price > 0 ? incoming.price : old.price,
        useCount: old.useCount + (bump ? 1 : 0),
        lastUsed: bump ? ts : Math.max(old.lastUsed, incoming.lastUsed),
        seed: false
      };
    } else {
      out.push({ ...incoming, seed: false,
        useCount: incoming.useCount + (bump ? 1 : 0),
        lastUsed: bump ? ts : incoming.lastUsed });
    }
    return out.sort((a, b) => b.useCount - a.useCount || b.lastUsed - a.lastUsed).slice(0, 1000);
  }
  function rememberCatalogItems(list, items, now) {
    let out = (list || []).map(sanitizeCatalogItem);
    (items || []).forEach(it => {
      if (it && String(it.name || '').trim()) out = upsertCatalogItem(out, it, now, true);
    });
    return out;
  }
  function mergeCatalog(a, b) {
    let out = (a || []).map(sanitizeCatalogItem).filter(x => normalizeName(x.name) && !x.seed);
    (b || []).forEach(it => {
      const s = sanitizeCatalogItem(it);
      if (!s.seed && normalizeName(s.name)) {
        const before = out.find(x => normalizeName(x.name) === normalizeName(s.name));
        out = upsertCatalogItem(out, s, s.lastUsed || 1, false);
        if (before) { // giữ số lần dùng lớn hơn khi gộp sao lưu
          const merged = out.find(x => normalizeName(x.name) === normalizeName(s.name));
          if (merged) merged.useCount = Math.max(before.useCount, s.useCount);
        }
      }
    });
    return out;
  }
  // Lần đầu: dựng danh mục đã nhớ từ báo giá cũ + giá đã nhớ + mẫu vật tư.
  function deriveCatalog(quotes, prices) {
    let out = [];
    PRESET_ITEMS.forEach(it => {
      const mem = (prices || {})[normalizeName(it.name)];
      out = upsertCatalogItem(out,
        { name: it.name, unit: it.unit, price: mem ? mem.price : 0 }, 1, false);
    });
    Object.keys(prices || {}).forEach(k => {
      const mem = prices[k] || {};
      out = upsertCatalogItem(out, { name: k, unit: mem.unit || '', price: mem.price }, 1, false);
    });
    (quotes || []).slice().reverse().forEach((q, i) => {
      out = rememberCatalogItems(out, (q && q.items) || [], i + 2);
    });
    return out;
  }
  // Tìm vật tư: không dấu, khớp mọi từ theo thứ tự bất kỳ ("aqua may lanh").
  // Vật tư đã nhớ (hay dùng) xếp trước, gợi ý sẵn xếp sau.
  function searchCatalog(remembered, query, limit) {
    const q = normalizeName(query);
    if (!q) return [];
    const tokens = q.split(' ').filter(Boolean);
    const rem = (remembered || []).map(sanitizeCatalogItem)
      .filter(x => normalizeName(x.name) && !x.seed);
    const remKeys = new Set(rem.map(x => normalizeName(x.name)));
    const pool = rem.concat(seedCatalog().filter(x => !remKeys.has(normalizeName(x.name))));
    const scored = [];
    pool.forEach((it, poolIdx) => {
      const name = normalizeName(it.name);
      if (!tokens.every(t => name.includes(t))) return;
      let score = 0;
      if (name === q) score += 100;
      else if (name.startsWith(q)) score += 60;
      else if (name.includes(q)) score += 40;
      tokens.forEach(t => { if (name.split(' ').some(w => w.startsWith(t))) score += 5; });
      scored.push({ it, score, poolIdx });
    });
    return scored.sort((a, b) =>
      (a.it.seed ? 1 : 0) - (b.it.seed ? 1 : 0) ||
      b.score - a.score ||
      b.it.useCount - a.it.useCount ||
      b.it.lastUsed - a.it.lastUsed ||
      a.poolIdx - b.poolIdx)
      .slice(0, limit || 10).map(x => x.it);
  }

  function calcTotals(items, discount) {
    const lines = (items || []).map(it => {
      const qty = parseQty(it.qty);
      const price = parseMoney(it.price);
      return { name: String(it.name || ''), unit: String(it.unit || ''), qty, price, total: Math.round(qty * price) };
    });
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const disc = Math.min(parseMoney(discount), subtotal);
    return { lines, subtotal, discount: disc, total: subtotal - disc };
  }

  function warrantyText(months, note) {
    const m = parseInt(months, 10) || 0;
    let text = m > 0 ? ('Bảo hành: ' + m + ' tháng') : 'Không bảo hành';
    const n = String(note || '').trim();
    if (n) text += ' — ' + n;
    return text;
  }

  function slugPart(s) {
    const t = normalizeName(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return t ? t.slice(0, 40) : '';
  }
  function quoteFilename(q, ext) {
    const parts = ['BaoGia', slugPart(q.store && q.store.name), slugPart(q.customer && q.customer.name),
      String(q.date || '').replace(/[^0-9-]/g, '')].filter(Boolean);
    return parts.join('-') + '.' + ext;
  }
  function formatDateVi(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? (m[3] + '/' + m[2] + '/' + m[1]) : String(iso || '');
  }

  // ---------- ZIP (store, không nén) + CRC32 cho .xlsx ----------
  const CRC_TABLE = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) {
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    files.forEach(f => {
      const nameBytes = enc.encode(f.name);
      const data = f.data;
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // UTF-8 filename
      local.setUint16(8, 0, true); // store
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, nameBytes.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), nameBytes);
      offset += 30 + nameBytes.length + data.length;
    });
    const centralSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    const all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
    let p = 0;
    all.forEach(c => { out.set(c, p); p += c.length; });
    return out;
  }

  // ---------- Excel .xlsx ----------
  function xmlEsc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function colName(i) { return String.fromCharCode(65 + i); } // A..F đủ dùng

  function buildXlsx(q) {
    const enc = new TextEncoder();
    const t = calcTotals(q.items, q.discount);
    const rows = [];
    const merges = [];
    // style: 0 thường, 1 đậm, 2 tiêu đề lớn, 3 tiền, 4 tiền đậm, 5 header bảng, 6 wrap
    function row(cells) { rows.push(cells); return rows.length; }
    function textRow(text, style, merge) {
      const r = row([{ v: text, s: style || 0 }]);
      if (merge) merges.push('A' + r + ':F' + r);
      return r;
    }
    textRow((q.store && q.store.name) || 'Cửa hàng', 2, true);
    if (q.store && q.store.phone) textRow('Điện thoại: ' + q.store.phone, 0, true);
    if (q.store && q.store.address) textRow('Địa chỉ: ' + q.store.address, 0, true);
    textRow('BÁO GIÁ VẬT TƯ / THI CÔNG', 2, true);
    textRow('Ngày báo giá: ' + formatDateVi(q.date), 0, true);
    textRow('Khách hàng: ' + ((q.customer && q.customer.name) || ''), 1, true);
    if (q.customer && q.customer.phone) textRow('SĐT khách: ' + q.customer.phone, 0, true);
    if (q.customer && q.customer.address) textRow('Địa chỉ khách: ' + q.customer.address, 0, true);
    row([]);
    row(['STT', 'Hạng mục vật tư', 'ĐVT', 'Số lượng', 'Đơn giá (đ)', 'Thành tiền (đ)']
      .map(v => ({ v, s: 5 })));
    t.lines.forEach((l, i) => {
      row([{ v: i + 1, n: 1 }, { v: l.name }, { v: l.unit },
        { v: l.qty, n: 1 }, { v: l.price, n: 1, s: 3 }, { v: l.total, n: 1, s: 3 }]);
    });
    row([null, null, null, null, { v: 'Tạm tính', s: 1 }, { v: t.subtotal, n: 1, s: 3 }]);
    if (t.discount > 0) {
      row([null, null, null, null, { v: 'Giảm giá', s: 1 }, { v: -t.discount, n: 1, s: 3 }]);
    }
    row([null, null, null, null, { v: 'TỔNG CỘNG', s: 1 }, { v: t.total, n: 1, s: 4 }]);
    textRow(warrantyText(q.warrantyMonths, q.warrantyNote), 1, true);
    if (q.note) textRow('Ghi chú: ' + q.note, 6, true);
    row([]);
    row([{ v: 'Khách hàng ký tên', s: 1 }, null, null, { v: 'Cửa hàng ký tên', s: 1 }]);

    const sheetRows = rows.map((cells, ri) => {
      const cs = cells.map((c, ci) => {
        if (!c) return '';
        const ref = colName(ci) + (ri + 1);
        const style = c.s ? ' s="' + c.s + '"' : '';
        if (c.n) return '<c r="' + ref + '"' + style + '><v>' + c.v + '</v></c>';
        return '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' +
          xmlEsc(c.v) + '</t></is></c>';
      }).join('');
      return '<row r="' + (ri + 1) + '">' + cs + '</row>';
    }).join('');
    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<cols><col min="1" max="1" width="6"/><col min="2" max="2" width="34"/>' +
      '<col min="3" max="3" width="10"/><col min="4" max="4" width="11"/>' +
      '<col min="5" max="5" width="16"/><col min="6" max="6" width="18"/></cols>' +
      '<sheetData>' + sheetRows + '</sheetData>' +
      (merges.length ? '<mergeCells count="' + merges.length + '">' +
        merges.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>' : '') +
      '</worksheet>';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>' +
      '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="15"/><color rgb="FF005BAC"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFDCEEFF"/></patternFill></fill></fills>' +
      '<borders count="1"><border/></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="7">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1"/></xf>' +
      '</cellXfs></styleSheet>';
    const files = [
      { name: '[Content_Types].xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>') },
      { name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Bao gia" sheetId="1" r:id="rId1"/></sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
      { name: 'xl/styles.xml', data: enc.encode(styles) },
      { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheet) }
    ];
    return zipStore(files);
  }

  // ---------- PDF từ ảnh JPEG (canvas giữ dấu tiếng Việt) ----------
  function buildPdfFromJpegs(pages) {
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [];
    let len = 0;
    function push(data) {
      const b = typeof data === 'string' ? enc.encode(data) : data;
      chunks.push(b); len += b.length;
    }
    // objects: 1 catalog, 2 pages, rồi mỗi trang: page, content, image
    const pageObj = i => 3 + i * 3;
    push('%PDF-1.4\n');
    offsets[1] = len;
    push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets[2] = len;
    push('2 0 obj\n<< /Type /Pages /Kids [' +
      pages.map((_, i) => pageObj(i) + ' 0 R').join(' ') +
      '] /Count ' + pages.length + ' >>\nendobj\n');
    pages.forEach((pg, i) => {
      const p = pageObj(i), c = p + 1, im = p + 2;
      offsets[p] = len;
      push(p + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ' +
        '/Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + c + ' 0 R >>\nendobj\n');
      const content = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
      offsets[c] = len;
      push(c + ' 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
      offsets[im] = len;
      push(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pg.w + ' /Height ' + pg.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.bytes.length + ' >>\nstream\n');
      push(pg.bytes);
      push('\nendstream\nendobj\n');
    });
    const xrefPos = len;
    const count = 3 + pages.length * 3;
    let xref = 'xref\n0 ' + count + '\n0000000000 65535 f \n';
    for (let i = 1; i < count; i++) {
      xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    push(xref + 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF');
    const out = new Uint8Array(len);
    let p = 0;
    chunks.forEach(c => { out.set(c, p); p += c.length; });
    return out;
  }

  // ---------- Vẽ báo giá lên canvas A4 (chỉ chạy trong trình duyệt/WebView) ----------
  function wrapText(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    words.forEach(w => {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function renderQuoteCanvases(q) {
    const W = 1240, H = 1754, M = 80;
    const t = calcTotals(q.items, q.discount);
    const perPage = 16;
    const pageCount = Math.max(1, Math.ceil(t.lines.length / perPage));
    const canvases = [];
    for (let pg = 0; pg < pageCount; pg++) {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#0f2a44'; ctx.textBaseline = 'top';
      let y = M;
      const font = (size, bold) => { ctx.font = (bold ? '700 ' : '') + size + 'px Arial, sans-serif'; };
      if (pg === 0) {
        font(44, true);
        wrapText(ctx, (q.store && q.store.name) || 'Cửa hàng', W - 2 * M).forEach(l => { ctx.fillText(l, M, y); y += 54; });
        font(28);
        if (q.store && q.store.phone) { ctx.fillText('Điện thoại: ' + q.store.phone, M, y); y += 38; }
        if (q.store && q.store.address) {
          wrapText(ctx, 'Địa chỉ: ' + q.store.address, W - 2 * M).forEach(l => { ctx.fillText(l, M, y); y += 38; });
        }
        y += 16;
        ctx.fillStyle = '#005bac'; ctx.fillRect(M, y, W - 2 * M, 4); y += 28;
        ctx.fillStyle = '#0f2a44';
        font(46, true);
        const title = 'BÁO GIÁ VẬT TƯ / THI CÔNG';
        ctx.fillText(title, (W - ctx.measureText(title).width) / 2, y); y += 66;
        font(28);
        ctx.fillText('Ngày báo giá: ' + formatDateVi(q.date), M, y); y += 44;
        font(30, true);
        ctx.fillText('Khách hàng: ' + ((q.customer && q.customer.name) || ''), M, y); y += 42;
        font(28);
        if (q.customer && q.customer.phone) { ctx.fillText('SĐT khách: ' + q.customer.phone, M, y); y += 38; }
        if (q.customer && q.customer.address) {
          wrapText(ctx, 'Địa chỉ khách: ' + q.customer.address, W - 2 * M).forEach(l => { ctx.fillText(l, M, y); y += 38; });
        }
        y += 14;
      }
      // Bảng vật tư
      const cols = [M, M + 60, M + 560, M + 650, M + 760, M + 920]; // STT, Tên, ĐVT, SL, Đơn giá, Thành tiền
      const right = W - M;
      ctx.fillStyle = '#dceeff'; ctx.fillRect(M, y, right - M, 48);
      ctx.fillStyle = '#0f2a44'; font(26, true);
      ctx.fillText('STT', cols[0] + 6, y + 9);
      ctx.fillText('Hạng mục vật tư', cols[1] + 6, y + 9);
      ctx.fillText('ĐVT', cols[2] + 6, y + 9);
      ctx.fillText('SL', cols[3] + 6, y + 9);
      ctx.fillText('Đơn giá', cols[4] + 6, y + 9);
      ctx.fillText('Thành tiền', cols[5] + 6, y + 9);
      y += 48;
      font(27);
      const slice = t.lines.slice(pg * perPage, (pg + 1) * perPage);
      slice.forEach((l, i) => {
        const nameLines = wrapText(ctx, l.name, cols[2] - cols[1] - 16);
        const rowH = Math.max(46, nameLines.length * 34 + 12);
        ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(M, y, right - M, rowH);
        ctx.fillText(String(pg * perPage + i + 1), cols[0] + 8, y + 8);
        nameLines.forEach((nl, li) => ctx.fillText(nl, cols[1] + 6, y + 8 + li * 34));
        ctx.fillText(l.unit, cols[2] + 6, y + 8);
        ctx.fillText(String(l.qty), cols[3] + 6, y + 8);
        const price = formatNum(l.price);
        ctx.fillText(price, cols[5] - ctx.measureText(price).width - 10, y + 8);
        const total = formatNum(l.total);
        ctx.fillText(total, right - ctx.measureText(total).width - 10, y + 8);
        y += rowH;
      });
      if (pg === pageCount - 1) {
        y += 22;
        const moneyLine = (label, val, bold) => {
          font(bold ? 34 : 29, bold);
          ctx.fillText(label, cols[4] - 40, y);
          const v = formatVND(val);
          ctx.fillText(v, right - ctx.measureText(v).width, y);
          y += bold ? 52 : 42;
        };
        moneyLine('Tạm tính:', t.subtotal, false);
        if (t.discount > 0) moneyLine('Giảm giá:', -t.discount, false);
        moneyLine('TỔNG CỘNG:', t.total, true);
        y += 10;
        font(30, true);
        wrapText(ctx, warrantyText(q.warrantyMonths, q.warrantyNote), W - 2 * M)
          .forEach(l => { ctx.fillText(l, M, y); y += 42; });
        if (q.note) {
          font(28);
          wrapText(ctx, 'Ghi chú: ' + q.note, W - 2 * M).forEach(l => { ctx.fillText(l, M, y); y += 38; });
        }
        y += 70;
        font(28, true);
        ctx.fillText('Khách hàng ký tên', M + 60, y);
        ctx.fillText('Cửa hàng ký tên', right - 340, y);
      }
      font(22);
      ctx.fillStyle = '#64748b';
      ctx.fillText('Trang ' + (pg + 1) + '/' + pageCount, right - 130, H - 60);
      canvases.push(cv);
    }
    return canvases;
  }

  function canvasToJpegBytes(cv) {
    return new Promise((resolve, reject) => {
      cv.toBlob(blob => {
        if (!blob) { reject(new Error('canvas')); return; }
        blob.arrayBuffer().then(buf => resolve(new Uint8Array(buf)), reject);
      }, 'image/jpeg', 0.92);
    });
  }

  async function buildPdf(q) {
    const canvases = renderQuoteCanvases(q);
    const pages = [];
    for (const cv of canvases) {
      pages.push({ bytes: await canvasToJpegBytes(cv), w: cv.width, h: cv.height });
    }
    return buildPdfFromJpegs(pages);
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin);
  }

  // ---------- Giao diện ----------
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function todayIso() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  let toastFn = function () {};
  let vibrateFn = function () {};
  let current = null; // báo giá đang soạn
  let editingQuoteId = null;
  let editingCustomerId = null;
  let custSearch = '';
  let catalogSearch = '';

  function storeData() {
    const d = loadJSON(STORE_KEY, { profiles: [], defaultId: null });
    if (!Array.isArray(d.profiles)) d.profiles = [];
    return d;
  }
  function priceMemory() { return loadJSON(PRICE_KEY, {}); }
  function savedQuotes() {
    const q = loadJSON(QUOTES_KEY, []);
    return Array.isArray(q) ? q : [];
  }
  function savedCustomers() {
    let list = loadJSON(CUSTOMER_KEY, null);
    if (!Array.isArray(list)) {
      // Lần đầu: lấy khách từ các báo giá đã lưu trước đây.
      list = deriveCustomersFromQuotes(savedQuotes());
      saveJSON(CUSTOMER_KEY, list);
    }
    return list.map(sanitizeCustomer);
  }
  function savedCatalog() {
    let list = loadJSON(CATALOG_KEY, null);
    if (!Array.isArray(list)) {
      list = deriveCatalog(savedQuotes(), priceMemory());
      saveJSON(CATALOG_KEY, list);
    }
    return list.map(sanitizeCatalogItem).filter(x => normalizeName(x.name) && !x.seed);
  }
  function rememberItems(items) {
    saveJSON(CATALOG_KEY, rememberCatalogItems(savedCatalog(), items, Date.now()));
  }
  function rememberCustomer(customer) {
    if (!customerKey(customer)) return null;
    const list = upsertCustomer(savedCustomers(), customer, Date.now(), editingCustomerId);
    saveJSON(CUSTOMER_KEY, list);
    const saved = list.find(c => customerKey(c) === customerKey(customer)) ||
      list.find(c => c.id === editingCustomerId);
    if (saved) editingCustomerId = saved.id;
    return saved || null;
  }

  function blankQuote() {
    const sd = storeData();
    const def = sd.profiles.find(p => p.id === sd.defaultId) || sd.profiles[0] || null;
    const prices = priceMemory();
    return {
      id: null,
      store: def ? { name: def.name, phone: def.phone, address: def.address }
                 : { name: '', phone: '', address: '' },
      storeProfileId: def ? def.id : '',
      customer: { name: '', phone: '', address: '', note: '' },
      date: todayIso(),
      items: PRESET_ITEMS.map(it => {
        const mem = prices[normalizeName(it.name)];
        return { name: it.name, unit: it.unit, qty: it.qty, price: mem ? mem.price : '' };
      }),
      discount: '',
      warrantyMonths: 12,
      warrantyNote: '',
      note: ''
    };
  }

  function rememberPrices(items) {
    const prices = priceMemory();
    (items || []).forEach(it => {
      const price = parseMoney(it.price);
      const key = normalizeName(it.name);
      if (key && price > 0) prices[key] = { price, unit: it.unit || '' };
    });
    saveJSON(PRICE_KEY, prices);
  }

  function field(label, id, value, attrs) {
    return '<div class="form-group"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) + '" ' + (attrs || '') + ' /></div>';
  }

  function itemRowHtml(it) {
    return '<div class="quote-item">' +
      '<div class="quote-item-main">' +
        '<div class="quote-ac-wrap qi-name-wrap">' +
          '<input class="form-control qi-name" value="' + esc(it.name) + '" autocomplete="off" ' +
            'placeholder="Tên vật tư — gõ để tìm, VD: aqua" />' +
          '<div class="quote-ac-list qi-ac" style="display:none"></div>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary qi-clear" title="Xoá trắng dòng để tự điền" ' +
          'aria-label="Xoá trắng dòng để tự điền">✕</button>' +
        '<button type="button" class="btn btn-secondary qi-remove" title="Xoá hẳn dòng này">Xoá dòng</button>' +
      '</div>' +
      '<div class="quote-item-sub">' +
        '<label>ĐVT<input class="form-control qi-unit" value="' + esc(it.unit) + '" /></label>' +
        '<label>Số lượng<input class="form-control qi-qty" type="number" min="0" step="0.1" value="' + esc(it.qty) + '" /></label>' +
        '<label>Đơn giá (đ)<input class="form-control qi-price" inputmode="numeric" value="' +
          (it.price === '' || it.price == null ? '' : esc(formatNum(parseMoney(it.price)))) +
          '" placeholder="Tự điền giá" /></label>' +
        '<div class="qi-total-wrap"><span>Thành tiền</span><strong class="qi-total">0 đ</strong></div>' +
      '</div>' +
    '</div>';
  }

  // Render lại form nhưng giữ nguyên vị trí cuộn, tránh trang "nhảy" sau thao tác nhỏ.
  function renderQuoteToolPreservingScroll() {
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    renderQuoteTool();
    window.scrollTo(0, y);
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(() => window.scrollTo(0, y));
    }
  }

  function renderQuoteTool() {
    const host = document.getElementById('tool-quote');
    if (!host || !current) return;
    const sd = storeData();
    const q = current;
    const profileOpts = ['<option value="">— Tự điền / hồ sơ mới —</option>'].concat(
      sd.profiles.map(p => '<option value="' + esc(p.id) + '"' +
        (p.id === q.storeProfileId ? ' selected' : '') + '>' + esc(p.name) +
        (p.id === sd.defaultId ? ' (mặc định)' : '') + '</option>')).join('');
    const wm = parseInt(q.warrantyMonths, 10) || 0;
    const warrantyOpts = [[0, 'Không bảo hành'], [3, 'Bảo hành 3 tháng'], [6, 'Bảo hành 6 tháng'],
      [12, 'Bảo hành 12 tháng'], [24, 'Bảo hành 24 tháng'], [-1, 'Tự nhập số tháng...']]
      .map(([v, l]) => '<option value="' + v + '"' +
        ((v === wm || (v === -1 && ![0, 3, 6, 12, 24].includes(wm))) ? ' selected' : '') + '>' + l + '</option>').join('');
    const itemRows = q.items.map(it => itemRowHtml(it)).join('');
    const list = savedQuotes().map(sq => {
      const t = calcTotals(sq.items, sq.discount);
      return '<div class="quote-saved-row">' +
        '<div class="quote-saved-info"><strong>' + esc((sq.customer && sq.customer.name) || 'Khách chưa tên') + '</strong>' +
        '<span>' + esc(formatDateVi(sq.date)) + ' • ' + esc(formatVND(t.total)) + ' • ' +
        esc(warrantyText(sq.warrantyMonths, '')) + '</span></div>' +
        '<button type="button" class="btn btn-secondary qs-open" data-id="' + esc(sq.id) + '">Mở</button>' +
        '<button type="button" class="btn btn-secondary qs-del" data-id="' + esc(sq.id) + '">Xoá</button></div>';
    }).join('');

    const custList = searchCustomers(savedCustomers(), custSearch, 50).map(c =>
      '<div class="quote-saved-row">' +
        '<div class="quote-saved-info"><strong>' + esc(c.name || 'Khách chưa tên') + '</strong>' +
        '<span>' + esc([c.phone, c.address, c.note].filter(Boolean).join(' • ')) + '</span></div>' +
        '<button type="button" class="btn btn-secondary qc-fill" data-id="' + esc(c.id) + '">Điền</button>' +
        '<button type="button" class="btn btn-secondary qc-edit" data-id="' + esc(c.id) + '">Sửa</button>' +
        '<button type="button" class="btn btn-secondary qc-del" data-id="' + esc(c.id) + '">Xoá</button></div>'
    ).join('');
    const catalogShown = catalogSearch.trim()
      ? searchCatalog(savedCatalog(), catalogSearch, 50).filter(it => !it.seed)
      : savedCatalog().slice(0, 50);
    const catalogList = catalogShown.map(it =>
      '<div class="quote-saved-row">' +
        '<div class="quote-saved-info"><strong>' + esc(it.name) + '</strong>' +
        '<span>' + esc([it.unit, it.price > 0 ? formatVND(it.price) : 'chưa có giá',
          it.useCount > 0 ? 'đã dùng ' + it.useCount + ' lần' : ''].filter(Boolean).join(' • ')) + '</span></div>' +
        '<input class="form-control qcat-price" data-name="' + esc(it.name) + '" inputmode="numeric" ' +
          'value="' + (it.price > 0 ? esc(formatNum(it.price)) : '') + '" placeholder="Giá" ' +
          'title="Sửa giá đã nhớ" />' +
        '<button type="button" class="btn btn-secondary qcat-del" data-name="' + esc(it.name) + '">Xoá</button></div>'
    ).join('');
    const custField = (label, id, value, attrs) =>
      '<div class="form-group quote-ac-wrap"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) + '" autocomplete="off" ' + (attrs || '') + ' />' +
      '<div class="quote-ac-list" id="' + id + 'Ac" style="display:none"></div></div>';

    host.innerHTML =
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Cửa hàng</span></h3>' +
        '<div class="form-group"><label class="form-label">Hồ sơ cửa hàng đã lưu</label>' +
        '<select id="qStoreProfile" class="form-control">' + profileOpts + '</select></div>' +
        field('Tên cửa hàng', 'qStoreName', q.store.name, 'placeholder="Tự điền tên cửa hàng"') +
        '<div class="form-row-2">' + field('SĐT cửa hàng', 'qStorePhone', q.store.phone, 'inputmode="tel"') +
        field('Địa chỉ cửa hàng', 'qStoreAddress', q.store.address) + '</div>' +
        '<div class="quote-btn-row">' +
          '<button type="button" class="btn btn-secondary" id="qSaveProfile">Lưu hồ sơ cửa hàng</button>' +
          '<button type="button" class="btn btn-secondary" id="qDefaultProfile">Đặt làm mặc định</button>' +
          '<button type="button" class="btn btn-secondary" id="qDeleteProfile">Xoá hồ sơ</button>' +
        '</div></div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Khách hàng</span></h3>' +
        '<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Gõ vài ký tự tên hoặc SĐT, app gợi ý khách đã nhớ để tự điền phần còn lại.</div>' +
        custField('Tên khách', 'qCustName', q.customer.name, 'placeholder="Gõ tên để tìm khách cũ"') +
        '<div class="form-row-2">' + custField('SĐT khách', 'qCustPhone', q.customer.phone, 'inputmode="tel" placeholder="Gõ SĐT để tìm"') +
        field('Ngày báo giá', 'qDate', q.date, 'type="date"') + '</div>' +
        field('Địa chỉ khách', 'qCustAddress', q.customer.address) +
        field('Ghi chú khách (chỉ lưu trong app)', 'qCustNote', q.customer.note || '',
          'placeholder="VD: nhà 2 tầng, máy Daikin phòng khách"') +
        '<div class="quote-btn-row"><button type="button" class="btn btn-secondary" id="qSaveCustomer">Lưu / cập nhật khách này</button></div>' +
        '</div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Vật tư (giá tự điền)</span></h3>' +
        '<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Gõ vài ký tự (VD: aqua, tu dien, nap gas) để chọn vật tư/máy từ danh mục gợi ý; vật tư bạn đã dùng sẽ được nhớ kèm giá gần nhất.</div>' +
        '<div id="qItems">' + itemRows + '</div>' +
        '<div class="quote-btn-row">' +
          '<button type="button" class="btn btn-secondary" id="qAddItem">+ Thêm dòng</button>' +
          '<button type="button" class="btn btn-secondary" id="qPreset">Nạp lại mẫu vật tư</button>' +
        '</div>' +
        '<div class="form-row-2">' +
          field('Giảm giá (đ)', 'qDiscount', q.discount === '' ? '' : formatNum(parseMoney(q.discount)), 'inputmode="numeric" placeholder="0"') +
          '<div class="form-group"><label class="form-label">Tổng cộng</label>' +
          '<div class="quote-grand" id="qGrand">0 đ</div></div>' +
        '</div>' +
        '<div class="quote-subtotal" id="qSubtotal"></div></div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Bảo hành &amp; ghi chú</span></h3>' +
        '<div class="form-row-2">' +
          '<div class="form-group"><label class="form-label">Bảo hành</label>' +
          '<select id="qWarranty" class="form-control">' + warrantyOpts + '</select></div>' +
          '<div class="form-group" id="qWarrantyCustomWrap" style="display:' +
            ([0, 3, 6, 12, 24].includes(wm) ? 'none' : 'block') + '">' +
          '<label class="form-label">Số tháng bảo hành</label>' +
          '<input id="qWarrantyCustom" class="form-control" type="number" min="0" value="' + wm + '" /></div>' +
        '</div>' +
        field('Ghi chú bảo hành (hiện trên PDF/Excel)', 'qWarrantyNote', q.warrantyNote,
          'placeholder="VD: bảo hành phần thi công, không gồm vật tư hao mòn"') +
        '<div class="form-group"><label class="form-label">Ghi chú báo giá</label>' +
        '<textarea id="qNote" class="form-control" rows="2">' + esc(q.note) + '</textarea></div></div>' +
      '<div class="tool-card"><div class="quote-btn-row quote-actions">' +
        '<button type="button" class="btn btn-primary" id="qExportPdf">Xuất PDF</button>' +
        '<button type="button" class="btn btn-primary" id="qExportXlsx">Xuất Excel</button>' +
        '<button type="button" class="btn btn-secondary" id="qSaveQuote">Lưu báo giá</button>' +
        '<button type="button" class="btn btn-secondary" id="qNewQuote">Báo giá mới</button>' +
      '</div></div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Vật tư đã nhớ</span></h3>' +
        '<div class="form-group"><input id="qCatalogSearch" class="form-control" value="' + esc(catalogSearch) +
        '" placeholder="Tìm vật tư đã nhớ (không cần dấu)" autocomplete="off" /></div>' +
        (catalogList || '<div class="quote-empty">Chưa có vật tư nào được nhớ. Lưu hoặc xuất một báo giá, vật tư sẽ tự được ghi nhớ kèm giá.</div>') + '</div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Khách hàng đã nhớ</span></h3>' +
        '<div class="form-group"><input id="qCustSearch" class="form-control" value="' + esc(custSearch) +
        '" placeholder="Tìm khách theo tên, SĐT, địa chỉ (không cần dấu)" autocomplete="off" /></div>' +
        (custList || '<div class="quote-empty">Chưa có khách nào được nhớ. Lưu hoặc xuất một báo giá, khách sẽ tự được ghi nhớ.</div>') + '</div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Báo giá đã lưu</span></h3>' +
        (list || '<div class="quote-empty">Chưa có báo giá nào được lưu.</div>') + '</div>';
    bindQuoteEvents();
    updateQuoteTotals();
  }

  function collectQuote() {
    const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    const items = Array.from(document.querySelectorAll('#qItems .quote-item')).map(row => ({
      name: row.querySelector('.qi-name').value.trim(),
      unit: row.querySelector('.qi-unit').value.trim(),
      qty: parseQty(row.querySelector('.qi-qty').value),
      price: parseMoney(row.querySelector('.qi-price').value)
    })).filter(it => it.name || it.price > 0);
    const wSel = parseInt(val('qWarranty'), 10);
    const months = wSel === -1 ? (parseInt(val('qWarrantyCustom'), 10) || 0) : (wSel || 0);
    current = {
      id: editingQuoteId,
      store: { name: val('qStoreName'), phone: val('qStorePhone'), address: val('qStoreAddress') },
      storeProfileId: val('qStoreProfile'),
      customer: { name: val('qCustName'), phone: val('qCustPhone'), address: val('qCustAddress'), note: val('qCustNote') },
      date: val('qDate') || todayIso(),
      items,
      discount: parseMoney(val('qDiscount')),
      warrantyMonths: months,
      warrantyNote: val('qWarrantyNote'),
      note: val('qNote')
    };
    return current;
  }

  function updateQuoteTotals() {
    const rows = document.querySelectorAll('#qItems .quote-item');
    let subtotal = 0;
    rows.forEach(row => {
      const qty = parseQty(row.querySelector('.qi-qty').value);
      const price = parseMoney(row.querySelector('.qi-price').value);
      const total = Math.round(qty * price);
      subtotal += total;
      row.querySelector('.qi-total').textContent = formatVND(total);
    });
    const discEl = document.getElementById('qDiscount');
    const disc = Math.min(parseMoney(discEl ? discEl.value : 0), subtotal);
    const grand = document.getElementById('qGrand');
    if (grand) grand.textContent = formatVND(subtotal - disc);
    const sub = document.getElementById('qSubtotal');
    if (sub) sub.textContent = 'Tạm tính: ' + formatVND(subtotal) +
      (disc > 0 ? ' • Giảm giá: ' + formatVND(disc) : '');
  }

  function saveFile(bytes, filename, mime) {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveBase64File === 'function') {
      const ok = window.AndroidBridge.saveBase64File(filename, bytesToBase64(bytes), mime, true);
      if (ok) {
        toastFn('Đã lưu vào Download/SoTayHVAC/' + filename);
        vibrateFn();
        return;
      }
    }
    const blob = new Blob([bytes], { type: mime });
    if (navigator.canShare && typeof File === 'function') {
      const file = new File([blob], filename, { type: mime });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: filename }).catch(() => {});
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toastFn('Đang tải ' + filename);
  }

  function fillCustomerForm(c) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    set('qCustName', c.name); set('qCustPhone', c.phone);
    set('qCustAddress', c.address); set('qCustNote', c.note);
    editingCustomerId = c.id || null;
    hideCustomerSuggestions();
  }
  function hideCustomerSuggestions() {
    document.querySelectorAll('.quote-ac-list').forEach(el => { el.style.display = 'none'; });
  }
  function showCustomerSuggestions(input) {
    const box = document.getElementById(input.id + 'Ac');
    if (!box) return;
    const query = input.value.trim();
    if (query.length < 1) { box.style.display = 'none'; return; }
    const matches = searchCustomers(savedCustomers(), query, 8);
    if (!matches.length) { box.style.display = 'none'; return; }
    box.innerHTML = matches.map(c =>
      '<button type="button" class="quote-ac-item" data-id="' + esc(c.id) + '">' +
      '<strong>' + esc(c.name || 'Khách chưa tên') + '</strong>' +
      '<span>' + esc([c.phone, c.address].filter(Boolean).join(' • ')) + '</span></button>'
    ).join('');
    box.style.display = 'block';
    box.querySelectorAll('.quote-ac-item').forEach(btn => {
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        const c = savedCustomers().find(x => x.id === btn.dataset.id);
        if (c) {
          fillCustomerForm(c);
          toastFn('Đã điền thông tin khách ' + (c.name || c.phone));
          vibrateFn();
        }
      });
    });
  }

  function hideItemSuggestions() {
    document.querySelectorAll('.qi-ac').forEach(el => { el.style.display = 'none'; });
  }
  function showItemSuggestions(row) {
    const input = row.querySelector('.qi-name');
    const box = row.querySelector('.qi-ac');
    if (!input || !box) return;
    const query = input.value.trim();
    if (query.length < 1) { box.style.display = 'none'; return; }
    const matches = searchCatalog(savedCatalog(), query, 10);
    if (!matches.length) { box.style.display = 'none'; return; }
    box.innerHTML = matches.map((it, i) =>
      '<button type="button" class="quote-ac-item" data-i="' + i + '">' +
      '<strong>' + esc(it.name) + '</strong>' +
      '<span>' + esc([it.unit, it.price > 0 ? formatVND(it.price) : '',
        it.seed ? 'gợi ý' : 'đã nhớ'].filter(Boolean).join(' • ')) + '</span></button>'
    ).join('');
    box.style.display = 'block';
    box.querySelectorAll('.quote-ac-item').forEach(btn => {
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        const it = matches[parseInt(btn.dataset.i, 10)];
        if (!it) return;
        input.value = it.name;
        const unitInp = row.querySelector('.qi-unit');
        if (unitInp && it.unit) unitInp.value = it.unit;
        const priceInp = row.querySelector('.qi-price');
        // Chỉ điền giá đã nhớ khi ô giá đang trống, không ghi đè giá đang gõ.
        if (priceInp && it.price > 0 && parseMoney(priceInp.value) === 0) {
          priceInp.value = formatNum(it.price);
        }
        hideItemSuggestions();
        updateQuoteTotals();
        vibrateFn();
      });
    });
  }

  function bindItemRow(row) {
    row.querySelectorAll('input').forEach(inp => inp.addEventListener('input', updateQuoteTotals));
    const priceInp = row.querySelector('.qi-price');
    priceInp.addEventListener('blur', () => {
      const p = parseMoney(priceInp.value);
      priceInp.value = p ? formatNum(p) : '';
      rememberPrices([{ name: row.querySelector('.qi-name').value, unit: row.querySelector('.qi-unit').value, price: p }]);
      if (row.querySelector('.qi-name').value.trim()) {
        saveJSON(CATALOG_KEY, upsertCatalogItem(savedCatalog(),
          { name: row.querySelector('.qi-name').value, unit: row.querySelector('.qi-unit').value, price: p },
          Date.now(), false));
      }
    });
    const nameInp = row.querySelector('.qi-name');
    nameInp.addEventListener('input', () => showItemSuggestions(row));
    nameInp.addEventListener('focus', () => {
      // Vừa bấm ✕ xoá trắng (hoặc vừa thêm dòng): không tự xổ gợi ý, chờ người dùng gõ.
      if (nameInp.dataset.suppressAc) {
        delete nameInp.dataset.suppressAc;
        hideItemSuggestions();
        return;
      }
      showItemSuggestions(row);
    });
    nameInp.addEventListener('blur', () => setTimeout(hideItemSuggestions, 200));
    // ✕ = xoá trắng dòng ngay tại chỗ để tự điền: không render lại form nên
    // không nhảy trang; con trỏ vào ô tên để gõ luôn.
    row.querySelector('.qi-clear').addEventListener('click', () => {
      nameInp.value = '';
      row.querySelector('.qi-unit').value = '';
      row.querySelector('.qi-qty').value = '';
      priceInp.value = '';
      hideItemSuggestions();
      updateQuoteTotals();
      nameInp.dataset.suppressAc = '1';
      nameInp.focus({ preventScroll: true });
    });
    // Xoá hẳn dòng: chỉ gỡ đúng dòng này khỏi DOM, giữ nguyên vị trí cuộn,
    // không chuyển focus sang ô khác, không xổ gợi ý.
    row.querySelector('.qi-remove').addEventListener('click', () => {
      hideItemSuggestions();
      row.remove();
      updateQuoteTotals();
    });
  }

  function bindQuoteEvents() {
    const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
    document.querySelectorAll('#qItems .quote-item').forEach(bindItemRow);
    on('qDiscount', 'input', updateQuoteTotals);
    ['qCustName', 'qCustPhone'].forEach(id => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', () => showCustomerSuggestions(input));
      input.addEventListener('focus', () => showCustomerSuggestions(input));
      input.addEventListener('blur', () => setTimeout(hideCustomerSuggestions, 200));
    });
    on('qSaveCustomer', 'click', () => {
      const q = collectQuote();
      const saved = rememberCustomer(q.customer);
      if (!saved) { toastFn('Hãy điền tên hoặc SĐT khách trước'); return; }
      renderQuoteToolPreservingScroll();
      toastFn('Đã nhớ khách ' + (saved.name || saved.phone));
      vibrateFn();
    });
    on('qCustSearch', 'input', e => {
      custSearch = e.target.value;
      collectQuote();
      renderQuoteToolPreservingScroll();
      const search = document.getElementById('qCustSearch');
      if (search) {
        search.focus({ preventScroll: true });
        search.setSelectionRange(search.value.length, search.value.length);
      }
    });
    document.querySelectorAll('.qc-fill, .qc-edit').forEach(btn =>
      btn.addEventListener('click', () => {
        const c = savedCustomers().find(x => x.id === btn.dataset.id);
        if (!c) return;
        fillCustomerForm(c);
        document.getElementById('qCustName').scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (btn.classList.contains('qc-edit')) {
          toastFn('Đang sửa khách ' + (c.name || c.phone) + ' — sửa xong bấm Lưu / cập nhật khách này');
        }
      }));
    document.querySelectorAll('.qc-del').forEach(btn =>
      btn.addEventListener('click', () => {
        saveJSON(CUSTOMER_KEY, savedCustomers().filter(x => x.id !== btn.dataset.id));
        if (editingCustomerId === btn.dataset.id) editingCustomerId = null;
        collectQuote();
        renderQuoteToolPreservingScroll();
        toastFn('Đã xoá khách khỏi danh sách đã nhớ');
      }));
    on('qCatalogSearch', 'input', e => {
      catalogSearch = e.target.value;
      collectQuote();
      renderQuoteToolPreservingScroll();
      const search = document.getElementById('qCatalogSearch');
      if (search) {
        search.focus({ preventScroll: true });
        search.setSelectionRange(search.value.length, search.value.length);
      }
    });
    document.querySelectorAll('.qcat-del').forEach(btn =>
      btn.addEventListener('click', () => {
        saveJSON(CATALOG_KEY, savedCatalog()
          .filter(x => normalizeName(x.name) !== normalizeName(btn.dataset.name)));
        collectQuote();
        renderQuoteToolPreservingScroll();
        toastFn('Đã xoá vật tư khỏi danh mục đã nhớ');
      }));
    document.querySelectorAll('.qcat-price').forEach(inp =>
      inp.addEventListener('change', () => {
        const price = parseMoney(inp.value);
        saveJSON(CATALOG_KEY, upsertCatalogItem(savedCatalog(),
          { name: inp.dataset.name, price }, Date.now(), false));
        rememberPrices([{ name: inp.dataset.name, price }]);
        collectQuote();
        renderQuoteToolPreservingScroll();
        toastFn('Đã cập nhật giá đã nhớ cho ' + inp.dataset.name);
      }));
    on('qWarranty', 'change', e => {
      const wrap = document.getElementById('qWarrantyCustomWrap');
      if (wrap) wrap.style.display = e.target.value === '-1' ? 'block' : 'none';
    });
    on('qStoreProfile', 'change', e => {
      const sd = storeData();
      const p = sd.profiles.find(x => x.id === e.target.value);
      if (p) {
        document.getElementById('qStoreName').value = p.name;
        document.getElementById('qStorePhone').value = p.phone;
        document.getElementById('qStoreAddress').value = p.address;
      }
    });
    on('qSaveProfile', 'click', () => {
      const q = collectQuote();
      if (!q.store.name) { toastFn('Hãy điền tên cửa hàng trước'); return; }
      const sd = storeData();
      let p = sd.profiles.find(x => x.id === q.storeProfileId) ||
        sd.profiles.find(x => normalizeName(x.name) === normalizeName(q.store.name));
      if (p) { p.name = q.store.name; p.phone = q.store.phone; p.address = q.store.address; }
      else {
        p = { id: 'store_' + Date.now(), name: q.store.name, phone: q.store.phone, address: q.store.address };
        sd.profiles.push(p);
      }
      if (!sd.defaultId) sd.defaultId = p.id;
      saveJSON(STORE_KEY, sd);
      current.storeProfileId = p.id;
      renderQuoteToolPreservingScroll();
      toastFn('Đã lưu hồ sơ cửa hàng ' + p.name);
      vibrateFn();
    });
    on('qDefaultProfile', 'click', () => {
      const q = collectQuote();
      const sd = storeData();
      const p = sd.profiles.find(x => x.id === q.storeProfileId) ||
        sd.profiles.find(x => normalizeName(x.name) === normalizeName(q.store.name));
      if (!p) { toastFn('Hãy lưu hồ sơ cửa hàng trước'); return; }
      sd.defaultId = p.id;
      saveJSON(STORE_KEY, sd);
      renderQuoteToolPreservingScroll();
      toastFn('Đã đặt ' + p.name + ' làm cửa hàng mặc định');
    });
    on('qDeleteProfile', 'click', () => {
      const q = collectQuote();
      const sd = storeData();
      const before = sd.profiles.length;
      sd.profiles = sd.profiles.filter(x => x.id !== q.storeProfileId);
      if (sd.profiles.length === before) { toastFn('Chọn hồ sơ đã lưu để xoá'); return; }
      if (sd.defaultId === q.storeProfileId) {
        sd.defaultId = sd.profiles.length ? sd.profiles[0].id : null;
      }
      saveJSON(STORE_KEY, sd);
      current.storeProfileId = '';
      renderQuoteToolPreservingScroll();
      toastFn('Đã xoá hồ sơ cửa hàng');
    });
    on('qAddItem', 'click', () => {
      const host = document.getElementById('qItems');
      if (!host) return;
      const wrap = document.createElement('div');
      wrap.innerHTML = itemRowHtml({ name: '', unit: '', qty: 1, price: '' });
      const row = wrap.firstElementChild;
      host.appendChild(row);
      bindItemRow(row);
      updateQuoteTotals();
      const nameInp = row.querySelector('.qi-name');
      nameInp.dataset.suppressAc = '1';
      nameInp.focus({ preventScroll: true });
    });
    on('qPreset', 'click', () => {
      collectQuote();
      const prices = priceMemory();
      current.items = PRESET_ITEMS.map(it => {
        const mem = prices[normalizeName(it.name)];
        return { name: it.name, unit: it.unit, qty: it.qty, price: mem ? mem.price : '' };
      });
      renderQuoteToolPreservingScroll();
    });
    on('qSaveQuote', 'click', () => {
      const q = collectQuote();
      rememberPrices(q.items);
      rememberItems(q.items);
      rememberCustomer(q.customer);
      const list = savedQuotes();
      if (editingQuoteId) {
        const idx = list.findIndex(x => x.id === editingQuoteId);
        if (idx >= 0) list[idx] = { ...q, id: editingQuoteId };
        else list.unshift({ ...q, id: 'quote_' + Date.now() });
      } else {
        editingQuoteId = 'quote_' + Date.now();
        list.unshift({ ...q, id: editingQuoteId });
      }
      saveJSON(QUOTES_KEY, list.slice(0, 200));
      renderQuoteToolPreservingScroll();
      toastFn('Đã lưu báo giá');
      vibrateFn();
    });
    on('qNewQuote', 'click', () => {
      editingQuoteId = null;
      editingCustomerId = null;
      current = blankQuote();
      renderQuoteTool();
    });
    on('qExportXlsx', 'click', () => {
      const q = collectQuote();
      rememberPrices(q.items);
      rememberItems(q.items);
      rememberCustomer(q.customer);
      saveFile(buildXlsx(q), quoteFilename(q, 'xlsx'),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    });
    on('qExportPdf', 'click', async () => {
      const q = collectQuote();
      rememberPrices(q.items);
      rememberItems(q.items);
      rememberCustomer(q.customer);
      try {
        const bytes = await buildPdf(q);
        saveFile(bytes, quoteFilename(q, 'pdf'), 'application/pdf');
      } catch (_) {
        toastFn('Không tạo được PDF, hãy thử xuất Excel');
      }
    });
    document.querySelectorAll('.qs-open').forEach(btn => btn.addEventListener('click', () => {
      const sq = savedQuotes().find(x => x.id === btn.dataset.id);
      if (!sq) return;
      editingQuoteId = sq.id;
      editingCustomerId = null;
      current = JSON.parse(JSON.stringify(sq));
      if (!current.customer) current.customer = { name: '', phone: '', address: '', note: '' };
      renderQuoteTool();
      toastFn('Đã mở báo giá của ' + ((sq.customer && sq.customer.name) || 'khách'));
    }));
    document.querySelectorAll('.qs-del').forEach(btn => btn.addEventListener('click', () => {
      saveJSON(QUOTES_KEY, savedQuotes().filter(x => x.id !== btn.dataset.id));
      if (editingQuoteId === btn.dataset.id) editingQuoteId = null;
      collectQuote();
      renderQuoteToolPreservingScroll();
      toastFn('Đã xoá báo giá');
    }));
  }

  function initQuoteTool(opts) {
    if (opts && opts.showToast) toastFn = opts.showToast;
    if (opts && opts.nativeVibrate) vibrateFn = opts.nativeVibrate;
    if (!document.getElementById('tool-quote')) return;
    current = blankQuote();
    renderQuoteTool();
  }

  // Sao lưu / phục hồi chung với dữ liệu app
  function getBackupData() {
    return { stores: storeData(), prices: priceMemory(), quotes: savedQuotes(), customers: savedCustomers(), catalog: savedCatalog() };
  }
  function applyBackupData(data, mode) {
    if (!data || typeof data !== 'object') return;
    if (mode === 'replace') {
      if (data.stores) saveJSON(STORE_KEY, data.stores);
      if (data.prices) saveJSON(PRICE_KEY, data.prices);
      if (Array.isArray(data.quotes)) saveJSON(QUOTES_KEY, data.quotes);
      if (Array.isArray(data.customers)) saveJSON(CUSTOMER_KEY, mergeCustomers([], data.customers));
      if (Array.isArray(data.catalog)) saveJSON(CATALOG_KEY, mergeCatalog([], data.catalog));
    } else {
      if (data.stores && Array.isArray(data.stores.profiles)) {
        const sd = storeData();
        const ids = new Set(sd.profiles.map(p => p.id));
        data.stores.profiles.forEach(p => { if (p && p.id && !ids.has(p.id)) sd.profiles.push(p); });
        if (!sd.defaultId && data.stores.defaultId) sd.defaultId = data.stores.defaultId;
        saveJSON(STORE_KEY, sd);
      }
      if (data.prices) saveJSON(PRICE_KEY, { ...data.prices, ...priceMemory() });
      if (Array.isArray(data.quotes)) {
        const existing = savedQuotes();
        const ids = new Set(existing.map(x => x.id));
        saveJSON(QUOTES_KEY, existing.concat(data.quotes.filter(x => x && !ids.has(x.id))));
      }
      if (Array.isArray(data.customers)) {
        saveJSON(CUSTOMER_KEY, mergeCustomers(savedCustomers(), data.customers));
      }
      if (Array.isArray(data.catalog)) {
        saveJSON(CATALOG_KEY, mergeCatalog(savedCatalog(), data.catalog));
      }
    }
    current = blankQuote();
    editingQuoteId = null;
    editingCustomerId = null;
    renderQuoteTool();
  }

  return {
    PRESET_ITEMS, parseMoney, parseQty, formatVND, formatNum, normalizeName,
    calcTotals, warrantyText, quoteFilename, formatDateVi,
    buildXlsx, buildPdf, buildPdfFromJpegs, crc32, zipStore,
    normalizePhone, customerKey, upsertCustomer, mergeCustomers,
    deriveCustomersFromQuotes, searchCustomers,
    seedCatalog, sanitizeCatalogItem, upsertCatalogItem, rememberCatalogItems,
    mergeCatalog, deriveCatalog, searchCatalog,
    initQuoteTool, getBackupData, applyBackupData
  };
});
