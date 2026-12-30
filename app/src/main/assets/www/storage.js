/**
 * Sổ Tay HVAC - lớp lưu trữ localStorage dùng chung cho app.js / jobs.js /
 * quote.js. Nạp TRƯỚC ba file đó trong index.html.
 *
 * saveJSON() trả true/false thay vì nuốt lỗi: khi bộ nhớ đầy
 * (QuotaExceededError) hoặc lỗi ghi khác, người dùng được báo bằng tiếng
 * Việt qua handler do app.js đăng ký (toast) hoặc CustomEvent
 * 'hvac-storage-error' nếu chưa có handler. Luồng lưu quan trọng phải
 * kiểm tra giá trị trả về và không báo "đã lưu" khi trả false.
 *
 * Node test: require() được (module.exports), backend giả lập truyền qua
 * createStorage(fakeLocalStorage) hoặc options.storage khi gọi saveJSON.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HvacStorage = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null),
function (root) {
  'use strict';

  const EVENT_NAME = 'hvac-storage-error';

  const QUOTA_MESSAGE =
    'Bộ nhớ máy đã đầy nên chưa lưu được dữ liệu. Hãy xoá bớt dữ liệu cũ ' +
    'hoặc xuất bản sao lưu rồi thử lại — dữ liệu đang nhập vẫn còn trên màn hình.';
  const GENERIC_MESSAGE =
    'Không lưu được dữ liệu vào máy. Dữ liệu đang nhập vẫn còn trên màn ' +
    'hình, hãy thử lưu lại.';

  function isQuotaError(err) {
    if (!err) return false;
    // Chuẩn hiện tại: name 'QuotaExceededError' (code 22). Firefox cũ dùng
    // 'NS_ERROR_DOM_QUOTA_REACHED' (code 1014).
    return err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 || err.code === 1014;
  }

  function messageForError(err) {
    return isQuotaError(err) ? QUOTA_MESSAGE : GENERIC_MESSAGE;
  }

  function defaultBackend() {
    try {
      if (root && root.localStorage) return root.localStorage;
    } catch (_) { /* truy cập localStorage có thể ném ở một số WebView */ }
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
    } catch (_) { /* bỏ qua */ }
    return null;
  }

  function createStorage(backend, opts) {
    let errorHandler = (opts && typeof opts.onError === 'function') ? opts.onError : null;
    let lastError = null;

    function resolveBackend(options) {
      if (options && options.storage) return options.storage;
      if (backend) return backend;
      return defaultBackend();
    }

    function notify(detail, options) {
      if (options && options.silent) return;
      const handler = (options && typeof options.onError === 'function')
        ? options.onError : errorHandler;
      if (handler) {
        try { handler(detail); } catch (_) { /* handler lỗi không được phá luồng lưu */ }
        return;
      }
      // Chưa có handler (vd jobs/quote lưu trước khi app.js kịp đăng ký):
      // phát CustomEvent để app.js lắng nghe và hiện toast.
      try {
        if (root && typeof root.dispatchEvent === 'function' &&
            typeof CustomEvent === 'function') {
          root.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
        }
      } catch (_) { /* môi trường không có event thì thôi */ }
    }

    function fail(key, err, options) {
      const detail = {
        key: key,
        quota: isQuotaError(err),
        errorName: (err && err.name) || 'Error',
        message: messageForError(err)
      };
      lastError = detail;
      notify(detail, options);
      return false;
    }

    function loadJSON(key, fallback, options) {
      try {
        const store = resolveBackend(options);
        if (!store) return fallback;
        const raw = store.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    }

    function saveJSON(key, value, options) {
      let text;
      try {
        text = JSON.stringify(value);
      } catch (err) {
        return fail(key, err, options);
      }
      if (typeof text !== 'string') {
        return fail(key, new Error('Giá trị không chuyển được thành JSON'), options);
      }
      try {
        const store = resolveBackend(options);
        if (!store) throw new Error('localStorage không khả dụng');
        store.setItem(key, text);
      } catch (err) {
        return fail(key, err, options);
      }
      lastError = null;
      return true;
    }

    // Ghi nhiều khoá như một khối: một khoá lỗi thì khôi phục nguyên trạng
    // các khoá đã ghi (best-effort) để không khôi phục backup một phần.
    // entries: [[key, value], ...]. Trả true chỉ khi mọi khoá ghi xong.
    function saveMany(entries, options) {
      const store = resolveBackend(options);
      if (!store) return fail(entries && entries[0] ? entries[0][0] : '', new Error('localStorage không khả dụng'), options);
      const before = snapshot((entries || []).map(e => e[0]), options);
      for (const [key, value] of entries || []) {
        if (!saveJSON(key, value, Object.assign({}, options, { silent: true }))) {
          restoreSnapshot(before, options);
          // Báo lỗi một lần duy nhất cho cả khối (saveJSON ở trên đã silent).
          notify(lastError || {
            key, quota: false, errorName: 'Error', message: GENERIC_MESSAGE
          }, options);
          return false;
        }
      }
      return true;
    }

    // Chụp giá trị thô hiện tại của các khoá (null = chưa có khoá).
    function snapshot(keys, options) {
      const store = resolveBackend(options);
      const snap = {};
      (keys || []).forEach(key => {
        try { snap[key] = store ? store.getItem(key) : null; }
        catch (_) { snap[key] = null; }
      });
      return snap;
    }

    // Khôi phục snapshot: khoá nào trước đó không có thì xoá, còn lại ghi
    // lại giá trị thô cũ. Best-effort, không báo lỗi ồn ào (silent).
    function restoreSnapshot(snap, options) {
      const store = resolveBackend(options);
      if (!store || !snap) return false;
      let ok = true;
      Object.keys(snap).forEach(key => {
        try {
          if (snap[key] == null) store.removeItem(key);
          else store.setItem(key, snap[key]);
        } catch (_) { ok = false; }
      });
      return ok;
    }

    return {
      loadJSON,
      saveJSON,
      saveMany,
      snapshot,
      restoreSnapshot,
      setErrorHandler(fn) { errorHandler = typeof fn === 'function' ? fn : null; },
      getLastError() { return lastError; }
    };
  }

  const shared = createStorage(null);

  return {
    EVENT_NAME,
    QUOTA_MESSAGE,
    GENERIC_MESSAGE,
    isQuotaError,
    messageForError,
    createStorage,
    loadJSON: shared.loadJSON,
    saveJSON: shared.saveJSON,
    saveMany: shared.saveMany,
    snapshot: shared.snapshot,
    restoreSnapshot: shared.restoreSnapshot,
    setErrorHandler: shared.setErrorHandler,
    getLastError: shared.getLastError
  };
});
