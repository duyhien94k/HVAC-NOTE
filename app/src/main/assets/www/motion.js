/* Hiệu ứng mượt mà: gắn lớp .motion-enter khi chuyển màn/tab để thẻ/dòng
   xuất hiện so le, và sóng lan (ripple) khi chạm nút. Không đổi tính năng. */
(function () {
  'use strict';
  var reduced = false;
  try {
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) { /* WebView cũ: coi như bật hiệu ứng */ }
  if (reduced) return;

  function playEnter(el) {
    if (!el) return;
    el.classList.remove('motion-enter');
    void el.offsetWidth; /* reflow để animation chạy lại */
    el.classList.add('motion-enter');
    setTimeout(function () { el.classList.remove('motion-enter'); }, 650);
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var nav = t.closest('.nav-item[data-tab]');
    if (nav) {
      var tab = nav.getAttribute('data-tab');
      setTimeout(function () { playEnter(document.getElementById('tab-' + tab)); }, 0);
      return;
    }
    var tool = t.closest('.tool-tab-btn[data-tool]');
    if (tool) {
      var name = tool.getAttribute('data-tool');
      setTimeout(function () { playEnter(document.getElementById('tool-' + name)); }, 0);
      return;
    }
    if (t.closest('#notebookSubTabs .sub-tab-btn')) {
      setTimeout(function () { playEnter(document.getElementById('notebookList')); }, 0);
      return;
    }
    if (t.closest('#historySubTabs .sub-tab-btn')) {
      setTimeout(function () { playEnter(document.getElementById('tool-history')); }, 0);
    }
  }, true);

  /* Ripple: sóng sáng lan từ điểm chạm trên nút */
  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var btn = t.closest('.btn, .tool-tab-btn, .sub-tab-btn, .nav-item, .drawer-item, .chip' /* không ripple ô ngày lịch: overflow visible để badge không bị cắt */);
    if (!btn || btn.disabled) return;
    var rect = btn.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var ripple = document.createElement('span');
    ripple.className = 'motion-ripple';
    ripple.style.left = (e.clientX - rect.left) + 'px';
    ripple.style.top = (e.clientY - rect.top) + 'px';
    btn.appendChild(ripple);
    setTimeout(function () {
      if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
    }, 480);
  }, true);

  /* Thu gọn/mở ra mượt: panel vừa được chèn vào DOM (form thêm khách/vật tư,
     sửa inline, form công việc, panel lịch ngày) bung chiều cao + mờ dần
     bằng WAAPI rồi xoá style tạm — không để lại overflow/height cố định
     nên badge/nội dung không bị cắt. Hàng lọc hiện dần cũng vậy. */
  function expandIn(el) {
    if (!el || !el.animate || el.dataset.motionExpanded) return;
    el.dataset.motionExpanded = '1';
    var full = el.scrollHeight;
    if (!full) return;
    var prevOverflow = el.style.overflow;
    el.style.overflow = 'hidden';
    var anim = el.animate([
      { height: '0px', opacity: 0 },
      { height: full + 'px', opacity: 1 }
    ], { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    function done() {
      el.style.overflow = prevOverflow;
      delete el.dataset.motionExpanded; /* hàng lọc ẩn/hiện lại vẫn bung được */
    }
    anim.onfinish = done;
    anim.oncancel = done;
  }

  var EXPAND_SELECTOR = '.mg-inline-edit, .mg-add-panel, #jFormCard';
  if (window.MutationObserver) {
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (!node || node.nodeType !== 1) return;
          if (node.matches && node.matches(EXPAND_SELECTOR)) expandIn(node);
          if (node.querySelectorAll) {
            node.querySelectorAll(EXPAND_SELECTOR).forEach(expandIn);
          }
        });
        /* Hàng lọc bỏ lớp ẩn -> bung ra */
        if (m.type === 'attributes' && m.target.classList &&
            m.target.classList.contains('filter-row-enter')) {
          expandIn(m.target);
        }
      });
    });
    function observe() {
      observer.observe(document.body, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ['class']
      });
    }
    if (document.body) observe();
    else document.addEventListener('DOMContentLoaded', observe);
  }

  /* Mở app: trang chủ xuất hiện so le một lần */
  function init() { playEnter(document.getElementById('tab-home')); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
