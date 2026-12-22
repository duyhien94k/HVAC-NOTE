/**
 * Sổ Tay HVAC - nút Định vị / Bản đồ cho ô địa chỉ (Công việc, Báo giá).
 * Định vị dùng navigator.geolocation (WebView native đã cấp quyền qua
 * onGeolocationPermissionsShowPrompt); Bản đồ mở Google Maps ở app/trình
 * duyệt ngoài. Không có mạng vẫn dùng được định vị GPS, chỉ Bản đồ cần mạng.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HVAC_ADDRESS = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // Link tra cứu Google Maps cho một địa chỉ / toạ độ "lat,lng".
  function mapsUrl(address) {
    const q = String(address || '').trim();
    if (!q) return '';
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  }
  // Link chỉ đường Google Maps tới nhà khách; ưu tiên toạ độ "(lat,lng)"
  // đã lưu trong địa chỉ (chính xác hơn chữ), không có thì dùng địa chỉ chữ.
  function directionsUrl(address) {
    const a = String(address || '').trim();
    if (!a) return '';
    const m = a.match(/\((-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\)/);
    const dest = m ? m[1] + ',' + m[2] : a;
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(dest);
  }
  function formatCoords(lat, lng) {
    const f = n => (Math.round(Number(n) * 1e6) / 1e6).toFixed(6);
    return f(lat) + ',' + f(lng);
  }
  // Ghép toạ độ vào địa chỉ đã gõ (không ghi đè chữ của người dùng).
  function mergeCoords(address, coords) {
    const a = String(address || '').trim();
    if (!a) return coords;
    if (a.includes(coords)) return a;
    return a + ' (' + coords + ')';
  }
  function geoErrorText(err) {
    const code = err && err.code;
    if (code === 1) return 'Chưa cấp quyền vị trí — vào Cài đặt máy cho phép app dùng Vị trí rồi thử lại';
    if (code === 2) return 'Không xác định được vị trí (GPS yếu), thử ra chỗ thoáng hơn';
    if (code === 3) return 'Định vị quá lâu, thử lại nhé';
    return 'Không định vị được trên máy này';
  }

  function openMaps(address, toastFn) {
    const toast = toastFn || function () {};
    const url = mapsUrl(address);
    if (!url) { toast('Điền địa chỉ trước rồi bấm Bản đồ nhé'); return false; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      toast('Đang offline — Bản đồ cần mạng, địa chỉ vẫn lưu trong app');
      return false;
    }
    const bridge = typeof window !== 'undefined' && window.AndroidBridge;
    if (bridge && typeof bridge.openExternalUrl === 'function') {
      if (bridge.openExternalUrl(url)) return true;
    }
    if (typeof window !== 'undefined' && window.open) {
      window.open(url, '_blank');
      return true;
    }
    return false;
  }

  function openDirections(address, toastFn) {
    const toast = toastFn || function () {};
    const url = directionsUrl(address);
    if (!url) { toast('Khách chưa có địa chỉ — bấm Sửa để điền địa chỉ rồi tìm đường nhé'); return false; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      toast('Đang offline — Tìm đường cần mạng, địa chỉ vẫn lưu trong app');
      return false;
    }
    const bridge = typeof window !== 'undefined' && window.AndroidBridge;
    if (bridge && typeof bridge.openExternalUrl === 'function') {
      if (bridge.openExternalUrl(url)) return true;
    }
    if (typeof window !== 'undefined' && window.open) {
      window.open(url, '_blank');
      return true;
    }
    return false;
  }

  // HTML hai nút đặt dưới ô địa chỉ; bind() gắn sự kiện theo id ô nhập.
  function buttonsHtml() {
    return '<div class="addr-tools">' +
      '<button type="button" class="btn btn-secondary addr-geo">' + window.hvacIcon('pin') + ' Định vị</button>' +
      '<button type="button" class="btn btn-secondary addr-map">' + window.hvacIcon('map') + ' Bản đồ</button></div>';
  }

  function bind(inputId, toastFn, onChange) {
    const input = document.getElementById(inputId);
    if (!input || input._addrBound) return;
    const wrap = input.closest('.form-group') || input.parentElement;
    const geoBtn = wrap && wrap.querySelector('.addr-geo');
    const mapBtn = wrap && wrap.querySelector('.addr-map');
    if (!geoBtn && !mapBtn) return;
    input._addrBound = true;
    const toast = toastFn || function () {};
    if (mapBtn) mapBtn.addEventListener('click', () => openMaps(input.value, toast));
    if (geoBtn) geoBtn.addEventListener('click', () => {
      if (!navigator.geolocation) { toast('Máy này không hỗ trợ định vị'); return; }
      const old = geoBtn.textContent;
      geoBtn.disabled = true;
      geoBtn.textContent = 'Đang định vị...';
      navigator.geolocation.getCurrentPosition(pos => {
        geoBtn.disabled = false;
        geoBtn.textContent = old;
        const coords = formatCoords(pos.coords.latitude, pos.coords.longitude);
        input.value = mergeCoords(input.value, coords);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        if (onChange) onChange(input.value);
        toast('Đã lấy vị trí ' + coords + ' — bấm Bản đồ để xem đường đi');
      }, err => {
        geoBtn.disabled = false;
        geoBtn.textContent = old;
        toast(geoErrorText(err));
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }

  return { mapsUrl, directionsUrl, formatCoords, mergeCoords, geoErrorText, openMaps, openDirections, buttonsHtml, bind };
});
