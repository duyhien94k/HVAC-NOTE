/* Custom select: thay menu mặc định của Android bằng menu theo giao diện app.
   <select> thật vẫn nằm trong DOM (ẩn) làm nguồn dữ liệu: value, sự kiện
   change/input, gán value bằng code và thay đổi danh sách option đều hoạt động. */
(function () {
  'use strict';
  var CHEVRON = '<svg class="cs-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var CHECK = '<svg class="cs-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  var openState = null; // { select, trigger, panel }

  function selectedLabel(select) {
    var opt = select.options[select.selectedIndex];
    return opt ? opt.textContent.trim() : '';
  }

  function syncTrigger(select) {
    var trigger = select._csTrigger;
    if (!trigger) return;
    trigger.querySelector('.cs-label').textContent = selectedLabel(select);
    trigger.disabled = !!select.disabled;
    trigger.setAttribute('aria-disabled', select.disabled ? 'true' : 'false');
  }

  function closePanel(refocus) {
    if (!openState) return;
    var state = openState;
    openState = null;
    state.panel.remove();
    state.trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onDocPointerDown, true);
    document.removeEventListener('keydown', onDocKeydown, true);
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('scroll', onViewportScroll, true);
    if (refocus) state.trigger.focus();
  }

  function onDocPointerDown(e) {
    if (!openState) return;
    if (openState.panel.contains(e.target) || openState.trigger.contains(e.target)) return;
    closePanel(false);
  }
  function onDocKeydown(e) {
    if (e.key === 'Escape') { e.preventDefault(); closePanel(true); }
  }
  function onViewportChange() { closePanel(false); }
  function onViewportScroll(e) {
    if (openState && openState.panel.contains(e.target)) return; // cuộn trong menu
    closePanel(false);
  }

  function choose(select, index) {
    var opt = select.options[index];
    if (!opt || opt.disabled) return;
    var changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    syncTrigger(select);
    closePanel(true);
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function openPanel(select) {
    if (select.disabled) return;
    if (openState && openState.select === select) { closePanel(false); return; }
    closePanel(false);
    syncTrigger(select);
    var trigger = select._csTrigger;
    var panel = document.createElement('div');
    panel.className = 'cs-panel';
    panel.setAttribute('role', 'listbox');
    Array.prototype.forEach.call(select.options, function (opt, i) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'cs-option' + (i === select.selectedIndex ? ' cs-selected' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', i === select.selectedIndex ? 'true' : 'false');
      row.disabled = !!opt.disabled;
      var label = document.createElement('span');
      label.className = 'cs-opt-label';
      label.textContent = opt.textContent.trim();
      row.appendChild(label);
      row.insertAdjacentHTML('beforeend', CHECK);
      row.addEventListener('click', function () { choose(select, i); });
      panel.appendChild(row);
    });
    document.body.appendChild(panel);

    // Vị trí: dưới nút bấm, lật lên trên nếu thiếu chỗ, kẹp trong màn hình.
    var rect = trigger.getBoundingClientRect();
    var vw = window.innerWidth, vh = window.innerHeight, margin = 8, gap = 6;
    var width = Math.min(Math.max(rect.width, 220), vw - margin * 2);
    var left = Math.min(Math.max(rect.left, margin), vw - width - margin);
    var spaceBelow = vh - rect.bottom - gap - margin;
    var spaceAbove = rect.top - gap - margin;
    var maxH = Math.min(320, Math.max(spaceBelow, spaceAbove));
    panel.style.width = width + 'px';
    panel.style.left = left + 'px';
    panel.style.maxHeight = Math.max(maxH, 120) + 'px';
    var panelH = Math.min(panel.scrollHeight, Math.max(maxH, 120));
    if (spaceBelow >= panelH || spaceBelow >= spaceAbove) {
      panel.style.top = (rect.bottom + gap) + 'px';
    } else {
      panel.style.top = Math.max(margin, rect.top - gap - panelH) + 'px';
    }
    var sel = panel.querySelector('.cs-selected');
    if (sel) sel.scrollIntoView({ block: 'center' });

    trigger.setAttribute('aria-expanded', 'true');
    openState = { select: select, trigger: trigger, panel: panel };
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeydown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportScroll, true);
  }

  function enhance(select) {
    if (!select || select._csTrigger || select.multiple || select.size > 1) return;
    var wrap = document.createElement('span');
    wrap.className = 'cs-wrap';
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('cs-native');
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;

    var trigger = document.createElement('button');
    trigger.type = 'button';
    // Giữ nguyên class của select (form-control...) để nút trông giống hệt ô cũ.
    trigger.className = (select.className.replace(/\bcs-native\b/g, '').trim() + ' cs-trigger').trim();
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    var lbl = document.createElement('span');
    lbl.className = 'cs-label';
    trigger.appendChild(lbl);
    trigger.insertAdjacentHTML('beforeend', CHEVRON);
    wrap.appendChild(trigger);
    select._csTrigger = trigger;
    syncTrigger(select);

    trigger.addEventListener('click', function () { openPanel(select); });
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openPanel(select); }
    });
    select.addEventListener('change', function () { syncTrigger(select); });

    // Gán value/selectedIndex bằng code (vd mở form sửa mẹo, báo giá) -> đồng bộ nhãn.
    ['value', 'selectedIndex'].forEach(function (prop) {
      var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
      if (!desc || !desc.set) return;
      try {
        Object.defineProperty(select, prop, {
          configurable: true,
          get: function () { return desc.get.call(select); },
          set: function (v) { desc.set.call(select, v); syncTrigger(select); }
        });
      } catch (e) { /* giữ nguyên hành vi gốc nếu không chặn được */ }
    });

    // Option bị dựng lại / disabled thay đổi -> đồng bộ nhãn.
    new MutationObserver(function () { syncTrigger(select); })
      .observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected', 'label'] });
  }

  function init(root) {
    (root || document).querySelectorAll('select').forEach(enhance);
  }

  // Select được tạo sau (vd báo giá render lại) cũng được nâng cấp tự động.
  new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
      m.addedNodes.forEach(function (node) {
        if (node.nodeType !== 1) return;
        if (node.tagName === 'SELECT') enhance(node);
        else if (node.querySelectorAll) init(node);
      });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  window.HvacCustomSelect = { init: init, enhance: enhance, close: function () { closePanel(false); } };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(); });
  } else {
    init();
  }
})();
