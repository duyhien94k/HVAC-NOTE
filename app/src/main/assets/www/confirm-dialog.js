/**
 * Sổ Tay HVAC - hộp thoại xác nhận theo giao diện app, thay hộp thoại
 * mặc định của WebView ("Trang tại file:// cho biết" xám, lạc giao diện).
 * Dùng: appConfirm('Xoá vật tư này?', { danger: true, confirmText: 'Xoá' })
 *   .then(ok => { if (ok) ... });
 * hoặc await appConfirm({ title, message, confirmText, cancelText, danger }).
 * Chạm nền mờ / phím Escape / nút Huỷ đều trả về false.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.HVAC_CONFIRM = api;
    root.appConfirm = api.ask;
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // Chuẩn hoá tham số: nhận chuỗi (nội dung) hoặc object tuỳ chọn.
  function normalizeOpts(input, extra) {
    const o = (typeof input === 'string')
      ? Object.assign({}, extra || {}, { message: input })
      : Object.assign({}, input || {});
    return {
      title: String(o.title || (o.danger ? 'Xác nhận xoá' : 'Xác nhận')),
      message: String(o.message || ''),
      confirmText: String(o.confirmText || (o.danger ? 'Xoá' : 'Đồng ý')),
      cancelText: String(o.cancelText || 'Huỷ'),
      danger: !!o.danger
    };
  }

  let openState = null; // { resolve } khi hộp thoại đang mở
  const queue = [];

  function buildDialog(opts) {
    const overlay = document.createElement('div');
    overlay.className = 'app-confirm-overlay';
    overlay.innerHTML =
      '<div class="app-confirm-box" role="alertdialog" aria-modal="true" aria-label="">' +
        '<div class="app-confirm-title"></div>' +
        '<div class="app-confirm-message"></div>' +
        '<div class="app-confirm-actions">' +
          '<button type="button" class="btn btn-secondary app-confirm-cancel"></button>' +
          '<button type="button" class="btn app-confirm-ok"></button>' +
        '</div>' +
      '</div>';
    const box = overlay.querySelector('.app-confirm-box');
    box.setAttribute('aria-label', opts.title);
    overlay.querySelector('.app-confirm-title').textContent = opts.title;
    overlay.querySelector('.app-confirm-message').textContent = opts.message;
    const cancelBtn = overlay.querySelector('.app-confirm-cancel');
    const okBtn = overlay.querySelector('.app-confirm-ok');
    cancelBtn.textContent = opts.cancelText;
    okBtn.textContent = opts.confirmText;
    okBtn.classList.add(opts.danger ? 'btn-danger' : 'btn-primary');
    return { overlay, cancelBtn, okBtn };
  }

  function showNext() {
    if (openState || !queue.length) return;
    const item = queue.shift();
    const opts = item.opts;
    const parts = buildDialog(opts);
    const prevFocus = document.activeElement;
    openState = item;

    function finish(result) {
      document.removeEventListener('keydown', onKey, true);
      parts.overlay.remove();
      openState = null;
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
      }
      item.resolve(result);
      showNext();
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
    }
    parts.cancelBtn.addEventListener('click', () => finish(false));
    parts.okBtn.addEventListener('click', () => finish(true));
    parts.overlay.addEventListener('click', e => {
      if (e.target === parts.overlay) finish(false);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(parts.overlay);
    // Hành động nguy hiểm: đặt focus vào Huỷ để tránh bấm nhầm Enter.
    (opts.danger ? parts.cancelBtn : parts.okBtn).focus({ preventScroll: true });
  }

  function ask(input, extra) {
    const opts = normalizeOpts(input, extra);
    if (typeof document === 'undefined' || !document.body) {
      return Promise.resolve(false);
    }
    return new Promise(resolve => {
      queue.push({ opts, resolve });
      showNext();
    });
  }

  return { ask, normalizeOpts };
});
