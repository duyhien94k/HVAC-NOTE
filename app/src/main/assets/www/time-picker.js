/**
 * Sổ Tay HVAC - bộ chọn giờ theo giao diện app, thay đồng hồ mặc định
 * của hệ thống (Lily 2026-12-22: "đồng hồ xấu"). Hai cột cuộn Giờ/Phút
 * 24h, nút Xoá (trống = cả ngày) / Huỷ / Đặt.
 * Dùng: appTimePicker('08:30').then(v => ...) — v là 'HH:mm' khi Đặt,
 * '' khi Xoá, null khi Huỷ/chạm nền/Escape.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.HVAC_TIME_PICKER = api;
    root.appTimePicker = api.pick;
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const ITEM_H = 44;

  function pad(n) { return String(n).padStart(2, '0'); }

  // Chuẩn hoá giờ đầu vào: 'HH:mm' hợp lệ giữ nguyên, trống/sai thì lấy
  // giờ hiện tại làm điểm bắt đầu cuộn.
  function normalizeTime(v, now) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(v || '').trim());
    if (m) return { hour: +m[1], minute: +m[2] };
    const d = now ? new Date(now) : new Date();
    return { hour: d.getHours(), minute: d.getMinutes() };
  }

  function formatTime(hour, minute) { return pad(hour) + ':' + pad(minute); }

  let openState = null;

  function buildColumn(max, label) {
    let items = '';
    for (let i = 0; i <= max; i++) {
      items += '<button type="button" class="app-time-item" data-v="' + i +
        '" tabindex="-1">' + pad(i) + '</button>';
    }
    return '<div class="app-time-col-wrap">' +
      '<div class="app-time-col-label">' + label + '</div>' +
      '<div class="app-time-col" role="listbox" aria-label="' + label + '">' +
      '<div class="app-time-col-pad"></div>' + items +
      '<div class="app-time-col-pad"></div></div></div>';
  }

  function pick(current) {
    if (typeof document === 'undefined' || !document.body) {
      return Promise.resolve(null);
    }
    if (openState) return openState.promise;
    const start = normalizeTime(current);
    let hour = start.hour;
    let minute = start.minute;

    const overlay = document.createElement('div');
    overlay.className = 'app-time-overlay';
    overlay.innerHTML =
      '<div class="app-time-box" role="dialog" aria-modal="true" aria-label="Giờ hẹn">' +
        '<div class="app-time-title">Giờ hẹn</div>' +
        '<div class="app-time-display"></div>' +
        '<div class="app-time-cols">' +
          buildColumn(23, 'Giờ') +
          '<div class="app-time-sep">:</div>' +
          buildColumn(59, 'Phút') +
          '<div class="app-time-band"></div>' +
        '</div>' +
        '<div class="app-time-hint">Trống = cả ngày</div>' +
        '<div class="app-time-actions">' +
          '<button type="button" class="btn btn-secondary app-time-clear">Xoá</button>' +
          '<button type="button" class="btn btn-secondary app-time-cancel">Huỷ</button>' +
          '<button type="button" class="btn btn-primary app-time-ok">Đặt</button>' +
        '</div>' +
      '</div>';

    const display = overlay.querySelector('.app-time-display');
    const cols = overlay.querySelectorAll('.app-time-col');
    const prevFocus = document.activeElement;
    let resolveFn;
    const promise = new Promise(resolve => { resolveFn = resolve; });
    openState = { promise };

    function refresh() {
      display.textContent = formatTime(hour, minute);
      cols.forEach((col, ci) => {
        const sel = ci === 0 ? hour : minute;
        col.querySelectorAll('.app-time-item').forEach(it => {
          it.classList.toggle('selected', +it.dataset.v === sel);
        });
      });
    }

    function finish(result) {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      openState = null;
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
      }
      resolveFn(result);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(null); }
    }

    cols.forEach((col, ci) => {
      const max = ci === 0 ? 23 : 59;
      let ticking = false;
      col.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const idx = Math.max(0, Math.min(max, Math.round(col.scrollTop / ITEM_H)));
          if (ci === 0) hour = idx; else minute = idx;
          refresh();
        });
      }, { passive: true });
      col.querySelectorAll('.app-time-item').forEach(it => {
        it.addEventListener('click', () => {
          col.scrollTo({ top: (+it.dataset.v) * ITEM_H, behavior: 'smooth' });
        });
      });
    });

    overlay.querySelector('.app-time-clear')
      .addEventListener('click', () => finish(''));
    overlay.querySelector('.app-time-cancel')
      .addEventListener('click', () => finish(null));
    overlay.querySelector('.app-time-ok')
      .addEventListener('click', () => finish(formatTime(hour, minute)));
    overlay.addEventListener('click', e => {
      if (e.target === overlay) finish(null);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    // Đặt vị trí cuộn ban đầu đúng giờ đang chọn (không animation).
    cols[0].scrollTop = hour * ITEM_H;
    cols[1].scrollTop = minute * ITEM_H;
    refresh();
    overlay.querySelector('.app-time-ok').focus({ preventScroll: true });
    return promise;
  }

  return { pick, normalizeTime, formatTime };
});
