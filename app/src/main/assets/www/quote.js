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

  // Loại báo giá: ráp máy (lắp mới) / bảo trì / sửa chữa.
  // Mẫu hạng mục chỉ có tên/đơn vị/số lượng gợi ý, giá luôn tự điền.
  const QUOTE_TYPES = {
    rap: { label: 'Ráp máy', title: 'BÁO GIÁ RÁP MÁY', items: [
      { name: 'Máy lạnh', unit: 'bộ', qty: 1 },
      { name: 'Ống đồng', unit: 'm', qty: 3 },
      { name: 'Bảo ôn ống đồng', unit: 'm', qty: 3 },
      { name: 'Dây điện', unit: 'm', qty: 5 },
      { name: 'Giá đỡ dàn nóng', unit: 'bộ', qty: 1 },
      { name: 'Ống thoát nước', unit: 'm', qty: 3 },
      { name: 'CB / aptomat', unit: 'cái', qty: 1 },
      { name: 'Gas bổ sung', unit: 'kg', qty: 0 },
      { name: 'Công lắp đặt', unit: 'lần', qty: 1 }
    ] },
    baotri: { label: 'Bảo trì', title: 'BÁO GIÁ BẢO TRÌ', items: [
      { name: 'Vệ sinh máy lạnh', unit: 'lần', qty: 1 },
      { name: 'Vệ sinh dàn nóng', unit: 'lần', qty: 1 },
      { name: 'Kiểm tra áp suất gas', unit: 'lần', qty: 1 },
      { name: 'Nạp gas bổ sung', unit: 'lần', qty: 0 },
      { name: 'Kiểm tra điện / board', unit: 'lần', qty: 1 },
      { name: 'Thông ống thoát nước', unit: 'lần', qty: 1 },
      { name: 'Công bảo trì', unit: 'lần', qty: 1 }
    ] },
    suachua: { label: 'Sửa chữa', title: 'BÁO GIÁ SỬA CHỮA', items: [
      { name: 'Linh kiện thay thế', unit: 'cái', qty: 1 },
      { name: 'Sửa board mạch', unit: 'lần', qty: 0 },
      { name: 'Nạp gas', unit: 'lần', qty: 0 },
      { name: 'Hút chân không', unit: 'lần', qty: 0 },
      { name: 'Công sửa chữa', unit: 'lần', qty: 1 },
      { name: 'Phí đi lại / khảo sát', unit: 'lần', qty: 0 }
    ] }
  };
  // Báo giá mới không còn chọn loại (rườm rà khi đã có Hẹn việc): một form
  // Báo giá duy nhất, tiêu đề BÁO GIÁ. Báo giá cũ giữ type trong dữ liệu,
  // chip/tiêu đề xuất file vẫn theo loại cũ.
  function quoteTypeOf(q) {
    return QUOTE_TYPES[q && q.type] ? q.type : '';
  }
  function quoteTypeLabel(type) { return QUOTE_TYPES[type] ? QUOTE_TYPES[type].label : ''; }
  function quoteTitle(q) {
    const t = quoteTypeOf(q);
    return t ? QUOTE_TYPES[t].title : 'BÁO GIÁ';
  }
  // Mẫu mặc định: 2 dòng trống, gõ vài ký tự chọn vật tư (giá đã nhớ tự điền).
  function presetItemsFor(type, prices) {
    return [
      { name: '', unit: '', qty: 1, price: '' },
      { name: '', unit: '', qty: 1, price: '' }
    ];
  }
  // Dòng mẫu chưa bị người dùng sửa (tên thuộc mẫu của 1 loại, chưa nhập giá
  // ngoài giá đã nhớ) thì đổi loại báo giá thay mẫu thoải mái, không mất dữ liệu.
  function itemsAreUntouchedPresets(items, prices) {
    const presetNames = new Set();
    Object.values(QUOTE_TYPES).forEach(t => t.items.forEach(it => presetNames.add(normalizeName(it.name))));
    return (items || []).every(it => {
      const name = normalizeName(it.name);
      if (!name) return parseMoney(it.price) === 0;
      if (!presetNames.has(name)) return false;
      const mem = (prices || {})[name];
      return parseMoney(it.price) === 0 || (mem && parseMoney(it.price) === mem.price);
    });
  }

  // Cửa hàng của báo giá: báo giá đã lưu giữ nguyên thông tin cửa hàng lúc lưu
  // (snapshot), báo giá mới tự lấy hồ sơ mặc định trong Cài đặt. Chưa đặt
  // cửa hàng mặc định thì để trống (xuất file kèm nhắc vào Cài đặt).
  function storeSnapshot(src) {
    src = src || {};
    return {
      name: String(src.name || '').trim(),
      phone: String(src.phone || '').trim(),
      address: String(src.address || '').trim()
    };
  }
  function resolveQuoteStore(savedQuote, defaultProfile) {
    const snap = savedQuote ? storeSnapshot(savedQuote.store) : null;
    if (snap && (snap.name || snap.phone || snap.address)) {
      return { store: snap, storeProfileId: savedQuote.storeProfileId || '' };
    }
    if (defaultProfile) {
      return { store: storeSnapshot(defaultProfile), storeProfileId: defaultProfile.id || '' };
    }
    return { store: { name: '', phone: '', address: '' }, storeProfileId: '' };
  }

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
  // Lưu từ form Vật tư (thêm mới / sửa / sửa gợi ý sẵn thành đã nhớ).
  // editingKey = tên cũ đang sửa (null khi thêm mới). Trùng tên với vật tư
  // khác thì gộp vào vật tư đó (merged=true) thay vì tạo bản sao.
  // Giá trong form là giá trị tuyệt đối (để trống = xoá giá đã nhớ).
  function saveCatalogEntry(list, entry, editingKey, now) {
    const incoming = sanitizeCatalogItem(entry);
    const key = normalizeName(incoming.name);
    let out = (list || []).map(sanitizeCatalogItem)
      .filter(x => normalizeName(x.name) && !x.seed);
    if (!key) return { list: out, merged: false, saved: false };
    const editKey = normalizeName(editingKey || '');
    const dup = out.find(x => normalizeName(x.name) === key
      && normalizeName(x.name) !== editKey) || null;
    const editing = editKey
      ? out.find(x => normalizeName(x.name) === editKey) || null : null;
    const base = dup || editing;
    const item = {
      name: incoming.name,
      // Thêm mới mà để trống đơn vị thì giữ đơn vị của vật tư bị gộp;
      // đang sửa thì đơn vị trong form thắng (kể cả xoá trắng).
      unit: incoming.unit || (!editing && base ? base.unit : ''),
      price: incoming.price,
      useCount: (dup ? dup.useCount : 0) + (editing && editing !== dup ? editing.useCount : 0),
      lastUsed: base ? base.lastUsed : (Number(now) || Date.now()),
      seed: false
    };
    out = out.filter(x => x !== dup && x !== editing);
    out.push(item);
    out.sort((a, b) => b.useCount - a.useCount || b.lastUsed - a.lastUsed);
    return { list: out.slice(0, 1000), merged: !!dup, saved: true };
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
    const parts = ['BaoGia', slugPart(quoteTypeLabel(quoteTypeOf(q))), slugPart(q.store && q.store.name), slugPart(q.customer && q.customer.name),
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
    textRow(quoteTitle(q), 2, true);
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

    return packageXlsx(rows, merges, 'Bao gia');
  }

  // Đóng gói .xlsx dùng chung cho báo giá và phiếu công việc.
  // style: 0 thường, 1 đậm, 2 tiêu đề lớn, 3 tiền, 4 tiền đậm, 5 header bảng, 6 wrap
  function packageXlsx(rows, merges, sheetName) {
    const enc = new TextEncoder();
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
      '<fonts count="3"><font><sz val="11"/><name val="Arial"/></font>' +
      '<font><b/><sz val="11"/><name val="Arial"/></font>' +
      '<font><b/><sz val="15"/><color rgb="FF005BAC"/><name val="Arial"/></font></fonts>' +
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
        '<sheets><sheet name="' + xmlEsc(sheetName || 'Sheet1') + '" sheetId="1" r:id="rId1"/></sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
      { name: 'xl/styles.xml', data: enc.encode(styles) },
      { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheet) }
    ];
    return zipStore(files);
  }


  // ---------- Phiếu công việc gửi khách (PDF/Excel) ----------
  function jobFilename(doc, ext) {
    const parts = ['PhieuCongViec', slugPart(doc.customer && doc.customer.name),
      String(doc.date || '').replace(/[^0-9-]/g, '')].filter(Boolean);
    return parts.join('-') + '.' + ext;
  }
  function jobWarrantyLine(doc) {
    const m = parseInt(doc.warrantyMonths, 10) || 0;
    if (m <= 0) return 'Bảo hành: Không bảo hành';
    return 'Bảo hành: ' + m + ' tháng' +
      (doc.warrantyEnd ? ' (tới ngày ' + formatDateVi(doc.warrantyEnd) + ')' : '');
  }
  function jobMaintenanceLine(doc) {
    return doc.nextMaintenanceDate
      ? 'Bảo trì kế tiếp: ' + formatDateVi(doc.nextMaintenanceDate) +
        (doc.maintenanceMonths > 0 ? ' (sau ' + doc.maintenanceMonths + ' tháng)' : '')
      : '';
  }
  function buildJobXlsx(doc) {
    const t = calcTotals(doc.items, 0);
    const rows = [];
    const merges = [];
    function row(cells) { rows.push(cells); return rows.length; }
    function textRow(text, style, merge) {
      const r = row([{ v: text, s: style || 0 }]);
      if (merge) merges.push('A' + r + ':F' + r);
      return r;
    }
    textRow((doc.store && doc.store.name) || 'Cửa hàng', 2, true);
    if (doc.store && doc.store.phone) textRow('Điện thoại: ' + doc.store.phone, 0, true);
    if (doc.store && doc.store.address) textRow('Địa chỉ: ' + doc.store.address, 0, true);
    textRow(doc.title || 'PHIẾU CÔNG VIỆC', 2, true);
    textRow('Ngày làm: ' + formatDateVi(doc.date) + (doc.time ? ' ' + doc.time : ''), 0, true);
    textRow('Khách hàng: ' + ((doc.customer && doc.customer.name) || ''), 1, true);
    if (doc.customer && doc.customer.phone) textRow('SĐT khách: ' + doc.customer.phone, 0, true);
    if (doc.customer && doc.customer.address) textRow('Địa chỉ khách: ' + doc.customer.address, 0, true);
    if (doc.device) textRow('Thiết bị: ' + doc.device, 0, true);
    if (doc.work) textRow('Việc đã làm: ' + doc.work, 6, true);
    row([]);
    row(['STT', 'Vật tư đã thay', 'ĐVT', 'Số lượng', 'Đơn giá (đ)', 'Thành tiền (đ)']
      .map(v => ({ v, s: 5 })));
    t.lines.forEach((l, i) => {
      row([{ v: i + 1, n: 1 }, { v: l.name }, { v: l.unit },
        { v: l.qty, n: 1 }, { v: l.price, n: 1, s: 3 }, { v: l.total, n: 1, s: 3 }]);
    });
    row([null, null, null, null, { v: 'Tổng vật tư', s: 1 }, { v: t.subtotal, n: 1, s: 3 }]);
    row([null, null, null, null, { v: 'Tiền công', s: 1 }, { v: parseMoney(doc.labor), n: 1, s: 3 }]);
    row([null, null, null, null, { v: 'TỔNG THU', s: 1 }, { v: parseMoney(doc.total), n: 1, s: 4 }]);
    textRow(jobWarrantyLine(doc), 1, true);
    if (jobMaintenanceLine(doc)) textRow(jobMaintenanceLine(doc), 1, true);
    if (doc.note) textRow('Ghi chú: ' + doc.note, 6, true);
    if (doc.thankYou) textRow(doc.thankYou, 1, true);
    row([]);
    row([{ v: 'Khách hàng ký tên', s: 1 }, null, null, { v: 'Cửa hàng ký tên', s: 1 }]);
    return packageXlsx(rows, merges, 'Phieu cong viec');
  }
  function renderJobCanvases(doc) {
    const W = 1240, H = 1754, M = 80, SCALE = 1.5;
    const t = calcTotals(doc.items, 0);
    const perPage = 16;
    const pageCount = Math.max(1, Math.ceil(t.lines.length / perPage));
    const canvases = [];
    for (let pg = 0; pg < pageCount; pg++) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(W * SCALE); cv.height = Math.round(H * SCALE);
      const ctx = cv.getContext('2d');
      ctx.scale(SCALE, SCALE);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#0f2a44'; ctx.textBaseline = 'top';
      let y = M;
      const font = (size, bold) => { ctx.font = (bold ? '700 ' : '') + size + 'px Roboto, "Noto Sans", Arial, sans-serif'; };
      const wrapped = (text, size, bold, lh) => {
        font(size, bold);
        wrapText(ctx, text, W - 2 * M).forEach(l => { ctx.fillText(l, M, y); y += lh; });
      };
      if (pg === 0) {
        wrapped((doc.store && doc.store.name) || 'Cửa hàng', 44, true, 54);
        if (doc.store && doc.store.phone) wrapped('Điện thoại: ' + doc.store.phone, 28, false, 38);
        if (doc.store && doc.store.address) wrapped('Địa chỉ: ' + doc.store.address, 28, false, 38);
        y += 16;
        ctx.fillStyle = '#005bac'; ctx.fillRect(M, y, W - 2 * M, 4); y += 28;
        ctx.fillStyle = '#0f2a44';
        font(46, true);
        const title = doc.title || 'PHIẾU CÔNG VIỆC';
        ctx.fillText(title, (W - ctx.measureText(title).width) / 2, y); y += 66;
        wrapped('Ngày làm: ' + formatDateVi(doc.date) + (doc.time ? ' ' + doc.time : ''), 28, false, 44);
        wrapped('Khách hàng: ' + ((doc.customer && doc.customer.name) || ''), 30, true, 42);
        if (doc.customer && doc.customer.phone) wrapped('SĐT khách: ' + doc.customer.phone, 28, false, 38);
        if (doc.customer && doc.customer.address) wrapped('Địa chỉ khách: ' + doc.customer.address, 28, false, 38);
        if (doc.device) wrapped('Thiết bị: ' + doc.device, 28, false, 38);
        if (doc.work) wrapped('Việc đã làm: ' + doc.work, 28, false, 38);
        y += 14;
      }
      const cols = [M, M + 60, M + 560, M + 650, M + 760, M + 920];
      const right = W - M;
      ctx.fillStyle = '#dceeff'; ctx.fillRect(M, y, right - M, 48);
      ctx.fillStyle = '#0f2a44'; font(26, true);
      ctx.fillText('STT', cols[0] + 6, y + 9);
      ctx.fillText('Vật tư đã thay', cols[1] + 6, y + 9);
      ctx.fillText('ĐVT', cols[2] + 6, y + 9);
      ctx.fillText('SL', cols[3] + 6, y + 9);
      ctx.fillText('Đơn giá', cols[4] + 6, y + 9);
      ctx.fillText('Thành tiền', cols[5] + 6, y + 9);
      y += 48;
      font(27);
      t.lines.slice(pg * perPage, (pg + 1) * perPage).forEach((l, i) => {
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
          const v = formatVND(val);
          const vw = ctx.measureText(v).width;
          ctx.fillText(label, right - vw - ctx.measureText(label).width - 28, y);
          ctx.fillText(v, right - vw, y);
          y += bold ? 52 : 42;
        };
        moneyLine('Tổng vật tư:', t.subtotal, false);
        moneyLine('Tiền công:', parseMoney(doc.labor), false);
        moneyLine('TỔNG THU:', parseMoney(doc.total), true);
        y += 10;
        wrapped(jobWarrantyLine(doc), 30, true, 42);
        if (jobMaintenanceLine(doc)) wrapped(jobMaintenanceLine(doc), 30, true, 42);
        if (doc.note) wrapped('Ghi chú: ' + doc.note, 28, false, 38);
        if (doc.thankYou) { y += 8; wrapped(doc.thankYou, 28, true, 38); }
        y += 62;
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
  async function buildJobPdf(doc) {
    const pages = [];
    for (const cv of renderJobCanvases(doc)) {
      pages.push({ bytes: await canvasToJpegBytes(cv), w: cv.width, h: cv.height });
    }
    return buildPdfFromJpegs(pages);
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
    const SCALE = 1.5; // vẽ nét hơn khi in/xem PDF (1860x2631)
    const t = calcTotals(q.items, q.discount);
    const perPage = 16;
    const pageCount = Math.max(1, Math.ceil(t.lines.length / perPage));
    const canvases = [];
    for (let pg = 0; pg < pageCount; pg++) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(W * SCALE); cv.height = Math.round(H * SCALE);
      const ctx = cv.getContext('2d');
      ctx.scale(SCALE, SCALE);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#0f2a44'; ctx.textBaseline = 'top';
      let y = M;
      const font = (size, bold) => { ctx.font = (bold ? '700 ' : '') + size + 'px Roboto, "Noto Sans", Arial, sans-serif'; };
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
        const title = quoteTitle(q);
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
          const v = formatVND(val);
          const vw = ctx.measureText(v).width;
          ctx.fillText(label, right - vw - ctx.measureText(label).width - 28, y);
          ctx.fillText(v, right - vw, y);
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
      }, 'image/jpeg', 0.95);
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
    const store = (typeof window !== 'undefined' && window.HvacStorage) ||
      (typeof globalThis !== 'undefined' && globalThis.HvacStorage);
    if (store) return store.loadJSON(key, fallback);
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }
  // Trả true/false qua storage.js (báo lỗi tiếng Việt khi đầy bộ nhớ);
  // luồng lưu báo giá/khách hàng phải kiểm tra, không báo "đã lưu" khi false.
  function saveJSON(key, value) {
    const store = (typeof window !== 'undefined' && window.HvacStorage) ||
      (typeof globalThis !== 'undefined' && globalThis.HvacStorage);
    if (store) return store.saveJSON(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) { return false; }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
  let openManageFn = null;
  let openQuoteFn = null;
  let savedQuotesExpanded = false;
  let manageCustomerId = null;
  let manageMaterialKey = null; // tên vật tư đang sửa (kể cả gợi ý sẵn)
  let manageMaterialSeed = false;
  let showAddCustomer = false; // form thêm khách ẩn, bấm nút ở đầu Danh bạ mới hiện
  let showAddMaterial = false; // form thêm vật tư ẩn, bấm nút ở đầu Vật tư mới hiện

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
    return saveJSON(CATALOG_KEY, rememberCatalogItems(savedCatalog(), items, Date.now()));
  }
  function rememberCustomer(customer) {
    if (!customerKey(customer)) return true; // không có khách để nhớ
    const list = upsertCustomer(savedCustomers(), customer, Date.now(), editingCustomerId);
    if (!saveJSON(CUSTOMER_KEY, list)) return false;
    const saved = list.find(c => customerKey(c) === customerKey(customer)) ||
      list.find(c => c.id === editingCustomerId);
    if (saved) editingCustomerId = saved.id;
    return true;
  }

  function blankQuote() {
    const resolved = resolveQuoteStore(null, defaultStoreProfile());
    const prices = priceMemory();
    return {
      id: null,
      type: '',
      store: resolved.store,
      storeProfileId: resolved.storeProfileId,
      customer: { name: '', phone: '', address: '', note: '' },
      date: todayIso(),
      items: presetItemsFor(null, prices),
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
    return saveJSON(PRICE_KEY, prices);
  }

  function field(label, id, value, attrs) {
    return '<div class="form-group"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) + '" ' + (attrs || '') + ' /></div>';
  }

  // Ô địa chỉ kèm nút Định vị / Bản đồ (address-tools.js).
  function addrField(label, id, value) {
    return '<div class="form-group"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) +
      '" autocomplete="off" placeholder="Gõ địa chỉ hoặc bấm Định vị" />' +
      (window.HVAC_ADDRESS ? window.HVAC_ADDRESS.buttonsHtml() : '') + '</div>';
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
          'aria-label="Xoá trắng dòng để tự điền">' + window.hvacIcon('close') + '</button>' +
        '<button type="button" class="btn btn-secondary qi-remove" title="Xoá hẳn dòng này" ' +
          'aria-label="Xoá hẳn dòng này">' + window.hvacIcon('trash') + '</button>' +
      '</div>' +
      '<div class="quote-item-sub">' +
        '<label>ĐVT<input class="form-control qi-unit" value="' + esc(it.unit) + '" /></label>' +
        '<label>Số lượng<input class="form-control qi-qty" type="number" min="0" step="0.1" value="' + esc(it.qty) + '" /></label>' +
        '<label>Đơn giá (đ)<input class="form-control qi-price" inputmode="numeric" value="' +
          (it.price === '' || it.price == null ? '' : esc(formatNum(parseMoney(it.price)))) +
          '" placeholder="Đơn giá" /></label>' +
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
    const q = current;
    const wm = parseInt(q.warrantyMonths, 10) || 0;
    const warrantyOpts = [[0, 'Không bảo hành'], [3, '3 tháng'], [6, '6 tháng'],
      [12, '12 tháng'], [24, '24 tháng'], [-1, 'Tuỳ chỉnh...']]
      .map(([v, l]) => '<option value="' + v + '"' +
        ((v === wm || (v === -1 && ![0, 3, 6, 12, 24].includes(wm))) ? ' selected' : '') + '>' + l + '</option>').join('');
    const itemRows = q.items.map(it => itemRowHtml(it)).join('');
    const custField = (label, id, value, attrs) =>
      '<div class="form-group quote-ac-wrap"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) + '" autocomplete="off" ' + (attrs || '') + ' />' +
      '<div class="quote-ac-list" id="' + id + 'Ac" style="display:none"></div></div>';

    host.innerHTML =
      '<div class="quote-btn-row" style="margin-bottom:12px;">' +
        '<button type="button" class="btn btn-secondary" id="qOpenManage">Danh bạ - Vật tư</button></div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Khách hàng</span></h3>' +
        '<div class="quote-hint">Gõ vài ký tự tên hoặc SĐT, app gợi ý khách đã nhớ để tự điền phần còn lại.</div>' +
        custField('Tên khách', 'qCustName', q.customer.name, 'placeholder="Gõ tên để tìm khách cũ"') +
        '<div class="form-row-2">' + custField('SĐT khách', 'qCustPhone', q.customer.phone, 'inputmode="tel" placeholder="Gõ SĐT để tìm"') +
        field('Ngày báo giá', 'qDate', q.date, 'type="date"') + '</div>' +
        addrField('Địa chỉ khách', 'qCustAddress', q.customer.address) +
        field('Ghi chú khách (chỉ lưu trong app)', 'qCustNote', q.customer.note || '',
          'placeholder="VD: nhà 2 tầng, máy Daikin phòng khách"') +
        '</div>' +
      '<div class="tool-card"><h3 class="tool-heading-icon"><span>Vật tư</span></h3>' +
        '<div class="quote-hint">Gõ vài ký tự (VD: aqua, nap gas) để chọn vật tư; bấm + Thêm dòng khi cần thêm.</div>' +
        '<div id="qItems">' + itemRows + '</div>' +
        '<div class="quote-btn-row">' +
          '<button type="button" class="btn btn-secondary" id="qAddItem">+ Thêm dòng</button>' +
          '<button type="button" class="btn btn-secondary" id="qPreset">Nạp lại mẫu vật tư</button>' +
        '</div>' +
        '<div class="form-row-2 quote-totals-row">' +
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
      '</div></div>';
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
    // Không còn ô cửa hàng trong form: báo giá mới lấy mặc định trong Cài đặt,
    // báo giá đã lưu mở lại giữ nguyên snapshot cửa hàng của nó.
    const resolved = resolveQuoteStore(editingQuoteId ? current : null, defaultStoreProfile());
    current = {
      id: editingQuoteId,
      type: (current && current.type) || '',
      store: resolved.store,
      storeProfileId: resolved.storeProfileId,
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

  // Xuất báo giá mà chưa đặt cửa hàng mặc định: file để trống phần cửa hàng,
  // nhắc người dùng vào Cài đặt điền một lần dùng cho mọi báo giá sau.
  function hintIfNoStore(q) {
    if (!q.store || !q.store.name) {
      toastFn('Chưa đặt tên cửa hàng — vào Cài đặt > Cửa hàng để điền, báo giá sau sẽ tự dùng');
    }
  }

  // Xuất phiếu công việc gửi khách: Android lưu Download + chia sẻ,
  // PWA chia sẻ/tải xuống (dùng chung saveFile với báo giá).
  async function exportJobReceipt(doc, ext) {
    try {
      if (ext === 'pdf') {
        saveFile(await buildJobPdf(doc), jobFilename(doc, 'pdf'), 'application/pdf');
      } else {
        saveFile(buildJobXlsx(doc), jobFilename(doc, 'xlsx'),
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      }
      hintIfNoStore(doc);
    } catch (_) {
      toastFn('Không tạo được file phiếu công việc, hãy thử lại');
    }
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
    if (window.HVAC_ADDRESS) {
      window.HVAC_ADDRESS.bind('qCustAddress', toastFn);
    }
    const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
    document.querySelectorAll('#qItems .quote-item').forEach(bindItemRow);
    on('qDiscount', 'input', updateQuoteTotals);
    on('qOpenManage', 'click', () => { collectQuote(); if (openManageFn) openManageFn(); });
    ['qCustName', 'qCustPhone'].forEach(id => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', () => showCustomerSuggestions(input));
      input.addEventListener('focus', () => showCustomerSuggestions(input));
      input.addEventListener('blur', () => setTimeout(hideCustomerSuggestions, 200));
    });
    on('qWarranty', 'change', e => {
      const wrap = document.getElementById('qWarrantyCustomWrap');
      if (wrap) wrap.style.display = e.target.value === '-1' ? 'block' : 'none';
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
      current.items = presetItemsFor(null, prices);
      renderQuoteToolPreservingScroll();
    });
    on('qSaveQuote', 'click', () => {
      const q = collectQuote();
      const list = savedQuotes();
      if (editingQuoteId) {
        const idx = list.findIndex(x => x.id === editingQuoteId);
        if (idx >= 0) list[idx] = { ...q, id: editingQuoteId };
        else list.unshift({ ...q, id: editingQuoteId });
      } else {
        editingQuoteId = 'quote_' + Date.now();
        list.unshift({ ...q, id: editingQuoteId });
      }
      if (!saveJSON(QUOTES_KEY, list.slice(0, 200))) {
        // Chưa lưu được: giữ nguyên form + dữ liệu đang nhập để thử lại,
        // không báo "đã lưu". Toast lỗi đã hiện từ storage.js.
        return;
      }
      const sideOk = rememberPrices(q.items) && rememberItems(q.items) &&
        rememberCustomer(q.customer);
      renderQuoteToolPreservingScroll();
      if (window.HVAC_JOBS && window.HVAC_JOBS.refresh) window.HVAC_JOBS.refresh();
      toastFn(sideOk
        ? 'Đã lưu báo giá — xem ở Công cụ > Lịch sử'
        : 'Đã lưu báo giá, nhưng chưa nhớ được khách/vật tư vì bộ nhớ máy có vấn đề');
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
      hintIfNoStore(q);
    });
    on('qExportPdf', 'click', async () => {
      const q = collectQuote();
      rememberPrices(q.items);
      rememberItems(q.items);
      rememberCustomer(q.customer);
      try {
        const bytes = await buildPdf(q);
        saveFile(bytes, quoteFilename(q, 'pdf'), 'application/pdf');
        hintIfNoStore(q);
      } catch (_) {
        toastFn('Không tạo được PDF, hãy thử xuất Excel');
      }
    });
  }


  // ---------- Báo giá đã lưu (hiện ở tab Lịch sử, jobs.js) ----------
  const SAVED_QUOTES_PAGE = 5;
  function savedQuotesCount() { return savedQuotes().length; }
  function savedQuotesCardHtml() {
    const all = savedQuotes();
    const shown = savedQuotesExpanded ? all : all.slice(0, SAVED_QUOTES_PAGE);
    const list = shown.map(sq => {
      const t = calcTotals(sq.items, sq.discount);
      return '<div class="quote-saved-row qs-row">' +
        '<div class="quote-saved-info"><strong>' + esc((sq.customer && sq.customer.name) || 'Khách chưa tên') + '</strong>' +
        '<span class="qs-meta">' + (quoteTypeOf(sq)
          ? '<span class="quote-type-chip">' + esc(quoteTypeLabel(quoteTypeOf(sq))) + '</span> ' : '') +
        esc(formatDateVi(sq.date)) + ' • ' + esc(formatVND(t.total)) + ' • ' +
        esc(warrantyText(sq.warrantyMonths, '')) + '</span></div>' +
        '<div class="quote-saved-actions">' +
        '<button type="button" class="btn btn-secondary qs-open" data-id="' + esc(sq.id) + '">Mở</button>' +
        '<button type="button" class="btn btn-secondary qs-pdf" data-id="' + esc(sq.id) + '">PDF</button>' +
        '<button type="button" class="btn btn-secondary qs-xlsx" data-id="' + esc(sq.id) + '">Excel</button>' +
        '<button type="button" class="btn btn-secondary qs-job" data-id="' + esc(sq.id) + '">Tạo công việc</button>' +
        '<button type="button" class="btn btn-secondary qs-del" data-id="' + esc(sq.id) + '">Xoá</button>' +
        '</div></div>';
    }).join('');
    return '<div class="tool-card"><h3 class="tool-heading-icon"><span>Báo giá đã lưu (' + all.length + ')</span></h3>' +
      (list || '<div class="quote-empty">Chưa có báo giá nào được lưu. Lập ở tab Báo giá rồi bấm Lưu báo giá.</div>') +
      (all.length > SAVED_QUOTES_PAGE
        ? '<button type="button" class="btn btn-secondary qs-toggle" style="width:100%;margin-top:8px;">' +
          (savedQuotesExpanded ? 'Thu gọn' : 'Xem thêm ' + (all.length - SAVED_QUOTES_PAGE) + ' báo giá nữa') +
          '</button>' : '') +
      '</div>';
  }
  function bindSavedQuotesEvents(root, rerender) {
    if (!root) return;
    const again = () => { if (rerender) rerender(); };
    root.querySelectorAll('.qs-toggle').forEach(btn => btn.addEventListener('click', () => {
      savedQuotesExpanded = !savedQuotesExpanded;
      again();
    }));
    root.querySelectorAll('.qs-open').forEach(btn => btn.addEventListener('click', () => {
      const sq = savedQuotes().find(x => x.id === btn.dataset.id);
      if (!sq) return;
      editingQuoteId = sq.id;
      editingCustomerId = null;
      current = JSON.parse(JSON.stringify(sq));
      if (!current.customer) current.customer = { name: '', phone: '', address: '', note: '' };
      renderQuoteTool();
      if (openQuoteFn) openQuoteFn();
      toastFn('Đã mở báo giá của ' + ((sq.customer && sq.customer.name) || 'khách'));
    }));
    root.querySelectorAll('.qs-job').forEach(btn => btn.addEventListener('click', () => {
      const sq = savedQuotes().find(x => x.id === btn.dataset.id);
      if (sq && typeof window !== 'undefined' && window.HVAC_JOBS) window.HVAC_JOBS.prefillFromQuote(sq);
    }));
    root.querySelectorAll('.qs-xlsx').forEach(btn => btn.addEventListener('click', () => {
      const sq = savedQuotes().find(x => x.id === btn.dataset.id);
      if (!sq) return;
      saveFile(buildXlsx(sq), quoteFilename(sq, 'xlsx'),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      hintIfNoStore(sq);
    }));
    root.querySelectorAll('.qs-pdf').forEach(btn => btn.addEventListener('click', async () => {
      const sq = savedQuotes().find(x => x.id === btn.dataset.id);
      if (!sq) return;
      try {
        const bytes = await buildPdf(sq);
        saveFile(bytes, quoteFilename(sq, 'pdf'), 'application/pdf');
        hintIfNoStore(sq);
      } catch (_) {
        toastFn('Không tạo được PDF, hãy thử xuất Excel');
      }
    }));
    root.querySelectorAll('.qs-del').forEach(btn => btn.addEventListener('click', async () => {
      const sq = savedQuotes().find(x => x.id === btn.dataset.id);
      const who = sq && sq.customer && sq.customer.name ? ' của ' + sq.customer.name : '';
      if (!await appConfirm('Xoá báo giá đã lưu' + who + '?', { danger: true })) return;
      if (!saveJSON(QUOTES_KEY, savedQuotes().filter(x => x.id !== btn.dataset.id))) return;
      if (editingQuoteId === btn.dataset.id) editingQuoteId = null;
      again();
      toastFn('Đã xoá báo giá');
    }));
  }

  // ---------- Sổ tay: Danh bạ / Vật tư (tab riêng) ----------
  // Cửa hàng chỉ sửa trong Cài đặt (renderStoreSettings); báo giá tự lấy
  // hồ sơ mặc định khi lưu/xuất. Dữ liệu dùng chung (cùng localStorage keys).
  function defaultStoreProfile() {
    const sd = storeData();
    return sd.profiles.find(p => p.id === sd.defaultId) || sd.profiles[0] || null;
  }
  function defaultStoreName() {
    const p = defaultStoreProfile();
    return p && p.name ? p.name : '';
  }
  // Lưu thông tin cửa hàng trong Cài đặt = hồ sơ mặc định dùng mọi nơi sau này.
  function saveDefaultStore(data) {
    const sd = storeData();
    let p = sd.profiles.find(x => x.id === sd.defaultId) || sd.profiles[0] || null;
    if (p) { p.name = data.name; p.phone = data.phone; p.address = data.address; }
    else {
      p = { id: 'store_' + Date.now(), name: data.name, phone: data.phone, address: data.address };
      sd.profiles.push(p);
    }
    sd.defaultId = p.id;
    if (!saveJSON(STORE_KEY, sd)) return null;
    return p;
  }

  // Panel nhỏ trong Cài đặt: điền đầy đủ thông tin cửa hàng, lưu làm mặc định.
  function renderStoreSettings(host, onSaved) {
    if (!host) return;
    const p = defaultStoreProfile() || { name: '', phone: '', address: '' };
    host.innerHTML =
      '<div class="settings-card-desc">Thông tin này được lưu làm cửa hàng mặc định và tự điền vào mọi báo giá sau này.</div>' +
      field('Tên cửa hàng', 'setStoreName', p.name, 'placeholder="Nhập tên cửa hàng"') +
      field('SĐT cửa hàng', 'setStorePhone', p.phone, 'inputmode="tel" placeholder="Số điện thoại cửa hàng"') +
      addrField('Địa chỉ cửa hàng', 'setStoreAddress', p.address) +
      '<div class="quote-btn-row">' +
        '<button type="button" class="btn btn-primary" id="setSaveStore">Lưu làm mặc định</button>' +
      '</div>';
    if (window.HVAC_ADDRESS) window.HVAC_ADDRESS.bind('setStoreAddress', toastFn);
    const btn = document.getElementById('setSaveStore');
    if (btn) btn.addEventListener('click', () => {
      const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
      const name = val('setStoreName');
      if (!name) { toastFn('Hãy điền tên cửa hàng trước'); return; }
      const saved = saveDefaultStore({ name, phone: val('setStorePhone'), address: val('setStoreAddress') });
      if (!saved) return; // giữ nguyên dữ liệu đang nhập, toast lỗi đã hiện
      toastFn('Đã lưu ' + saved.name + ' làm cửa hàng mặc định');
      vibrateFn();
      if (onSaved) onSaved(saved);
    });
  }

  function renderCustomers(host) {
    if (!host) return;
    const custList = searchCustomers(savedCustomers(), custSearch, 50).map(c => {
      const editing = manageCustomerId === c.id;
      const panel = editing
        ? '<div class="mg-inline-edit" id="mgCustEditPanel">' +
            field('Tên khách', 'mgEditCustName', c.name, 'placeholder="Tên khách"') +
            '<div class="form-row-2">' +
              field('SĐT khách', 'mgEditCustPhone', c.phone, 'inputmode="tel"') +
              field('Ghi chú khách', 'mgEditCustNote', c.note, 'placeholder="VD: nhà 2 tầng"') +
            '</div>' +
            addrField('Địa chỉ khách', 'mgEditCustAddress', c.address) +
            '<div class="quote-btn-row">' +
              '<button type="button" class="btn btn-primary" id="mgSaveEditCustomer">Cập nhật khách</button>' +
              '<button type="button" class="btn btn-secondary" id="mgCancelEditCustomer">Huỷ</button>' +
            '</div></div>'
        : '';
      const tel = String(c.phone || '').replace(/[^0-9+]/g, '');
      return '<div class="mg-row-wrap cust-card' + (editing ? ' mg-editing' : '') + '">' +
        '<div class="cust-head"><strong>' + esc(c.name || 'Khách chưa tên') + '</strong></div>' +
        (c.phone ? '<div class="cust-line">' + window.hvacIcon('phone','ui-svg ui-svg-xs') + ' ' + esc(c.phone) + '</div>' : '') +
        (c.address
          ? '<button type="button" class="cust-addr mg-cust-map" data-address="' + esc(c.address) +
            '">' + window.hvacIcon('pin') + '<span>' + esc(c.address) + '</span></button>'
          : '') +
        (c.note ? '<div class="cust-note">' + esc(c.note) + '</div>' : '') +
        '<div class="cust-actions cust-actions-main">' +
          '<button type="button" class="btn btn-primary mg-cust-dir" data-id="' + esc(c.id) + '">' + window.hvacIcon('navigation') + ' Tìm đường</button>' +
          (tel
            ? '<a class="btn btn-secondary cust-call" href="tel:' + esc(tel) + '">' + window.hvacIcon('phone') + ' Gọi</a>'
            : '<button type="button" class="btn btn-secondary mg-cust-nophone">' + window.hvacIcon('phone') + ' Gọi</button>') +
        '</div>' +
        '<div class="cust-actions cust-actions-sub">' +
          '<button type="button" class="btn btn-secondary mg-cust-quote" data-id="' + esc(c.id) + '">Báo giá</button>' +
          '<button type="button" class="btn btn-secondary mg-cust-edit" data-id="' + esc(c.id) + '">' +
            (editing ? 'Đóng' : 'Sửa') + '</button>' +
          '<button type="button" class="btn btn-secondary mg-cust-del" data-id="' + esc(c.id) + '">Xoá</button>' +
        '</div>' +
        panel + '</div>';
    }).join('');
    const addPanel = showAddCustomer
      ? '<div class="mg-inline-edit mg-add-panel" id="mgAddCustPanel">' +
          field('Tên khách', 'mgCustName', '', 'placeholder="Tên khách"') +
          '<div class="form-row-2">' + field('SĐT khách', 'mgCustPhone', '', 'inputmode="tel"') +
          field('Ghi chú khách', 'mgCustNote', '', 'placeholder="VD: nhà 2 tầng"') + '</div>' +
          addrField('Địa chỉ khách', 'mgCustAddress', '') +
          '<div class="quote-btn-row">' +
            '<button type="button" class="btn btn-primary" id="mgSaveCustomer">Lưu khách</button>' +
            '<button type="button" class="btn btn-secondary" id="mgCancelAddCustomer">Huỷ</button>' +
          '</div></div>'
      : '';
    host.innerHTML =
      '<div class="tool-card"><div class="mg-card-head"><h3 class="tool-heading-icon"><span>Danh bạ</span></h3>' +
        '<button type="button" class="btn btn-primary mg-add-btn" id="mgToggleAddCustomer" aria-expanded="' +
          (showAddCustomer ? 'true' : 'false') + '">' + window.hvacIcon('plus') +
          (showAddCustomer ? ' Đóng' : ' Thêm khách') + '</button></div>' +
        '<div class="form-group"><input id="mgCustSearch" class="form-control" value="' + esc(custSearch) +
        '" placeholder="Tìm khách theo tên, SĐT, địa chỉ (không cần dấu)" autocomplete="off" /></div>' +
        addPanel +
        (custList || '<div class="quote-empty">Chưa có khách nào được nhớ. Bấm + Thêm khách ở trên, hoặc lưu/xuất một báo giá.</div>') +
        '</div>';
    bindCustomerEvents(host);
  }

  function renderMaterials(host) {
    if (!host) return;
    // Tìm kiếm thấy cả gợi ý sẵn (sửa gợi ý = lưu thành vật tư đã nhớ);
    // không tìm thì chỉ liệt kê vật tư đã nhớ.
    const catalogShown = catalogSearch.trim()
      ? searchCatalog(savedCatalog(), catalogSearch, 50)
      : savedCatalog().slice(0, 50);
    const catalogList = catalogShown.map(it => {
      const editing = !!manageMaterialKey
        && normalizeName(manageMaterialKey) === normalizeName(it.name);
      const panel = editing
        ? '<div class="mg-inline-edit" id="mgMatEditPanel">' +
            field('Tên vật tư', 'mgEditMatName', it.name,
              'placeholder="VD: Ống đồng 6mm, Máy lạnh Aqua 1HP" autocomplete="off"') +
            '<div class="form-row-2">' +
              field('Đơn vị', 'mgEditMatUnit', it.unit, 'placeholder="cái, m, bộ, lần..."') +
              field('Giá đã nhớ (đ)', 'mgEditMatPrice',
                it.price > 0 ? formatNum(it.price) : '',
                'inputmode="numeric" placeholder="Để trống nếu chưa có giá"') +
            '</div>' +
            '<div class="quote-btn-row">' +
              '<button type="button" class="btn btn-primary" id="mgSaveEditMaterial">Cập nhật vật tư</button>' +
              '<button type="button" class="btn btn-secondary" id="mgCancelEditMaterial">Huỷ</button>' +
            '</div></div>'
        : '';
      const editBtn = '<button type="button" class="btn btn-secondary qcat-edit" data-name="' +
        esc(it.name) + '"' + (it.seed ? ' data-seed="1"' : '') + '>' +
        (editing ? 'Đóng' : 'Sửa') + '</button>';
      const row = it.seed
        ? '<div class="quote-saved-row qcat-row"><div class="quote-saved-info"><strong>' +
            esc(it.name) + ' <span class="qcat-seed-chip">Gợi ý</span></strong>' +
            '<span>' + esc([it.unit, 'chưa nhớ giá'].filter(Boolean).join(' • ')) + '</span></div>' +
            '<div class="qcat-actions">' + editBtn + '</div></div>'
        : '<div class="quote-saved-row qcat-row"><div class="quote-saved-info"><strong>' + esc(it.name) + '</strong>' +
            '<span>' + esc([it.unit, it.price > 0 ? formatVND(it.price) : 'chưa có giá',
              it.useCount > 0 ? 'đã dùng ' + it.useCount + ' lần' : ''].filter(Boolean).join(' • ')) + '</span></div>' +
            '<div class="qcat-actions">' +
            '<input class="form-control qcat-price" data-name="' + esc(it.name) + '" inputmode="numeric" ' +
              'value="' + (it.price > 0 ? esc(formatNum(it.price)) : '') + '" placeholder="Giá" title="Sửa giá đã nhớ" />' +
            editBtn +
            '<button type="button" class="btn btn-secondary qcat-del" data-name="' + esc(it.name) + '">Xoá</button></div></div>';
      return '<div class="mg-row-wrap' + (editing ? ' mg-editing' : '') + '">' + row + panel + '</div>';
    }).join('');
    const addPanel = showAddMaterial
      ? '<div class="mg-inline-edit mg-add-panel" id="mgAddMatPanel">' +
          field('Tên vật tư', 'mgMatName', '',
            'placeholder="VD: Ống đồng 6mm, Máy lạnh Aqua 1HP" autocomplete="off"') +
          '<div class="form-row-2">' +
            field('Đơn vị', 'mgMatUnit', '', 'placeholder="cái, m, bộ, lần..."') +
            field('Giá đã nhớ (đ)', 'mgMatPrice', '',
              'inputmode="numeric" placeholder="Để trống nếu chưa có giá"') +
          '</div>' +
          '<div class="quote-btn-row">' +
            '<button type="button" class="btn btn-primary" id="mgSaveMaterial">Lưu vật tư</button>' +
            '<button type="button" class="btn btn-secondary" id="mgCancelAddMaterial">Huỷ</button>' +
          '</div></div>'
      : '';
    host.innerHTML =
      '<div class="tool-card"><div class="mg-card-head"><h3 class="tool-heading-icon"><span>Vật tư đã nhớ</span></h3>' +
        '<button type="button" class="btn btn-primary mg-add-btn" id="mgToggleAddMaterial" aria-expanded="' +
          (showAddMaterial ? 'true' : 'false') + '">' + window.hvacIcon('plus') +
          (showAddMaterial ? ' Đóng' : ' Thêm vật tư') + '</button></div>' +
        '<div class="form-group"><input id="mgCatalogSearch" class="form-control" value="' + esc(catalogSearch) +
        '" placeholder="Tìm vật tư (không cần dấu, VD: aqua)" autocomplete="off" /></div>' +
        addPanel +
        (catalogList || '<div class="quote-empty">Chưa có vật tư nào được nhớ. Bấm + Thêm vật tư ở trên, hoặc lưu/xuất một báo giá, vật tư sẽ tự được ghi nhớ kèm giá.</div>') +
        '</div>';
    bindMaterialEvents(host);
  }

  function preservingScroll(renderFn, host) {
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    renderFn(host);
    window.scrollTo(0, y);
    if (window.requestAnimationFrame) window.requestAnimationFrame(() => window.scrollTo(0, y));
  }

  function bindCustomerEvents(host) {
    if (window.HVAC_ADDRESS) {
      window.HVAC_ADDRESS.bind('mgCustAddress', toastFn);
      window.HVAC_ADDRESS.bind('mgEditCustAddress', toastFn);
    }
    const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
    const rerender = () => preservingScroll(renderCustomers, host);
    on('mgCustSearch', 'input', e => {
      custSearch = e.target.value;
      rerender();
      const el = document.getElementById('mgCustSearch');
      if (el) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); }
    });
    on('mgToggleAddCustomer', 'click', () => {
      showAddCustomer = !showAddCustomer;
      rerender();
      if (showAddCustomer) {
        const el = document.getElementById('mgCustName');
        if (el) el.focus({ preventScroll: true });
      }
    });
    on('mgCancelAddCustomer', 'click', () => { showAddCustomer = false; rerender(); });
    on('mgSaveCustomer', 'click', () => {
      const cust = { name: val('mgCustName'), phone: val('mgCustPhone'),
        address: val('mgCustAddress'), note: val('mgCustNote') };
      if (!customerKey(cust)) { toastFn('Hãy điền tên hoặc SĐT khách trước'); return; }
      if (!saveJSON(CUSTOMER_KEY, upsertCustomer(savedCustomers(), cust, Date.now(), null))) return;
      showAddCustomer = false;
      rerender();
      toastFn('Đã nhớ khách ' + (cust.name || cust.phone));
      vibrateFn();
    });
    on('mgSaveEditCustomer', 'click', () => {
      const cust = { name: val('mgEditCustName'), phone: val('mgEditCustPhone'),
        address: val('mgEditCustAddress'), note: val('mgEditCustNote') };
      if (!customerKey(cust)) { toastFn('Hãy điền tên hoặc SĐT khách trước'); return; }
      if (!saveJSON(CUSTOMER_KEY, upsertCustomer(savedCustomers(), cust, Date.now(), manageCustomerId))) return;
      manageCustomerId = null;
      rerender();
      toastFn('Đã cập nhật khách ' + (cust.name || cust.phone));
      vibrateFn();
    });
    on('mgCancelEditCustomer', 'click', () => { manageCustomerId = null; rerender(); });
    host.querySelectorAll('.mg-cust-edit').forEach(btn => btn.addEventListener('click', () => {
      // Bấm Sửa: bảng sửa mở ngay dưới dòng khách; bấm lại để đóng.
      manageCustomerId = manageCustomerId === btn.dataset.id ? null : btn.dataset.id;
      rerender();
      const panel = document.getElementById('mgCustEditPanel');
      if (panel) {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const el = document.getElementById('mgEditCustName');
        if (el) el.focus({ preventScroll: true });
      }
    }));
    host.querySelectorAll('.mg-cust-del').forEach(btn => btn.addEventListener('click', async () => {
      const c = savedCustomers().find(x => x.id === btn.dataset.id);
      const who = (c && (c.name || c.phone)) || 'khách này';
      if (!await appConfirm('Xoá khách "' + who + '" khỏi danh bạ đã nhớ?', { danger: true })) return;
      if (!saveJSON(CUSTOMER_KEY, savedCustomers().filter(x => x.id !== btn.dataset.id))) return;
      if (manageCustomerId === btn.dataset.id) manageCustomerId = null;
      if (editingCustomerId === btn.dataset.id) editingCustomerId = null;
      rerender();
      toastFn('Đã xoá khách khỏi danh sách đã nhớ');
    }));
    host.querySelectorAll('.mg-cust-dir').forEach(btn => btn.addEventListener('click', () => {
      const c = savedCustomers().find(x => x.id === btn.dataset.id);
      if (window.HVAC_ADDRESS) window.HVAC_ADDRESS.openDirections(c ? c.address : '', toastFn);
    }));
    host.querySelectorAll('.mg-cust-map').forEach(btn => btn.addEventListener('click', () => {
      if (window.HVAC_ADDRESS) window.HVAC_ADDRESS.openMaps(btn.dataset.address, toastFn);
    }));
    host.querySelectorAll('.mg-cust-nophone').forEach(btn => btn.addEventListener('click', () => {
      toastFn('Khách chưa có SĐT — bấm Sửa để điền số nhé');
    }));
    host.querySelectorAll('.mg-cust-quote').forEach(btn => btn.addEventListener('click', () => {
      const c = savedCustomers().find(x => x.id === btn.dataset.id);
      if (!c) return;
      if (!current) current = blankQuote();
      current.customer = { name: c.name, phone: c.phone, address: c.address, note: c.note };
      editingCustomerId = c.id;
      renderQuoteTool();
      if (openQuoteFn) openQuoteFn();
      toastFn('Đã điền khách ' + (c.name || c.phone) + ' vào báo giá');
    }));
  }

  function bindMaterialEvents(host) {
    const rerender = () => preservingScroll(renderMaterials, host);
    const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    const search = document.getElementById('mgCatalogSearch');
    if (search) search.addEventListener('input', e => {
      catalogSearch = e.target.value;
      rerender();
      const el = document.getElementById('mgCatalogSearch');
      if (el) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); }
    });
    function saveMaterial(entry, key, wasSeed) {
      if (!normalizeName(entry.name)) { toastFn('Hãy điền tên vật tư trước'); return false; }
      const res = saveCatalogEntry(savedCatalog(), entry, key, Date.now());
      if (!saveJSON(CATALOG_KEY, res.list)) return false; // giữ form đang nhập
      if (entry.price > 0) rememberPrices([entry]);
      manageMaterialKey = null;
      manageMaterialSeed = false;
      if (!key) showAddMaterial = false; // lưu từ form thêm -> đóng panel
      rerender();
      toastFn(res.merged
        ? 'Đã gộp vào vật tư đã nhớ: ' + entry.name
        : (wasSeed ? 'Đã thêm ' + entry.name + ' vào vật tư đã nhớ'
          : 'Đã lưu vật tư ' + entry.name));
      vibrateFn();
      return true;
    }
    const toggleAddBtn = document.getElementById('mgToggleAddMaterial');
    if (toggleAddBtn) toggleAddBtn.addEventListener('click', () => {
      showAddMaterial = !showAddMaterial;
      rerender();
      if (showAddMaterial) {
        const el = document.getElementById('mgMatName');
        if (el) el.focus({ preventScroll: true });
      }
    });
    const cancelAddBtn = document.getElementById('mgCancelAddMaterial');
    if (cancelAddBtn) cancelAddBtn.addEventListener('click', () => {
      showAddMaterial = false;
      rerender();
    });
    const addBtn = document.getElementById('mgSaveMaterial');
    if (addBtn) addBtn.addEventListener('click', () => {
      saveMaterial({ name: val('mgMatName'), unit: val('mgMatUnit'),
        price: parseMoney(val('mgMatPrice')) }, null, false);
    });
    const saveEditBtn = document.getElementById('mgSaveEditMaterial');
    if (saveEditBtn) saveEditBtn.addEventListener('click', () => {
      saveMaterial({ name: val('mgEditMatName'), unit: val('mgEditMatUnit'),
        price: parseMoney(val('mgEditMatPrice')) }, manageMaterialKey, manageMaterialSeed);
    });
    const cancelBtn = document.getElementById('mgCancelEditMaterial');
    if (cancelBtn) cancelBtn.addEventListener('click', () => {
      manageMaterialKey = null;
      manageMaterialSeed = false;
      rerender();
    });
    host.querySelectorAll('.qcat-edit').forEach(btn => btn.addEventListener('click', () => {
      // Bấm Sửa: bảng sửa mở ngay dưới dòng vật tư; bấm lại để đóng.
      const same = manageMaterialKey
        && normalizeName(manageMaterialKey) === normalizeName(btn.dataset.name);
      manageMaterialKey = same ? null : btn.dataset.name;
      manageMaterialSeed = same ? false : btn.dataset.seed === '1';
      rerender();
      const panel = document.getElementById('mgMatEditPanel');
      if (panel) {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const el = document.getElementById('mgEditMatName');
        if (el) el.focus({ preventScroll: true });
      }
    }));
    host.querySelectorAll('.qcat-del').forEach(btn => btn.addEventListener('click', async () => {
      if (!await appConfirm('Xoá vật tư "' + btn.dataset.name + '" khỏi danh mục đã nhớ?',
        { danger: true })) return;
      if (!saveJSON(CATALOG_KEY, savedCatalog()
        .filter(x => normalizeName(x.name) !== normalizeName(btn.dataset.name)))) return;
      if (manageMaterialKey
        && normalizeName(manageMaterialKey) === normalizeName(btn.dataset.name)) {
        manageMaterialKey = null;
        manageMaterialSeed = false;
      }
      rerender();
      toastFn('Đã xoá vật tư khỏi danh mục đã nhớ');
    }));
    host.querySelectorAll('.qcat-price').forEach(inp => inp.addEventListener('change', () => {
      const price = parseMoney(inp.value);
      if (!saveJSON(CATALOG_KEY, upsertCatalogItem(savedCatalog(),
        { name: inp.dataset.name, price }, Date.now(), false))) return;
      rememberPrices([{ name: inp.dataset.name, price }]);
      rerender();
      toastFn('Đã cập nhật giá đã nhớ cho ' + inp.dataset.name);
    }));
  }

  function initQuoteTool(opts) {
    if (opts && opts.showToast) toastFn = opts.showToast;
    if (opts && opts.nativeVibrate) vibrateFn = opts.nativeVibrate;
    if (opts && opts.openManage) openManageFn = opts.openManage;
    if (opts && opts.openQuote) openQuoteFn = opts.openQuote;
    if (!document.getElementById('tool-quote')) return;
    current = blankQuote();
    renderQuoteTool();
  }

  // Sao lưu / phục hồi chung với dữ liệu app
  function getBackupData() {
    return { stores: storeData(), prices: priceMemory(), quotes: savedQuotes(), customers: savedCustomers(), catalog: savedCatalog() };
  }
  function applyBackupData(data, mode) {
    if (!data || typeof data !== 'object') return false;
    const entries = [];
    if (mode === 'replace') {
      if (data.stores) entries.push([STORE_KEY, data.stores]);
      if (data.prices) entries.push([PRICE_KEY, data.prices]);
      if (Array.isArray(data.quotes)) entries.push([QUOTES_KEY, data.quotes]);
      if (Array.isArray(data.customers)) entries.push([CUSTOMER_KEY, mergeCustomers([], data.customers)]);
      if (Array.isArray(data.catalog)) entries.push([CATALOG_KEY, mergeCatalog([], data.catalog)]);
    } else {
      if (data.stores && Array.isArray(data.stores.profiles)) {
        const sd = storeData();
        const ids = new Set(sd.profiles.map(p => p.id));
        data.stores.profiles.forEach(p => { if (p && p.id && !ids.has(p.id)) sd.profiles.push(p); });
        if (!sd.defaultId && data.stores.defaultId) sd.defaultId = data.stores.defaultId;
        entries.push([STORE_KEY, sd]);
      }
      if (data.prices) entries.push([PRICE_KEY, { ...data.prices, ...priceMemory() }]);
      if (Array.isArray(data.quotes)) {
        const existing = savedQuotes();
        const ids = new Set(existing.map(x => x.id));
        entries.push([QUOTES_KEY, existing.concat(data.quotes.filter(x => x && !ids.has(x.id)))]);
      }
      if (Array.isArray(data.customers)) {
        entries.push([CUSTOMER_KEY, mergeCustomers(savedCustomers(), data.customers)]);
      }
      if (Array.isArray(data.catalog)) {
        entries.push([CATALOG_KEY, mergeCatalog(savedCatalog(), data.catalog)]);
      }
    }
    const store = (typeof window !== 'undefined' && window.HvacStorage) ||
      (typeof globalThis !== 'undefined' && globalThis.HvacStorage);
    const ok = store && store.saveMany
      ? store.saveMany(entries)
      : entries.every(([k, v]) => saveJSON(k, v));
    if (!ok) return false; // app.js quay lui toàn bộ, không khôi phục một phần
    current = blankQuote();
    editingQuoteId = null;
    editingCustomerId = null;
    renderQuoteTool();
    return true;
  }

  return {
    PRESET_ITEMS, parseMoney, parseQty, formatVND, formatNum, normalizeName,
    calcTotals, warrantyText, quoteFilename, formatDateVi,
    buildXlsx, buildPdf, buildPdfFromJpegs, crc32, zipStore,
    buildJobXlsx, buildJobPdf, jobFilename, jobWarrantyLine, jobMaintenanceLine, exportJobReceipt,
    normalizePhone, customerKey, upsertCustomer, mergeCustomers,
    deriveCustomersFromQuotes, searchCustomers,
    seedCatalog, sanitizeCatalogItem, upsertCatalogItem, saveCatalogEntry, rememberCatalogItems,
    mergeCatalog, deriveCatalog, searchCatalog,
    initQuoteTool, renderCustomers, renderMaterials, renderStoreSettings,
    savedQuotesCount, savedQuotesCardHtml, bindSavedQuotesEvents,
    defaultStoreName, defaultStoreProfile, saveDefaultStore, getBackupData, applyBackupData,
    refresh: () => { if (current) renderQuoteTool(); },
    QUOTE_TYPES, quoteTypeOf, quoteTypeLabel, quoteTitle, presetItemsFor, itemsAreUntouchedPresets,
    resolveQuoteStore
  };
});
