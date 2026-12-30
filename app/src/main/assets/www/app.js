/**
 * Tra Cứu Mã Lỗi - Logic ứng dụng Android Hybrid/WebView (100% Offline)
 * Hỗ trợ Máy lạnh (HVAC + Đèn nháy), Máy giặt, Tủ lạnh & Công cụ điện lạnh
 */
(function () {
  'use strict';

  // ==================== STORAGE KEYS & STATE ====================
  const STORAGE_KEYS = {
    FAVORITES: 'hvac_favorites_v1',
    HISTORY: 'hvac_history_v1',
    NOTES: 'hvac_notes_v1',
    CUSTOM_CODES: 'hvac_custom_codes_v1',
    CUSTOM_BRANDS: 'hvac_custom_brands_v1',
    CUSTOM_DEVICES: 'hvac_custom_devices_v1',
    CUSTOM_SENSORS: 'hvac_custom_sensors_v1',
    CUSTOM_TIPS: 'hvac_custom_tips_v1',
    CHECKLIST: 'hvac_checklist_v1',
    THEME: 'hvac_theme_v1',
    UPDATE_DISMISSED_VER: 'hvac_update_dismissed_ver_v1',
    GAS_ORDER: 'hvac_gas_order_v1',
    GAS_SELECTED: 'hvac_gas_selected_v1'
  };

  const state = {
    activeTab: 'home',
    activeNotebookSub: 'favorites',
    activeTipCategory: 'all',
    tipQuery: '',
    openTipId: null,
    activeTool: 'pt',
    activeNtcTab: 'ac',
    selectedDevice: 'all', // 'all' | 'ac' | 'washer' | 'fridge' | custom device id
    selectedBrand: 'all',
    selectedSystem: 'all',
    selectedModel: 'all',
    blinkOnly: false,
    searchQuery: '',
    remoteQuery: '',
    remoteModel: 'all',
    remoteGuideOpen: false,
    selectedGasCategory: 'all',
    selectedGas: loadJSON(STORAGE_KEYS.GAS_SELECTED, 'R32'),
    gasOrder: loadJSON(STORAGE_KEYS.GAS_ORDER, []),
    gasSelectorOpen: false,
    ptPhase: 'dew',
    ptTemp: 7,
    currentDetailId: null,
    favorites: loadJSON(STORAGE_KEYS.FAVORITES, []),
    history: loadJSON(STORAGE_KEYS.HISTORY, []),
    notes: loadJSON(STORAGE_KEYS.NOTES, {}),
    customCodes: loadJSON(STORAGE_KEYS.CUSTOM_CODES, []),
    customBrands: loadJSON(STORAGE_KEYS.CUSTOM_BRANDS, []),
    customDevices: loadJSON(STORAGE_KEYS.CUSTOM_DEVICES, []),
    customSensors: loadJSON(STORAGE_KEYS.CUSTOM_SENSORS, []),
    customTips: loadJSON(STORAGE_KEYS.CUSTOM_TIPS, []),
    checklist: loadJSON(STORAGE_KEYS.CHECKLIST, {})
  };

  const BRAND_COLOR_PALETTE = [
    '#0EA5E9', '#005BAC', '#D91E2A', '#10B981', '#8B5CF6',
    '#F59E0B', '#EC4899', '#06B6D4', '#E11D48', '#14B8A6'
  ];
  const SVG_ICON_PATHS = window.HVAC_SVG_ICON_PATHS || {};
  const EMOJI_TO_ICON = window.HVAC_EMOJI_TO_ICON || {};

  function uiSvg(name, cls = 'ui-svg ui-svg-xs') {
    const key = SVG_ICON_PATHS[name] ? name : (EMOJI_TO_ICON[name] || 'wrench');
    return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${SVG_ICON_PATHS[key]}</svg>`;
  }

  function renderIcon(iconVal, cls = 'ui-svg ui-svg-xs') {
    return uiSvg(iconVal, cls);
  }

  const DEVICE_ICON_PALETTE = ['wrench', 'wind', 'fridge', 'washer', 'snowflake', 'basket', 'utensils', 'factory', 'thermometer', 'zap'];

  function getDeviceMap() {
    const map = { ...(window.DEVICE_TYPES || {}) };
    (state.customDevices || []).forEach(d => {
      if (d && d.id) map[d.id] = { label: d.label, icon: d.icon || 'wrench', color: d.color || '#06B6D4', isCustom: true };
    });
    return map;
  }

  function getDeviceList() {
    const map = getDeviceMap();
    return Object.keys(map).map(id => ({ id, ...map[id] }));
  }

  function getDeviceInfo(id) {
    const map = getDeviceMap();
    return map[id] || { label: id || 'Thiết bị', icon: 'wrench', color: '#64748B' };
  }

  function getSystemTypeMap() {
    const map = { ...(window.HVAC_SYSTEM_TYPES || {}) };
    const taxMachines = (window.HVAC_TAXONOMY && Array.isArray(window.HVAC_TAXONOMY.machineTypes))
      ? window.HVAC_TAXONOMY.machineTypes
      : [];
    taxMachines.forEach(m => {
      if (m && m.systemType && !map[m.systemType]) {
        map[m.systemType] = { label: m.label || m.systemType, color: m.color || '#38BDF8', device: m.device || 'ac' };
      }
    });
    return map;
  }

  function getSystemTypeInfo(sysId, devId) {
    const map = getSystemTypeMap();
    if (sysId && map[sysId]) return map[sysId];
    const dev = getDeviceInfo(devId);
    return { label: sysId || dev.label, color: dev.color || '#38BDF8', device: devId };
  }

  function getAllBrands() {
    return [...(window.HVAC_BRANDS || []), ...(state.customBrands || [])];
  }

  function getBrandInfo(id) {
    return getAllBrands().find(b => b.id === id) || {
      id: id || 'other',
      name: id || 'Khác',
      color: '#64748B',
      category: 'Hãng khác',
      devices: []
    };
  }

  // ==================== HELPERS ====================
  function loadJSON(key, fallback) {
    if (window.HvacStorage) return window.HvacStorage.loadJSON(key, fallback);
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  // Trả true/false (storage.js): lỗi ghi (đầy bộ nhớ…) được báo tiếng Việt
  // qua toast, không còn nuốt lỗi. Luồng lưu quan trọng phải kiểm tra kết
  // quả và không báo "đã lưu" khi trả false.
  function saveJSON(key, value) {
    if (window.HvacStorage) return window.HvacStorage.saveJSON(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function normalizeVi(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Màu lấy từ dữ liệu người dùng/backup chỉ được phép là mã hex. Không
  // chèn chuỗi màu thô vào style="..." vì một backup độc hại có thể đóng
  // thuộc tính rồi chèn HTML/event handler (stored XSS trong WebView).
  function safeCssColor(value, fallback) {
    const v = String(value == null ? '' : value).trim();
    return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v)
      ? v : (fallback || '#64748B');
  }

  function inferDeviceType(item) {
    if (item.deviceType) return item.deviceType;
    const sys = item.systemType;
    if (sys === 'front_load' || sys === 'top_load') return 'washer';
    if (sys === 'inverter_fridge' || sys === 'mono_fridge') return 'fridge';
    return 'ac';
  }

  function getAllCodes() {
    const builtIn = [
      ...(window.HVAC_CODES_RESIDENTIAL || []),
      ...(window.HVAC_CODES_INDUSTRIAL || []),
      ...(window.AC_BLINK_CODES || []),
      ...(window.AC_EXTENDED_CODES || []),
      ...(window.WASHER_CODES || []),
      ...(window.FRIDGE_CODES || [])
    ].map(c => ({ ...c, deviceType: inferDeviceType(c) }));

    const custom = (state.customCodes || []).map(c => ({ ...c, deviceType: inferDeviceType(c) }));
    return [...custom, ...builtIn];
  }

  function findCodeById(id) {
    return getAllCodes().find(c => c.id === id);
  }

  // Số mã lỗi THỰC: cùng một mã + cùng nghĩa của một hãng xuất hiện ở
  // nhiều nhánh (treo tường/âm trần/tủ đứng/VRV) hoặc nhiều bảng model
  // chỉ tính một lần, không cộng dồn mọi bảng mã.
  function realCodeKey(c) {
    const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return [c.brand || '', c.deviceType || '', norm(c.code), norm(c.title)].join('|');
  }

  function countRealCodes(codes) {
    return new Set((codes || []).map(realCodeKey)).size;
  }

  let toastTimer = null;
  function showToast(msg, durationMs) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), durationMs || 2300);
  }

  // Lỗi lưu trữ từ storage.js (kể cả khi jobs.js/quote.js lưu) hiện toast
  // tiếng Việt đủ lâu để đọc; CustomEvent là đường dự phòng.
  if (window.HvacStorage && window.HvacStorage.setErrorHandler) {
    window.HvacStorage.setErrorHandler(detail => {
      if (detail && detail.message) showToast(detail.message, 5000);
    });
  }
  window.addEventListener('hvac-storage-error', (e) => {
    if (e.detail && e.detail.message) showToast(e.detail.message, 5000);
  });

  function nativeVibrate() {
    try {
      if (window.AndroidBridge && window.AndroidBridge.vibrate) {
        window.AndroidBridge.vibrate();
        return;
      }
      if (navigator.vibrate) {
        navigator.vibrate(14);
      }
    } catch (_) {}
  }

  function nativeCopy(text, successMsg) {
    try {
      if (window.AndroidBridge && window.AndroidBridge.copyToClipboard) {
        window.AndroidBridge.copyToClipboard(text);
        showToast(successMsg || 'Đã sao chép vào bộ nhớ tạm');
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          showToast(successMsg || 'Đã sao chép');
        });
        return;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast(successMsg || 'Đã sao chép');
  }

  function nativeShare(title, text) {
    try {
      if (window.AndroidBridge && window.AndroidBridge.shareText) {
        window.AndroidBridge.shareText(title, text);
        return;
      }
      if (navigator.share) {
        navigator.share({ title, text }).catch(() => {});
        return;
      }
    } catch (_) {}
    nativeCopy(text, 'Đã sao chép nội dung để gửi chia sẻ');
  }

  // ==================== THEME (AUTO / LIGHT / DARK) ====================
  function getSystemDarkMode() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.isSystemDarkMode === 'function') {
        return !!window.AndroidBridge.isSystemDarkMode();
      }
      if (window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
    } catch (_) {}
    return false;
  }

  function getSavedThemeMode() {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch (_) {}
    return 'auto';
  }

  let currentThemeMode = 'auto';

  function applyThemeMode(mode, persist = true, forcedSystemDark = null) {
    currentThemeMode = (mode === 'light' || mode === 'dark' || mode === 'auto') ? mode : 'auto';
    if (persist) {
      try { localStorage.setItem(STORAGE_KEYS.THEME, currentThemeMode); } catch (_) {}
    }
    const sysDark = forcedSystemDark !== null ? !!forcedSystemDark : getSystemDarkMode();
    const isLight = currentThemeMode === 'light' || (currentThemeMode === 'auto' && !sysDark);

    document.documentElement.classList.toggle('light-mode', isLight);
    document.body.classList.toggle('light-mode', isLight);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isLight ? '#F3F7FC' : '#071324');

    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.setSystemBarsTheme === 'function') {
        window.AndroidBridge.setSystemBarsTheme(isLight);
      }
    } catch (_) {}

    document.querySelectorAll('[data-theme-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeMode === currentThemeMode);
    });

    const activeLabel = isLight ? 'Sáng' : 'Tối';
    const modeLabel = currentThemeMode === 'auto' ? `Tự động (${activeLabel})` : activeLabel;
    const badgeEl = document.getElementById('settingsThemeBadge');
    const drawerStatusEl = document.getElementById('drawerThemeStatus');
    const descEl = document.getElementById('settingsThemeStatus');
    if (badgeEl) badgeEl.textContent = modeLabel;
    if (drawerStatusEl) drawerStatusEl.textContent = modeLabel;
    if (descEl) {
      if (currentThemeMode === 'auto') {
        descEl.textContent = `Đang tự động theo hệ thống thiết bị (hiện tại: ${activeLabel}).`;
      } else {
        descEl.textContent = `Đang cố định chế độ ${activeLabel} (bỏ qua cài đặt hệ thống).`;
      }
    }
  }

  function initTheme() {
    applyThemeMode(getSavedThemeMode(), false);

    document.querySelectorAll('[data-theme-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyThemeMode(btn.dataset.themeMode, true);
        nativeVibrate();
      });
    });

    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onMqChange = (e) => {
        if (currentThemeMode === 'auto') {
          applyThemeMode('auto', false, e.matches);
        }
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMqChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onMqChange);
      }
    }

    // Hook cho Android MainActivity.onConfigurationChanged()
    window.__onSystemThemeChanged = function (isDark) {
      if (currentThemeMode === 'auto') {
        applyThemeMode('auto', false, !!isDark);
      }
    };
  }

  // ==================== LEFT SLIDE-OUT DRAWER ====================
  function openDrawer() {
    if (typeof refreshSettingsStoreName === 'function') refreshSettingsStoreName();
    updateDrawerActiveUI();
    document.getElementById('sideDrawer').classList.add('open');
    nativeVibrate();
  }

  function closeDrawer() {
    document.getElementById('sideDrawer').classList.remove('open');
  }

  function formatViNumber(n) {
    try {
      return Number(n || 0).toLocaleString('vi-VN');
    } catch (_) {
      return String(n || 0);
    }
  }

  function updateDrawerCounts() {
    const all = getAllCodes();
    const acCount = countRealCodes(all.filter(c => c.deviceType === 'ac'));
    const washerCount = countRealCodes(all.filter(c => c.deviceType === 'washer'));
    const fridgeCount = countRealCodes(all.filter(c => c.deviceType === 'fridge'));
    const blinkCount = countRealCodes(all.filter(c => c.isBlink || c.blinkPattern));
    const remoteCount = (window.HVAC_REMOTE_BRANDS || []).length;
    const brandsCount = getAllBrands().length;

    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('drawerCountAc', acCount);
    setEl('drawerCountWasher', washerCount);
    setEl('drawerCountFridge', fridgeCount);
    setEl('drawerCountBlink', blinkCount);
    setEl('drawerCountRemote', remoteCount);

    setEl('homeCountAc', `${formatViNumber(acCount)} mã lỗi`);
    setEl('homeCountWasher', `${formatViNumber(washerCount)} mã lỗi`);
    setEl('homeCountFridge', `${formatViNumber(fridgeCount)} mã lỗi`);
    setEl('homeUtilBlinkSub', `${formatViNumber(blinkCount)} mã • Nháy LED`);
    setEl('homeUtilRemoteSub', `${formatViNumber(remoteCount)} hãng • Điều khiển`);
    setEl('homeBrandsCount', brandsCount);

    const sub = document.getElementById('headerSubtitle');
    if (sub) sub.textContent = `Offline • ${formatViNumber(countRealCodes(all))} Mã lỗi`;
  }

  function updateDrawerActiveUI() {
    document.querySelectorAll('.drawer-item[data-drawer-nav]').forEach(btn => {
      const nav = btn.dataset.drawerNav;
      const isActive = state.activeTab === 'search' && !state.blinkOnly && state.selectedDevice === nav;
      btn.classList.toggle('active', isActive);
    });

    document.querySelectorAll('.drawer-item[data-drawer-action]').forEach(btn => {
      const act = btn.dataset.drawerAction;
      let isActive = false;
      if (act === 'blink' && state.activeTab === 'search' && state.blinkOnly) isActive = true;
      else if (act === state.activeTab) isActive = true;
      btn.classList.toggle('active', isActive);
    });
  }

  function goToDeviceCategory(deviceType, blinkOnly = false) {
    state.selectedDevice = deviceType;
    // Mọi lối vào thiết bị (thẻ trang chủ, menu kéo, đèn nháy) đều giữ
    // hãng đang chọn nếu hãng có thiết bị/mã đèn nháy đó, như pill
    // thiết bị trong Tra cứu (Lily 2026-12-24: làm cho các hãng luôn).
    if (state.selectedBrand !== 'all') {
      const devices = brandDeviceTypes(state.selectedBrand);
      const hasBlink = getAllCodes().some(c => c.brand === state.selectedBrand
        && (c.isBlink || c.blinkPattern));
      if ((deviceType !== 'all' && devices.length && !devices.includes(deviceType))
        || (blinkOnly && !hasBlink)) {
        state.selectedBrand = 'all';
      }
    }
    state.selectedSystem = 'all';
    state.selectedModel = 'all';
    state.blinkOnly = blinkOnly;
    updateDevicePillsUI();
    renderBrandChips();
    renderSystemFilters();
    renderModelFilters();
    renderCodeList();
    switchTab('search');
  }

  // ==================== NAVIGATION & MODALS ====================
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const panel = document.getElementById('tab-' + tabName);
    const navBtn = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
    if (panel) panel.classList.add('active');
    if (navBtn) navBtn.classList.add('active');

    if (tabName === 'home') renderHomeRecent();
    if (tabName === 'notebook') renderNotebook();
    if (tabName === 'brands') renderBrandsGrid();
    if (tabName === 'remote') renderRemoteTab();
    updateDrawerActiveUI();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add('open');
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('open');
    if (id === 'backupModal' && typeof stopQrCamera === 'function') {
      stopQrCamera();
    }
  }

  function closeTopModal() {
    const stack = ['pickerModal', 'updateModal', 'settingsModal', 'brandModal', 'deviceModal', 'feedbackModal', 'guideModal', 'backupModal', 'sensorModal', 'customModal', 'brandTipModal', 'detailModal'];
    for (let i = 0; i < stack.length; i++) {
      const el = document.getElementById(stack[i]);
      if (el && el.classList.contains('open')) {
        closeModal(stack[i]);
        return true;
      }
    }
    return false;
  }

  // Hook cho nút Back vật lý của Android MainActivity
  window.handleAndroidBack = function () {
    const drawer = document.getElementById('sideDrawer');
    if (drawer && drawer.classList.contains('open')) {
      closeDrawer();
      return 'handled';
    }
    if (closeTopModal()) return 'handled';
    if (state.activeTab !== 'home') {
      switchTab('home');
      return 'handled';
    }
    return 'exit';
  };

  // ==================== TAB 0: HOME DASHBOARD ====================
  function renderHomeBrandsStrip() {
    const strip = document.getElementById('homeBrandsStrip');
    if (!strip) return;
    const allCodes = getAllCodes();
    const brands = getAllBrands();
    const countEl = document.getElementById('homeBrandsCount');
    if (countEl) countEl.textContent = brands.length;

    strip.innerHTML = brands.map(b => {
      const count = countRealCodes(allCodes.filter(c => c.brand === b.id));
      const logoFile = BRAND_LOGO_FILES[b.id];
      const logoHtml = logoFile
        ? `<img src="${logoFile}" alt="${escapeHtml(b.name)}" loading="lazy" />`
        : `<span class="home-brand-logo-text" style="color:${safeCssColor(b.color, '#1877F2')};">${escapeHtml(b.name || 'HVAC')}</span>`;
      return `
        <button type="button" class="home-brand-tile" data-home-brand="${escapeHtml(b.id)}">
          <div class="home-brand-logo-box">${logoHtml}</div>
          <span class="home-brand-count">${formatViNumber(count)} mã</span>
        </button>
      `;
    }).join('');

    strip.querySelectorAll('[data-home-brand]').forEach(btn => {
      btn.addEventListener('click', () => enterBrandSearch(btn.dataset.homeBrand));
    });
  }

  function renderHomeRecent() {
    updateDrawerCounts();
    renderHomeBrandsStrip();
    const wrap = document.getElementById('homeRecentWrap');
    const list = document.getElementById('homeRecentList');
    const recentItems = state.history.slice(0, 5).map(findCodeById).filter(Boolean);
    if (!recentItems.length) {
      wrap.style.display = 'none';
      return;
    }
    wrap.style.display = 'block';
    list.innerHTML = recentItems.map(buildCodeCardHTML).join('');
    bindCardClicks(list);
  }

  // ==================== TAB 1: SEARCH & FILTER ====================
  // Hiện dần hàng lọc để tiết kiệm diện tích (Lily 2026-12-22):
  // chọn thiết bị mới hiện hãng, chọn hãng mới hiện loại máy,
  // chọn loại máy/đèn nháy mới hiện model. Chọn "Tất cả" ở hàng nào
  // thì thu các hàng sâu hơn (handler đã reset bộ lọc sâu hơn).
  // Vào sẵn bộ lọc (từ Hãng/trang chủ/đèn nháy) thì hiện tới cấp đó.
  // Thiết bị hãng thực có dữ liệu mã lỗi (không suy từ danh mục tĩnh).
  function brandDeviceTypes(brandId) {
    const devices = [...new Set(getAllCodes()
      .filter(c => c.brand === brandId)
      .map(c => c.deviceType)
      .filter(Boolean))];
    if (devices.length) return devices;
    const info = getBrandInfo(brandId);
    return Array.isArray(info.devices) ? info.devices : [];
  }

  // Bấm thẻ hãng (tab Hãng/trang chủ) vào Tra cứu: hãng chỉ có một
  // thiết bị (vd Mitsubishi Electric chỉ điều hoà) thì chọn luôn thiết
  // bị đó; hãng nhiều thiết bị giữ "Tất cả" nhưng hàng loại máy/model
  // vẫn chỉ hiện phần hãng thực có (renderSystemFilters lọc theo hãng).
  function enterBrandSearch(brandId, deviceType) {
    const devices = brandDeviceTypes(brandId);
    state.selectedDevice = devices.length === 1 ? devices[0] : 'all';
    if (deviceType && devices.includes(deviceType)) state.selectedDevice = deviceType;
    state.selectedBrand = brandId;
    state.selectedSystem = 'all';
    state.selectedModel = 'all';
    state.blinkOnly = false;
    updateDevicePillsUI();
    renderBrandChips();
    renderSystemFilters();
    renderModelFilters();
    renderCodeList();
    switchTab('search');
  }

  function updateFilterRowsVisibility() {
    const brandRow = document.getElementById('brandChips');
    const typeRow = document.getElementById('systemFilters');
    const modelRow = document.getElementById('modelFilters');
    const showBrand = state.selectedDevice !== 'all' || state.selectedBrand !== 'all'
      || state.selectedSystem !== 'all' || state.blinkOnly;
    const showType = state.selectedBrand !== 'all'
      || state.selectedSystem !== 'all' || state.blinkOnly;
    const showModel = (state.selectedSystem !== 'all' || state.blinkOnly)
      && modelRow && modelRow.innerHTML.trim() !== '';
    [[brandRow, showBrand], [typeRow, showType], [modelRow, showModel]].forEach(([row, show]) => {
      if (!row) return;
      const wasHidden = row.classList.contains('filter-row-hidden');
      row.classList.toggle('filter-row-hidden', !show);
      if (show && wasHidden) {
        row.classList.remove('filter-row-enter');
        void row.offsetWidth;
        row.classList.add('filter-row-enter');
      }
    });
  }

  function renderDeviceFilters() {
    const container = document.getElementById('deviceFilters');
    if (!container) return;
    // Đang chọn hãng thì chỉ hiện thiết bị hãng thực có mã: Mitsubishi
    // không có máy giặt/tủ lạnh thì ẩn hai pill đó, chỉ còn Tất cả +
    // Điều Hoà (Lily 2026-12-24).
    const brandDevices = state.selectedBrand !== 'all'
      ? brandDeviceTypes(state.selectedBrand)
      : [];
    const devices = getDeviceList().filter(d =>
      !brandDevices.length || brandDevices.includes(d.id));
    const allPill = `<button class="sys-pill ${state.selectedDevice === 'all' ? 'active' : ''}" data-device="all">Tất cả</button>`;
    const devPills = devices.map(d => `
      <button class="sys-pill btn-icon-inline ${state.selectedDevice === d.id ? 'active' : ''}" data-device="${escapeHtml(d.id)}">
        ${renderIcon(d.icon)}<span>${escapeHtml(d.label)}</span>
      </button>
    `).join('');
    container.innerHTML = allPill + devPills;

    container.querySelectorAll('.sys-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedDevice = btn.dataset.device;
        // Giữ hãng đang chọn khi đổi thiết bị: đang ở Panasonic bấm
        // Máy giặt ra luôn máy giặt Panasonic. Chỉ bỏ hãng khi hãng
        // không có thiết bị đó (pill đã ẩn nên chỉ là chốt chặn).
        if (state.selectedBrand !== 'all' && state.selectedDevice !== 'all'
          && !brandDeviceTypes(state.selectedBrand).includes(state.selectedDevice)) {
          state.selectedBrand = 'all';
        }
        state.selectedSystem = 'all';
        state.selectedModel = 'all';
        state.blinkOnly = false;
        updateDevicePillsUI();
        renderBrandChips();
        renderSystemFilters();
        renderModelFilters();
        renderCodeList();
        updateDrawerActiveUI();
      });
    });
  }

  function updateDevicePillsUI() {
    renderDeviceFilters();
  }

  function renderBrandChips() {
    const container = document.getElementById('brandChips');
    // Hàng hãng lọc theo thiết bị đang chọn bằng dữ liệu mã thực, không
    // suy từ danh mục tĩnh (vd Mitsubishi tĩnh ghi có tủ lạnh nhưng
    // không có mã tủ lạnh nào). Hãng tự thêm chưa có mã thì theo khai
    // báo thiết bị của hãng đó.
    const codes = getAllCodes();
    const brandsWithCodes = new Set(codes.map(c => c.brand));
    const brandsWithDevice = new Set(codes
      .filter(c => c.deviceType === state.selectedDevice)
      .map(c => c.brand));
    const brands = getAllBrands().filter(b => {
      if (state.selectedDevice === 'all') return true;
      if (brandsWithCodes.has(b.id)) return brandsWithDevice.has(b.id);
      return !b.devices || !b.devices.length || b.devices.includes(state.selectedDevice);
    });

    const allChip = `<button class="chip ${state.selectedBrand === 'all' ? 'active' : ''}" data-brand="all">Tất cả</button>`;
    const chips = brands.map(b => `
      <button class="chip ${state.selectedBrand === b.id ? 'active' : ''}" data-brand="${escapeHtml(b.id)}">
        <span class="chip-dot" style="background:${safeCssColor(b.color)}"></span>
        ${escapeHtml(b.name)}
      </button>
    `).join('');
    container.innerHTML = allChip + chips;

    container.querySelectorAll('.chip').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedBrand = btn.dataset.brand;
        state.selectedSystem = 'all';
        // Đang ở "Tất cả" thiết bị mà hãng chỉ có một thiết bị thì
        // chọn luôn thiết bị đó cho khớp hàng loại máy bên dưới.
        if (state.selectedDevice === 'all' && state.selectedBrand !== 'all') {
          const devices = brandDeviceTypes(state.selectedBrand);
          if (devices.length === 1) {
            state.selectedDevice = devices[0];
          }
        }
        state.selectedModel = 'all';
        state.blinkOnly = false;
        // Hàng thiết bị hiện/ẩn theo hãng vừa chọn (bỏ chọn hãng
        // thì hiện lại đủ thiết bị).
        updateDevicePillsUI();
        renderBrandChips();
        renderSystemFilters();
        renderModelFilters();
        renderCodeList();
      });
    });
  }

  function renderSystemFilters() {
    const container = document.getElementById('systemFilters');
    const pills = [{ key: 'all', label: 'Tất cả', type: 'sys' }];

    const sysMap = getSystemTypeMap();
    // Chỉ hiện loại máy thuộc thiết bị + hãng đang chọn: bấm hãng
    // điều hoà không được hiện Cửa ngang/Inverter SBS/Tủ đông của
    // máy giặt/tủ lạnh (Lily báo 2026-12-24).
    const scopedCodes = getAllCodes().filter(c =>
      (state.selectedDevice === 'all' || c.deviceType === state.selectedDevice)
      && (state.selectedBrand === 'all' || c.brand === state.selectedBrand));
    if (scopedCodes.some(c => c.isBlink || c.blinkPattern)) {
      pills.push({ key: 'blink', label: 'Mã đèn nháy', icon: 'lightbulb', type: 'blink' });
    } else if (state.blinkOnly) {
      state.blinkOnly = false;
    }
    const usedSystems = new Set(scopedCodes.map(c => c.systemType).filter(Boolean));
    const sysOrder = Object.keys(sysMap);

    sysOrder.forEach(sysKey => {
      const meta = sysMap[sysKey];
      if (!meta) return;
      if (state.selectedDevice !== 'all' && meta.device !== state.selectedDevice) return;
      // Hiện các loại máy có dữ liệu hoặc thuộc nhóm mặc định (ẩn mục rỗng nếu chưa dùng tới)
      if (!usedSystems.has(sysKey)) return;
      pills.push({ key: sysKey, label: meta.label, type: 'sys' });
    });

    container.innerHTML = pills.map(p => {
      const active = p.type === 'blink'
        ? state.blinkOnly
        : (!state.blinkOnly && state.selectedSystem === p.key);
      return `<button class="sys-pill btn-icon-inline ${active ? 'active' : ''}" data-filter-type="${p.type}" data-filter-key="${escapeHtml(p.key)}">${p.icon ? uiSvg(p.icon) : ''}<span>${escapeHtml(p.label)}</span></button>`;
    }).join('');

    container.querySelectorAll('.sys-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const fType = btn.dataset.filterType;
        const fKey = btn.dataset.filterKey;
        if (fType === 'blink') {
          state.blinkOnly = !state.blinkOnly;
          if (state.blinkOnly) state.selectedSystem = 'all';
        } else {
          state.blinkOnly = false;
          state.selectedSystem = fKey;
        }
        state.selectedModel = 'all';
        renderSystemFilters();
        renderModelFilters();
        renderCodeList();
        updateDrawerActiveUI();
      });
    });
  }

  function renderModelFilters() {
    const container = document.getElementById('modelFilters');
    if (!container) return;

    const subset = getAllCodes().filter(item => {
      if (state.selectedDevice !== 'all' && item.deviceType !== state.selectedDevice) return false;
      if (state.selectedBrand !== 'all' && item.brand !== state.selectedBrand) return false;
      if (state.blinkOnly && !(item.isBlink || item.blinkPattern)) return false;
      if (state.selectedSystem !== 'all' && item.systemType !== state.selectedSystem) return false;
      return true;
    });

    const modelCounts = {};
    subset.forEach(item => {
      const m = (item.model || '').trim();
      if (m) modelCounts[m] = (modelCounts[m] || 0) + 1;
    });
    // Số trên pill là số mã THỰC (khử trùng), khớp header/tổng hãng.
    const commonCount = countRealCodes(subset.filter(item => !(item.model || '').trim()));

    // Bảng mã đầy đủ của model = mã riêng của model + mã chung cùng
    // hãng/kiểu máy chưa bị mã riêng ghi đè (cùng mã). Số trên pill model
    // là độ dài bảng đầy đủ đó.
    const fullModelCounts = {};
    Object.keys(modelCounts).forEach(m => {
      const own = subset.filter(item => (item.model || '').trim() === m);
      const ownCodes = new Set(own.map(item => String(item.code).toUpperCase()));
      const scopes = new Set(own.map(item => `${item.brand}|${item.machineType || ''}`));
      const inherited = subset.filter(item =>
        !(item.model || '').trim()
        && scopes.has(`${item.brand}|${item.machineType || ''}`)
        && !ownCodes.has(String(item.code).toUpperCase()));
      fullModelCounts[m] = countRealCodes([...own, ...inherited]);
    });

    const models = Object.keys(modelCounts).sort((a, b) => a.localeCompare(b, 'vi'));
    if (!models.length) {
      if (state.selectedModel !== 'all') state.selectedModel = 'all';
      container.innerHTML = '';
      updateFilterRowsVisibility();
      return;
    }

    if (state.selectedModel !== 'all' && state.selectedModel !== '__common__' && !modelCounts[state.selectedModel]) {
      state.selectedModel = 'all';
    }

    const pills = [{ key: 'all', label: 'Tất cả' }];
    if (commonCount > 0) {
      pills.push({ key: '__common__', label: `Mã lỗi chung (${commonCount})` });
    }
    models.forEach(m => {
      pills.push({ key: m, label: `${m} (${fullModelCounts[m]})` });
    });

    container.innerHTML = pills.map(p => `
      <button class="sys-pill ${state.selectedModel === p.key ? 'active' : ''}" data-model="${escapeHtml(p.key)}">
        ${escapeHtml(p.label)}
      </button>
    `).join('');

    container.querySelectorAll('.sys-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedModel = btn.dataset.model;
        renderModelFilters();
        renderCodeList();
      });
    });
    updateFilterRowsVisibility();
  }

  function getFilteredCodes() {
    const all = getAllCodes();
    // Chọn một model thì hiện bảng mã đầy đủ của model: mã riêng + mã chung
    // cùng hãng/kiểu máy, trừ mã chung đã bị mã riêng cùng mã ghi đè.
    let modelScopes = null;
    let modelOwnCodes = null;
    if (state.selectedModel !== 'all' && state.selectedModel !== '__common__') {
      const own = all.filter(item => (item.model || '').trim() === state.selectedModel);
      modelScopes = new Set(own.map(item => `${item.brand}|${item.machineType || ''}`));
      modelOwnCodes = new Set(own.map(item => String(item.code).toUpperCase()));
    }
    const q = normalizeVi(state.searchQuery);
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const brandOrderMap = new Map(getAllBrands().map((br, i) => [br.id, i]));

    return all.filter(item => {
      if (state.selectedDevice !== 'all' && item.deviceType !== state.selectedDevice) return false;
      if (state.selectedBrand !== 'all' && item.brand !== state.selectedBrand) return false;
      if (state.blinkOnly && !(item.isBlink || item.blinkPattern)) return false;
      if (state.selectedSystem !== 'all' && item.systemType !== state.selectedSystem) return false;
      if (state.selectedModel === '__common__' && (item.model || '').trim()) return false;
      if (modelScopes) {
        const itemModel = (item.model || '').trim();
        const isOwn = itemModel === state.selectedModel;
        const isInheritedCommon = !itemModel
          && modelScopes.has(`${item.brand}|${item.machineType || ''}`)
          && !modelOwnCodes.has(String(item.code).toUpperCase());
        if (!isOwn && !isInheritedCommon) return false;
      }
      if (!tokens.length) return true;

      const brandName = getBrandInfo(item.brand).name;
      const devLabel = getDeviceInfo(item.deviceType).label;
      const sysLabel = getSystemTypeInfo(item.systemType, item.deviceType).label;
      const noteText = state.notes[item.id] || '';
      const haystack = normalizeVi([
        item.code,
        brandName,
        devLabel,
        sysLabel,
        item.machineType || '',
        item.model || '',
        item.title,
        item.component,
        item.blinkPattern || '',
        (item.symptoms || []).join(' '),
        (item.causes || []).join(' '),
        noteText
      ].join(' '));

      return tokens.every(t => haystack.includes(t));
    }).sort((a, b) => {
      if (q) {
        const ac = normalizeVi(a.code);
        const bc = normalizeVi(b.code);
        if (ac === q && bc !== q) return -1;
        if (bc === q && ac !== q) return 1;
        if (ac.startsWith(q) && !bc.startsWith(q)) return -1;
        if (bc.startsWith(q) && !ac.startsWith(q)) return 1;
      }
      // Deterministic, tidy order: brand (catalogue order), device,
      // machine type, natural code order (E1 < E2 < E10), then common
      // codes before model-specific ones.
      const brandOrder = id => {
        const idx = brandOrderMap.has(id) ? brandOrderMap.get(id) : 999;
        return idx;
      };
      const byBrand = brandOrder(a.brand) - brandOrder(b.brand);
      if (byBrand) return byBrand;
      const byDevice = String(a.deviceType).localeCompare(String(b.deviceType));
      if (byDevice) return byDevice;
      const byMachine = String(a.machineType || '').localeCompare(String(b.machineType || ''), 'vi');
      if (byMachine) return byMachine;
      const byCode = String(a.code).localeCompare(String(b.code), 'vi', { numeric: true, sensitivity: 'base' });
      if (byCode) return byCode;
      return String(a.model || '').localeCompare(String(b.model || ''), 'vi');
    });
  }

  function buildCodeCardHTML(item) {
    const brand = getBrandInfo(item.brand);
    const sev = window.HVAC_SEVERITY[item.severity] || window.HVAC_SEVERITY.warning;
    const dev = getDeviceInfo(item.deviceType);
    const sys = getSystemTypeInfo(item.systemType, item.deviceType);
    const isFav = state.favorites.includes(item.id);
    const hasNote = Boolean(state.notes[item.id] && state.notes[item.id].trim());
    const hasBlink = Boolean(item.isBlink || item.blinkPattern);
    const modelName = (item.model || '').trim();

    return `
      <article class="code-card" data-id="${escapeHtml(item.id)}">
        <div class="code-card-top">
          <div class="code-badge-group">
            <span class="code-pill">${escapeHtml(item.code)}</span>
            <span class="brand-tag" data-brand-tag="${escapeHtml(item.brand)}" data-brand-device="${escapeHtml(item.deviceType || '')}" title="Xem mã lỗi ${escapeHtml(brand.name)}" style="background:${safeCssColor(brand.color)};cursor:pointer;">${escapeHtml(brand.name)}</span>
            <span class="sys-tag icon-inline">${renderIcon(dev.icon)}<span>${escapeHtml(sys.label)}</span></span>
            ${modelName ? `<span class="model-tag icon-inline">${uiSvg('pin')}<span>${escapeHtml(modelName)}</span></span>` : ''}
            ${hasBlink ? `<span class="blink-badge icon-inline">${uiSvg('lightbulb')}<span>Đèn nháy</span></span>` : ''}
          </div>
          <span class="severity-badge" style="color:${sev.color};background:${sev.bg}">${sev.label}</span>
        </div>
        ${item.blinkPattern ? `<div class="blink-preview icon-inline">${uiSvg('lightbulb')}<span><strong>Nhịp đèn:</strong> ${escapeHtml(item.blinkPattern)}</span></div>` : ''}
        <div class="code-title">${escapeHtml(item.title)}</div>
        <div class="code-footer">
          <span class="code-component icon-inline">${uiSvg('wrench')}<span>${escapeHtml(item.component || dev.label)}</span></span>
          <div class="card-indicators">
            ${item.isCustom ? '<span class="custom-badge">Tự thêm</span>' : ''}
            ${hasNote ? `<span title="Có ghi chú" class="icon-inline">${uiSvg('note')}</span>` : ''}
            ${isFav ? `<span style="color:#F59E0B" class="icon-inline">${uiSvg('star')}</span>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  // Render theo đợt: danh sách không lọc có ~2.800 thẻ, dựng hết một lần
  // làm chậm máy yếu. Chỉ dựng CODE_RENDER_BATCH thẻ đầu, nút "Xem thêm"
  // nối thêm từng đợt (không dựng lại thẻ cũ nên giữ vị trí cuộn và quay
  // lại từ chi tiết vẫn nguyên số thẻ đã mở).
  const CODE_RENDER_BATCH = 100;
  let codeRenderLimit = CODE_RENDER_BATCH;
  let codeRenderSignature = '';
  let lastFilteredCodes = [];
  let codeCountPrefix = '';

  function codeListSignature(filtered) {
    return [
      state.selectedDevice, state.selectedBrand, state.selectedSystem,
      state.selectedModel, state.blinkOnly ? '1' : '0', state.searchQuery,
      filtered.length,
      filtered.length ? filtered[0].id : '',
      filtered.length ? filtered[filtered.length - 1].id : ''
    ].join('|');
  }

  function updateCodeCountText() {
    const countEl = document.getElementById('resultsCount');
    if (!countEl) return;
    const shown = Math.min(codeRenderLimit, lastFilteredCodes.length);
    countEl.textContent = shown < lastFilteredCodes.length
      ? `${codeCountPrefix} • đang hiện ${shown}/${lastFilteredCodes.length} thẻ`
      : codeCountPrefix;
  }

  function codeLoadMoreHtml() {
    const shown = Math.min(codeRenderLimit, lastFilteredCodes.length);
    if (shown >= lastFilteredCodes.length) return '';
    return `<div class="code-load-more" style="text-align:center;padding:14px 0;">
      <button type="button" class="btn btn-secondary" id="btnCodeLoadMore">Xem thêm mã lỗi (đang hiện ${shown}/${lastFilteredCodes.length})</button>
    </div>`;
  }

  function bindCodeLoadMore(listEl) {
    const btn = document.getElementById('btnCodeLoadMore');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const from = Math.min(codeRenderLimit, lastFilteredCodes.length);
      codeRenderLimit += CODE_RENDER_BATCH;
      const next = lastFilteredCodes.slice(from, codeRenderLimit);
      // Nối thẻ mới trước nút Xem thêm, chỉ gắn click cho thẻ mới.
      const wrap = btn.closest('.code-load-more');
      const tmp = document.createElement('div');
      tmp.innerHTML = next.map(buildCodeCardHTML).join('');
      const fresh = Array.from(tmp.children);
      fresh.forEach(node => listEl.insertBefore(node, wrap));
      fresh.forEach(node => {
        node.addEventListener('click', () => openCodeDetail(node.dataset.id));
        node.querySelectorAll('[data-brand-tag]').forEach(tag => {
          tag.addEventListener('click', (e) => {
            e.stopPropagation();
            enterBrandSearch(tag.dataset.brandTag, tag.dataset.brandDevice);
          });
        });
      });
      if (codeRenderLimit >= lastFilteredCodes.length) {
        wrap.remove();
      } else {
        btn.textContent = `Xem thêm mã lỗi (đang hiện ${Math.min(codeRenderLimit, lastFilteredCodes.length)}/${lastFilteredCodes.length})`;
      }
      updateCodeCountText();
    });
  }

  function renderCodeList() {
    updateDrawerCounts();
    const listEl = document.getElementById('codeList');
    const countEl = document.getElementById('resultsCount');
    const resetBtn = document.getElementById('btnResetFilters');
    const filtered = getFilteredCodes();
    const total = countRealCodes(getAllCodes());

    // Đổi lọc/tìm kiếm thì quay về đợt đầu; render lại cùng bộ lọc (vd sau
    // khi đóng chi tiết, đổi yêu thích) giữ nguyên số thẻ đã mở thêm.
    const signature = codeListSignature(filtered);
    if (signature !== codeRenderSignature) {
      codeRenderSignature = signature;
      codeRenderLimit = CODE_RENDER_BATCH;
    }
    lastFilteredCodes = filtered;

    const isFiltered =
      state.selectedDevice !== 'all' ||
      state.selectedBrand !== 'all' ||
      state.selectedSystem !== 'all' ||
      state.selectedModel !== 'all' ||
      state.blinkOnly ||
      state.searchQuery.trim() !== '';

    resetBtn.style.display = isFiltered ? 'inline-block' : 'none';

    const summaryParts = [];
    if (state.selectedDevice !== 'all') summaryParts.push(getDeviceInfo(state.selectedDevice).label);
    if (state.selectedBrand !== 'all') summaryParts.push(getBrandInfo(state.selectedBrand).name);
    if (state.blinkOnly) summaryParts.push('Mã đèn nháy');
    else if (state.selectedSystem !== 'all') summaryParts.push(getSystemTypeInfo(state.selectedSystem, state.selectedDevice).label);
    if (state.selectedModel === '__common__') summaryParts.push('Mã lỗi chung');
    else if (state.selectedModel !== 'all') summaryParts.push(state.selectedModel);
    const devPrefix = summaryParts.length ? `${summaryParts.join(' › ')}: ` : '';

    codeCountPrefix = isFiltered
      ? `${devPrefix}${countRealCodes(filtered)} mã phù hợp`
      : `Hiển thị tất cả ${countRealCodes(filtered)} / ${total} mã lỗi`;
    countEl.textContent = codeCountPrefix;
    updateCodeCountText();

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${uiSvg('search', 'ui-svg ui-svg-lg')}</div>
          <p><strong>Không tìm thấy mã lỗi phù hợp</strong></p>
          <p style="font-size:13px;margin-top:6px;">Thử đổi thiết bị, bỏ bộ lọc đèn nháy hoặc tự thêm mã lỗi mới vào sổ tay.</p>
          <button class="btn btn-primary" style="margin-top:14px;" id="btnEmptyAddCustom">＋ Thêm mã lỗi mới</button>
        </div>
      `;
      const addBtn = document.getElementById('btnEmptyAddCustom');
      if (addBtn) addBtn.addEventListener('click', () => openCustomCodeModal(null, state.searchQuery));
      return;
    }

    listEl.innerHTML =
      filtered.slice(0, codeRenderLimit).map(buildCodeCardHTML).join('') +
      codeLoadMoreHtml();
    bindCardClicks(listEl);
    bindCodeLoadMore(listEl);
  }

  function bindCardClicks(container) {
    container.querySelectorAll('.code-card').forEach(card => {
      card.addEventListener('click', () => openCodeDetail(card.dataset.id));
    });
    // Nhãn hãng trên thẻ mã bấm được ở mọi danh sách (Tra cứu, Yêu
    // thích, Lịch sử, trang chủ, Tự thêm): vào đúng hãng + thiết bị
    // của mã đó.
    container.querySelectorAll('[data-brand-tag]').forEach(tag => {
      tag.addEventListener('click', (e) => {
        e.stopPropagation();
        enterBrandSearch(tag.dataset.brandTag, tag.dataset.brandDevice);
      });
    });
  }

  // ==================== ERROR CODE DETAIL MODAL ====================
  function addToHistory(id) {
    state.history = [id, ...state.history.filter(x => x !== id)].slice(0, 40);
    saveJSON(STORAGE_KEYS.HISTORY, state.history);
  }

  function toggleFavorite(id) {
    const wasFav = state.favorites.includes(id);
    const next = wasFav
      ? state.favorites.filter(x => x !== id)
      : [id, ...state.favorites];
    if (!saveJSON(STORAGE_KEYS.FAVORITES, next)) return; // toast lỗi đã hiện
    state.favorites = next;
    showToast(wasFav ? 'Đã bỏ khỏi mục Yêu thích' : 'Đã lưu vào mục Yêu thích');
    nativeVibrate();
    renderCodeList();
    if (state.activeTab === 'notebook') renderNotebook();
  }

  function openCodeDetail(id) {
    const item = findCodeById(id);
    if (!item) return;

    state.currentDetailId = id;
    addToHistory(id);

    const brand = getBrandInfo(item.brand);
    const sev = window.HVAC_SEVERITY[item.severity] || window.HVAC_SEVERITY.warning;
    const dev = getDeviceInfo(item.deviceType);
    const sys = getSystemTypeInfo(item.systemType, item.deviceType);
    const modelName = (item.model || '').trim();
    const isFav = state.favorites.includes(id);
    const savedChecks = state.checklist[id] || {};
    const savedNote = state.notes[id] || '';

    document.getElementById('modalHeaderBadges').innerHTML = `
      <span class="code-pill" style="font-size:17px;">${escapeHtml(item.code)}</span>
      <span class="brand-tag" style="background:${safeCssColor(brand.color)}">${escapeHtml(brand.name)}</span>
      <span class="sys-tag icon-inline">${renderIcon(dev.icon)}<span>${escapeHtml(sys.label)}</span></span>
      ${modelName ? `<span class="model-tag icon-inline">${uiSvg('pin')}<span>${escapeHtml(modelName)}</span></span>` : ''}
    `;

    const blinkHtml = item.blinkPattern
      ? `<div class="blink-callout icon-inline">${uiSvg('lightbulb')}<span><strong>Nhận biết đèn nháy:</strong> ${escapeHtml(item.blinkPattern)}</span></div>`
      : '';

    const symptomsHtml = (item.symptoms && item.symptoms.length)
      ? `<div class="detail-section">
          <div class="detail-section-title icon-inline">${uiSvg('zap')}<span>Triệu chứng nhận biết</span></div>
          <div class="symptom-tags">
            ${item.symptoms.map(s => `<span class="symptom-tag">${escapeHtml(s)}</span>`).join('')}
          </div>
        </div>` : '';

    const causesHtml = (item.causes && item.causes.length)
      ? `<div class="detail-section">
          <div class="detail-section-title icon-inline">${uiSvg('search')}<span>Nguyên nhân thường gặp</span></div>
          <ul class="detail-list">
            ${item.causes.map(c => `<li>• ${escapeHtml(c)}</li>`).join('')}
          </ul>
        </div>` : '';

    const stepsHtml = (item.checkSteps && item.checkSteps.length)
      ? `<div class="detail-section">
          <div class="detail-section-title icon-inline">${uiSvg('wrench')}<span>Các bước kiểm tra đo đạc (Tích chọn)</span></div>
          <div class="detail-list">
            ${item.checkSteps.map((step, idx) => {
              const checked = Boolean(savedChecks[idx]);
              return `
                <label class="checklist-item ${checked ? 'checked' : ''}">
                  <input type="checkbox" data-step="${idx}" ${checked ? 'checked' : ''} />
                  <span><strong>Bước ${idx + 1}:</strong> ${escapeHtml(step)}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>` : '';

    const solutionsHtml = (item.solutions && item.solutions.length)
      ? `<div class="detail-section">
          <div class="detail-section-title icon-inline">${uiSvg('checkCircle')}<span>Hướng dẫn khắc phục</span></div>
          <ul class="detail-list">
            ${item.solutions.map(s => `<li class="solution-item">${escapeHtml(s)}</li>`).join('')}
          </ul>
        </div>` : '';

    const customControls = item.isCustom
      ? `<div style="display:flex;gap:8px;margin-top:12px;">
          <button class="btn btn-secondary btn-block btn-icon-inline" id="btnEditCustom">${uiSvg('edit')}<span>Sửa mã lỗi</span></button>
          <button class="btn btn-danger btn-block btn-icon-inline" id="btnDeleteCustom">${uiSvg('trash')}<span>Xóa mã lỗi</span></button>
        </div>` : '';

    document.getElementById('detailModalBody').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <span class="icon-inline" style="font-size:12.5px;color:var(--text-secondary);">${uiSvg('wrench')}<span>${escapeHtml(item.component || dev.label)}</span></span>
        <span class="severity-badge" style="color:${sev.color};background:${sev.bg}">${sev.label}</span>
      </div>
      <h2 style="font-size:17px;line-height:1.35;margin-bottom:12px;">${escapeHtml(item.title)}</h2>

      ${blinkHtml}

      <div class="detail-action-row">
        <button class="btn ${isFav ? 'btn-primary' : 'btn-secondary'}" style="flex:1;" id="btnDetailFav">
          ${uiSvg('star')}<span>${isFav ? 'Đã yêu thích' : 'Yêu thích'}</span>
        </button>
        <button class="btn btn-secondary btn-icon-inline" style="flex:1;" id="btnDetailShare">${uiSvg('share')}<span>Chia sẻ / Copy</span></button>
      </div>

      ${symptomsHtml}
      ${causesHtml}
      ${stepsHtml}
      ${solutionsHtml}

      <div class="detail-section">
        <div class="detail-section-title icon-inline">${uiSvg('note')}<span>Ghi chú kỹ thuật viên (Lưu offline)</span></div>
        <textarea id="detailNoteInput" class="form-control" placeholder="Ghi lại kinh nghiệm thực tế, dòng đo được, vị trí linh kiện thay thế...">${escapeHtml(savedNote)}</textarea>
        <button class="btn btn-primary btn-block btn-icon-inline" style="margin-top:8px;" id="btnSaveNote">${uiSvg('save')}<span>Lưu ghi chú cá nhân</span></button>
      </div>

      ${customControls}
    `;

    document.getElementById('btnDetailFav').addEventListener('click', () => {
      toggleFavorite(id);
      openCodeDetail(id);
    });

    document.getElementById('btnDetailShare').addEventListener('click', () => {
      const shareBody = [
        `[${dev.label} - ${sys.label}${modelName ? ' - ' + modelName : ''} - ${brand.name} - Mã ${item.code}] ${item.title}`,
        item.blinkPattern ? `Đèn nháy: ${item.blinkPattern}` : '',
        `Bộ phận: ${item.component || '-'}`,
        `Nguyên nhân:\n- ${(item.causes || []).join('\n- ')}`,
        `Kiểm tra:\n- ${(item.checkSteps || []).join('\n- ')}`,
        `Khắc phục:\n- ${(item.solutions || []).join('\n- ')}`,
        state.notes[id] ? `Ghi chú KTV: ${state.notes[id]}` : ''
      ].filter(Boolean).join('\n\n');
      nativeShare(`Mã lỗi ${brand.name} ${item.code}`, shareBody);
    });

    document.querySelectorAll('#detailModalBody input[type="checkbox"][data-step]').forEach(cb => {
      cb.addEventListener('change', () => {
        const stepIdx = cb.dataset.step;
        if (!state.checklist[id]) state.checklist[id] = {};
        state.checklist[id][stepIdx] = cb.checked;
        saveJSON(STORAGE_KEYS.CHECKLIST, state.checklist);
        cb.closest('.checklist-item').classList.toggle('checked', cb.checked);
        nativeVibrate();
      });
    });

    document.getElementById('btnSaveNote').addEventListener('click', () => {
      const val = document.getElementById('detailNoteInput').value.trim();
      if (val) {
        state.notes[id] = val;
      } else {
        delete state.notes[id];
      }
      if (!saveJSON(STORAGE_KEYS.NOTES, state.notes)) return; // giữ nguyên chữ đang nhập
      renderCodeList();
      showToast('Đã lưu ghi chú cá nhân');
      nativeVibrate();
    });

    if (item.isCustom) {
      document.getElementById('btnEditCustom').addEventListener('click', () => {
        closeModal('detailModal');
        openCustomCodeModal(item);
      });
      document.getElementById('btnDeleteCustom').addEventListener('click', async () => {
        if (await appConfirm(`Xóa mã lỗi tự thêm "${item.code}"?`, { danger: true })) {
          state.customCodes = state.customCodes.filter(c => c.id !== item.id);
          saveJSON(STORAGE_KEYS.CUSTOM_CODES, state.customCodes);
          closeModal('detailModal');
          renderCodeList();
          renderNotebook();
          showToast('Đã xóa mã lỗi tự thêm');
        }
      });
    }

    openModal('detailModal');
  }

  // ==================== TAB 2: BRANDS DIRECTORY ====================
  const BRAND_LOGO_FILES = {
    daikin: 'logos/daikin.svg',
    panasonic: 'logos/panasonic.svg',
    mitsubishi: 'logos/mitsubishi.svg',
    mhi: 'logos/mhi.svg',
    lg: 'logos/lg.svg',
    samsung: 'logos/samsung.svg',
    toshiba: 'logos/toshiba.svg',
    electrolux: 'logos/electrolux.svg',
    hitachi: 'logos/hitachi.svg',
    aqua: 'logos/aqua.png',
    sharp: 'logos/sharp.svg',
    reetech: 'logos/reetech.png',
    nagakawa: 'logos/nagakawa.png',
    aux: 'logos/aux.svg',
    hisense: 'logos/hisense.svg',
    gree: 'logos/gree.svg',
    midea: 'logos/midea.svg',
    casper: 'logos/casper.png',
    beko: 'logos/beko.svg',
    carrier: 'logos/carrier.svg',
    trane: 'logos/trane.svg',
    york: 'logos/york.svg',
    fujitsu: 'logos/fujitsu.svg',
    bosch: 'logos/bosch.svg',
    haier: 'logos/haier.svg',
    whirlpool: 'logos/whirlpool.svg',
    funiki: 'logos/funiki.svg',
    tcl: 'logos/tcl.svg',
    comfee: 'logos/comfee.svg',
    sumikura: 'logos/sumikura.svg',
    kangaroo: 'logos/kangaroo.svg',
    hikawa: 'logos/hikawa.svg',
    asanzo: 'logos/asanzo.svg',
    akito: 'logos/akito.svg'
  };

  function getBrandLogoHtml(b, extraClass) {
    const id = (b && b.id) ? String(b.id).toLowerCase() : '';
    const file = BRAND_LOGO_FILES[id];
    const cls = extraClass ? `brand-logo-banner ${extraClass}` : 'brand-logo-banner';
    if (file) {
      return `<div class="${cls}"><img class="brand-logo-img" src="${file}" alt="${escapeHtml(b.name)}" /></div>`;
    }
    const bg = (b && b.color) ? b.color : '#0284C7';
    return `<div class="${cls}"><span style="font-size:15px;font-weight:900;letter-spacing:0.6px;color:${safeCssColor(bg, '#0284C7')};text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(b.name || 'HVAC')}</span></div>`;
  }

  function renderBrandsGrid() {
    renderHomeBrandsStrip();
    const grid = document.getElementById('brandsGrid');
    const allCodes = getAllCodes();
    const brands = getAllBrands();
    document.getElementById('brandsHeading').textContent = `Danh sách hãng (${brands.length})`;

    grid.innerHTML = brands.map(b => {
      const count = countRealCodes(allCodes.filter(c => c.brand === b.id));
      return `
        <div class="brand-card" data-brand="${escapeHtml(b.id)}">
          ${getBrandLogoHtml(b)}
          <div class="brand-name-row">
            <div class="brand-name">${escapeHtml(b.name)}</div>
            <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
              ${b.isCustom ? '<span class="custom-badge">Tự thêm</span>' : ''}
              <span class="brand-count">${count} mã</span>
            </div>
          </div>
          <div class="brand-tip-btn" data-tip-brand="${escapeHtml(b.id)}"><svg class="ui-svg" viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg><span>Cách gọi mã</span></div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.brand-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const tipBtn = e.target.closest('[data-tip-brand]');
        if (tipBtn) {
          e.stopPropagation();
          showBrandCheckTip(tipBtn.dataset.tipBrand);
          return;
        }
        enterBrandSearch(card.dataset.brand);
      });
    });
  }

  // ==================== TAB 5: UNIVERSAL REMOTE CODES ====================
  function renderRemoteModelChips() {
    const strip = document.getElementById('remoteModelChips');
    if (!strip) return;
    const models = window.HVAC_REMOTE_MODELS || [];
    const chips = [{ id: 'all', shortName: 'Tất cả dòng remote' }].concat(models);
    strip.innerHTML = chips.map(m => `
      <button type="button" class="chip ${state.remoteModel === m.id ? 'active' : ''}" data-remote-model="${escapeHtml(m.id)}">
        ${escapeHtml(m.shortName)}
      </button>
    `).join('');

    strip.querySelectorAll('[data-remote-model]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.remoteModel = btn.dataset.remoteModel;
        renderRemoteModelChips();
        renderRemoteGuide();
        renderRemoteBrandList();
      });
    });
  }

  function renderRemoteGuide() {
    const panel = document.getElementById('remoteGuidePanel');
    if (!panel) return;
    panel.style.display = state.remoteGuideOpen ? 'flex' : 'none';
    if (!state.remoteGuideOpen) return;

    const allModels = window.HVAC_REMOTE_MODELS || [];
    const models = state.remoteModel === 'all'
      ? allModels
      : allModels.filter(m => m.id === state.remoteModel);

    panel.innerHTML = models.map(m => `
      <div class="remote-guide-card">
        <div class="remote-guide-title">${escapeHtml(m.name)}</div>
        <div class="remote-guide-sub">${escapeHtml(m.digits)} • Hỗ trợ: ${escapeHtml(m.modelsIncluded)}</div>
        <div style="font-size:12px;font-weight:700;margin-bottom:4px;">Cách 1 — Nhập mã thủ công:</div>
        <ol class="remote-guide-steps">
          ${(m.manualGuide || []).map(s => `<li>${escapeHtml(s)}</li>`).join('')}
        </ol>
        <div style="font-size:12px;font-weight:700;margin:8px 0 4px;">Cách 2 — Dò tự động:</div>
        <ol class="remote-guide-steps">
          ${(m.autoSearchGuide || []).map(s => `<li>${escapeHtml(s)}</li>`).join('')}
        </ol>
      </div>
    `).join('');
  }

  function renderRemoteBrandList() {
    const list = document.getElementById('remoteBrandList');
    const countEl = document.getElementById('remoteResultsCount');
    if (!list) return;

    const q = normalizeVi(state.remoteQuery || '').trim();
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const brands = window.HVAC_REMOTE_BRANDS || [];
    const filtered = brands.filter(item => {
      const codes = state.remoteModel === 'all'
        ? item.codes
        : item.codes.filter(c => c.modelId === state.remoteModel);
      if (codes.length === 0) return false;
      if (!tokens.length) return true;
      const haystack = normalizeVi([
        item.brand,
        item.aliases || '',
        item.tip || '',
        ...codes.map(c => `${c.label} ${c.code}`)
      ].join(' '));
      return tokens.every(t => haystack.includes(t));
    });

    if (countEl) {
      countEl.textContent = `Hiển thị ${filtered.length} / ${brands.length} hãng điều hòa`;
    }

    if (filtered.length === 0) {
      list.innerHTML = '<div class="empty-state">Không tìm thấy hãng hoặc mã remote phù hợp. Hãy thử từ khóa khác hoặc dùng chế độ Dò tự động.</div>';
      return;
    }

    list.innerHTML = filtered.map(item => {
      const codes = state.remoteModel === 'all'
        ? item.codes
        : item.codes.filter(c => c.modelId === state.remoteModel);
      return `
        <div class="remote-brand-card">
          <div class="remote-brand-head">
            <div class="remote-brand-name">${escapeHtml(item.brand)}</div>
            ${item.popular ? '<span class="brand-count">Phổ biến</span>' : ''}
          </div>
          <div class="remote-code-rows">
            ${codes.map(c => `
              <div class="remote-code-row">
                <span class="remote-model-label">${escapeHtml(c.label)}</span>
                <span class="remote-code-value">${escapeHtml(c.code)}</span>
              </div>
            `).join('')}
          </div>
          ${item.tip ? `<div class="remote-tip-note icon-inline">${uiSvg('lightbulb')}<span>${escapeHtml(item.tip)}</span></div>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderRemoteTab() {
    renderRemoteModelChips();
    renderRemoteGuide();
    renderRemoteBrandList();
  }

  function parseBrandCheckSections(b) {
    if (Array.isArray(b.checkSections) && b.checkSections.length) {
      return b.checkSections;
    }
    const raw = String(b.checkMethod || '').trim();
    if (!raw) return [];
    const lines = raw.split(/\r?\n+/).map(s => s.trim()).filter(Boolean);
    if (lines.length > 1) {
      return lines.map(line => {
        const m = line.match(/^([^:]{2,36}):\s*(.+)$/);
        if (m) {
          const title = m[1].trim();
          const low = normalizeVi(title);
          let icon = 'clipboard';
          let color = '#3B76B8';
          if (low.includes('may giat')) { icon = 'washer'; color = '#C95B2B'; }
          else if (low.includes('tu lanh')) { icon = 'fridge'; color = '#2E8B57'; }
          else if (low.includes('den') || low.includes('nhay') || low.includes('board') || low.includes('bo ')) { icon = 'lightbulb'; color = '#D4871C'; }
          else if (low.includes('chiller') || low.includes('vrv') || low.includes('cong nghiep')) { icon = 'factory'; color = '#546E7A'; }
          else if (low.includes('may lanh') || low.includes('dieu hoa')) { icon = 'snowflake'; color = '#3B76B8'; }
          return { icon, title, color, steps: [m[2].trim()] };
        }
        return { icon: 'clipboard', title: 'Hướng dẫn kiểm tra', color: b.color || '#0EA5E9', steps: [line] };
      });
    }
    return [{ icon: 'clipboard', title: 'Hướng dẫn gọi mã & đọc đèn', color: b.color || '#0EA5E9', steps: [raw] }];
  }

  function showBrandCheckTip(brandId) {
    const b = getBrandInfo(brandId);
    if (!b) return;
    document.getElementById('brandTipTitle').textContent = `Cách gọi mã & đọc đèn — ${b.name}`;
    const customActions = b.isCustom ? `
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button class="btn btn-secondary btn-block btn-icon-inline" id="btnEditCustomBrand">${uiSvg('edit')}<span>Sửa hãng</span></button>
        <button class="btn btn-danger btn-block btn-icon-inline" id="btnDeleteCustomBrand">${uiSvg('trash')}<span>Xóa hãng</span></button>
      </div>
    ` : '';

    const sections = parseBrandCheckSections(b);
    const sectionsHtml = sections.length
      ? `<div class="brand-tip-sections">
          ${sections.map(sec => `
            <div class="brand-tip-card" style="--tip-accent:${safeCssColor(sec.color || b.color, '#0EA5E9')};">
              <div class="brand-tip-card-head">
                <span class="brand-tip-card-icon">${renderIcon(sec.icon || 'clipboard', 'ui-svg ui-svg-sm')}</span>
                <span class="brand-tip-card-title">${escapeHtml(sec.title || 'Hướng dẫn')}</span>
              </div>
              <ul class="brand-tip-steps">
                ${(sec.steps || []).map(st => `<li>${escapeHtml(st)}</li>`).join('')}
              </ul>
            </div>
          `).join('')}
        </div>`
      : `<div class="brand-tip-empty">Chưa có hướng dẫn chi tiết cho hãng này.</div>`;

    document.getElementById('brandTipBody').innerHTML = `
      <div class="brand-tip-header">
        ${getBrandLogoHtml(b, 'brand-logo-inline')}
        <div class="brand-tip-meta">
          <div class="brand-tip-brand">${escapeHtml(b.name)}</div>
          ${b.category ? `<div class="brand-tip-cat">${escapeHtml(b.category)}</div>` : ''}
        </div>
      </div>
      ${sectionsHtml}
      <button class="btn btn-primary btn-block btn-icon-inline" id="btnFilterThisBrand">${uiSvg('search')}<span>Xem toàn bộ mã lỗi ${escapeHtml(b.name)}</span></button>
      ${customActions}
    `;

    document.getElementById('btnFilterThisBrand').addEventListener('click', () => {
      closeModal('brandTipModal');
      enterBrandSearch(b.id);
    });

    if (b.isCustom) {
      document.getElementById('btnEditCustomBrand').addEventListener('click', () => {
        closeModal('brandTipModal');
        openBrandModal(b);
      });
      document.getElementById('btnDeleteCustomBrand').addEventListener('click', async () => {
        if (await appConfirm(`Xóa hãng "${b.name}"? Các mã lỗi/cảm biến đã lưu vẫn được giữ nguyên.`, { danger: true })) {
          state.customBrands = state.customBrands.filter(x => x.id !== b.id);
          saveJSON(STORAGE_KEYS.CUSTOM_BRANDS, state.customBrands);
          if (state.selectedBrand === b.id) {
            state.selectedBrand = 'all';
            state.selectedSystem = 'all';
            state.selectedModel = 'all';
          }
          closeModal('brandTipModal');
          updateDevicePillsUI();
          renderBrandChips();
          renderSystemFilters();
          renderModelFilters();
          renderBrandsGrid();
          renderCodeList();
          showToast(`Đã xóa hãng ${b.name}`);
        }
      });
    }

    openModal('brandTipModal');
  }

  // ==================== TAB 3: TECHNICIAN TOOLS ====================
  const GAS_CATEGORIES = [
    { id: 'all', label: 'Tất cả' },
    { id: 'ac', label: 'Điều hoà / Chiller' },
    { id: 'fridge', label: 'Tủ lạnh / Ô tô' },
    { id: 'cold', label: 'Kho lạnh / CN' }
  ];

  const P_ATM_PSI = 14.696;

  function interpolatePsi(ptObj, temp) {
    if (ptObj[String(temp)] !== undefined) return ptObj[String(temp)];
    const keys = Object.keys(ptObj).map(Number).sort((a, b) => a - b);
    if (temp <= keys[0]) return ptObj[String(keys[0])];
    if (temp >= keys[keys.length - 1]) return ptObj[String(keys[keys.length - 1])];
    for (let i = 0; i < keys.length - 1; i++) {
      const t1 = keys[i], t2 = keys[i + 1];
      if (temp >= t1 && temp <= t2) {
        const p1 = ptObj[String(t1)], p2 = ptObj[String(t2)];
        const abs1 = p1 + P_ATM_PSI;
        const abs2 = p2 + P_ATM_PSI;
        if (abs1 > 0 && abs2 > 0) {
          const invT1 = 1 / (t1 + 273.15);
          const invT2 = 1 / (t2 + 273.15);
          const invT = 1 / (temp + 273.15);
          const lnP = Math.log(abs1) + ((invT - invT1) / (invT2 - invT1)) * (Math.log(abs2) - Math.log(abs1));
          return Math.exp(lnP) - P_ATM_PSI;
        }
        return p1 + ((temp - t1) / (t2 - t1)) * (p2 - p1);
      }
    }
    return 0;
  }

  function getActivePtMap(ref) {
    if (ref && ref.isBlend && state.ptPhase === 'bubble' && ref.ptBubble) {
      return ref.ptBubble;
    }
    return ref ? ref.pt : {};
  }

  function formatVacuumInHg(psi) {
    return `${Math.abs(psi * 2.03602).toFixed(1)} inHg CK`;
  }

  function getSafetyBadgeInfo(safetyStr) {
    const s = String(safetyStr || '').trim();
    const codeMatch = s.match(/^(A1|A2L|A2|A3|B1|B2L|B2|B3)/i);
    const code = codeMatch ? codeMatch[1].toUpperCase() : '—';
    let tone = 'safe-a1';
    if (code === 'A2L' || code === 'A2') tone = 'warn-a2l';
    else if (code === 'A3') tone = 'danger-a3';
    else if (code.startsWith('B')) tone = 'danger-b';
    return { code, tone };
  }

  function parseSuperheatRange(shStr) {
    const nums = String(shStr || '').match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) {
      return [parseFloat(nums[0]), parseFloat(nums[1])];
    }
    return [5, 8];
  }

  // Thứ tự gas: gas đang chọn lên đầu, rồi gas chọn gần đây, rồi mặc định.
  function orderedGases(allGases) {
    const seen = new Set();
    const out = [];
    const push = g => { if (g && allGases.includes(g) && !seen.has(g)) { seen.add(g); out.push(g); } };
    push(state.selectedGas);
    (Array.isArray(state.gasOrder) ? state.gasOrder : []).forEach(push);
    allGases.forEach(push);
    return out;
  }

  function selectGas(gas) {
    state.selectedGas = gas;
    state.gasOrder = [gas].concat((Array.isArray(state.gasOrder) ? state.gasOrder : []).filter(g => g !== gas));
    saveJSON(STORAGE_KEYS.GAS_ORDER, state.gasOrder);
    saveJSON(STORAGE_KEYS.GAS_SELECTED, gas);
    state.gasSelectorOpen = false; // chọn xong thu lại 1 dòng
    renderPTChartTool();
    const row = document.getElementById('gasPills');
    if (row) row.scrollLeft = 0; // gas được chọn ở đầu dòng
  }

  function renderPTChartTool() {
    const allRefs = window.HVAC_REFRIGERANTS || {};
    const allGases = Object.keys(allRefs);
    const catTabs = document.getElementById('gasCatTabs');
    const gasPills = document.getElementById('gasPills');
    const gasGrid = document.getElementById('gasPillsGrid');
    const expandBtn = document.getElementById('gasExpandBtn');
    const expandPanel = document.getElementById('gasExpandPanel');
    if (!gasPills) return;
    if (!allGases.includes(state.selectedGas)) state.selectedGas = allGases[0];

    // Thanh 1 dòng: gas đang chọn đầu tiên, vuốt ngang xem tiếp.
    gasPills.innerHTML = orderedGases(allGases).map(g => `
      <button type="button" class="gas-pill ${state.selectedGas === g ? 'active' : ''}" data-gas="${g}">${g}</button>
    `).join('');
    gasPills.querySelectorAll('.gas-pill').forEach(btn => {
      btn.addEventListener('click', () => selectGas(btn.dataset.gas));
    });

    // Nút trượt ra / thu lại lưới chọn gas đầy đủ.
    if (expandBtn && expandPanel) {
      expandPanel.hidden = !state.gasSelectorOpen;
      expandBtn.setAttribute('aria-expanded', state.gasSelectorOpen ? 'true' : 'false');
      expandBtn.classList.toggle('open', state.gasSelectorOpen);
      expandBtn.querySelector('span').textContent = state.gasSelectorOpen ? 'Thu gọn' : 'Chọn gas';
      expandBtn.onclick = () => {
        state.gasSelectorOpen = !state.gasSelectorOpen;
        renderPTChartTool();
      };
    }

    if (catTabs) {
      catTabs.innerHTML = GAS_CATEGORIES.map(cat => {
        const count = cat.id === 'all'
          ? allGases.length
          : allGases.filter(g => allRefs[g].category === cat.id).length;
        return `<button type="button" class="gas-cat-tab ${state.selectedGasCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}">${cat.label} (${count})</button>`;
      }).join('');
      catTabs.querySelectorAll('.gas-cat-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          state.selectedGasCategory = btn.dataset.cat; // chỉ lọc lưới, giữ gas đang chọn
          renderPTChartTool();
        });
      });
    }

    if (gasGrid) {
      const gases = state.selectedGasCategory === 'all'
        ? orderedGases(allGases)
        : orderedGases(allGases).filter(g => allRefs[g].category === state.selectedGasCategory);
      gasGrid.innerHTML = gases.map(g => `
        <button type="button" class="gas-pill ${state.selectedGas === g ? 'active' : ''}" data-gas="${g}">${g}</button>
      `).join('');
      gasGrid.querySelectorAll('.gas-pill').forEach(btn => {
        btn.addEventListener('click', () => selectGas(btn.dataset.gas));
      });
    }

    const ref = allRefs[state.selectedGas];
    if (!ref) return;

    const headEl = document.getElementById('gasSelectedHead');
    if (headEl) {
      const badge = getSafetyBadgeInfo(ref.safety);
      const isBlend = !!(ref.isBlend && ref.ptBubble);
      const dotColor = safeCssColor(ref.color, '#38BDF8');
      headEl.innerHTML = `
        <div class="gas-selected-row">
          <div class="gas-selected-title">
            <span class="gas-color-dot" style="background:${dotColor};"></span>
            <span>${escapeHtml(ref.name || state.selectedGas)}</span>
          </div>
          <span class="gas-safety-badge ${badge.tone}" title="${escapeHtml(ref.safety || '')}">ASHRAE ${escapeHtml(badge.code)}</span>
        </div>
        ${isBlend ? `
          <div class="pt-phase-wrap">
            <span class="pt-phase-hint">Gas hỗn hợp trượt nhiệt (${escapeHtml(ref.glide || '')}) • <strong>Dew</strong>: Superheat • <strong>Bubble</strong>: Subcooling</span>
            <div class="pt-phase-toggle">
              <button type="button" class="pt-phase-btn ${state.ptPhase === 'dew' ? 'active' : ''}" data-phase="dew">Sương (Dew)</button>
              <button type="button" class="pt-phase-btn ${state.ptPhase === 'bubble' ? 'active' : ''}" data-phase="bubble">Sôi (Bubble)</button>
            </div>
          </div>
        ` : ''}
      `;
      headEl.querySelectorAll('.pt-phase-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.ptPhase = btn.dataset.phase === 'bubble' ? 'bubble' : 'dew';
          renderPTChartTool();
        });
      });
    }

    const gwpText = ref.gwp !== undefined ? `GWP ${escapeHtml(String(ref.gwp))}` : '—';
    const glideVal = ref.glide && ref.glide !== '0 °C' ? ` • Trượt ${escapeHtml(ref.glide)}` : '';
    const shSub = ref.superheat ? escapeHtml(ref.superheat) : '5 – 8 °C';
    const scSub = ref.subcooling ? escapeHtml(ref.subcooling) : '—';

    document.getElementById('gasSpecs').innerHTML = `
      <div class="spec-box"><div class="spec-label">Áp hút chuẩn</div><div class="spec-val">${escapeHtml(ref.suctionNormal || '—')}</div></div>
      <div class="spec-box"><div class="spec-label">Áp đẩy chuẩn</div><div class="spec-val">${escapeHtml(ref.dischargeNormal || '—')}</div></div>
      <div class="spec-box"><div class="spec-label">Áp tĩnh (@30°C)</div><div class="spec-val">${escapeHtml(ref.staticNormal || '—')}</div></div>
      <div class="spec-box"><div class="spec-label">Dầu / Cách nạp</div><div class="spec-val">${escapeHtml(ref.oil || '—')}</div><div class="spec-sub">${escapeHtml(ref.chargeMode || '')}</div></div>
      <div class="spec-box"><div class="spec-label">An toàn &amp; GWP</div><div class="spec-val">${gwpText}${glideVal}</div><div class="spec-sub">${escapeHtml(ref.safety || '')}</div></div>
      <div class="spec-box"><div class="spec-label">Quá nhiệt / Quá lạnh</div><div class="spec-val">SH: ${shSub}</div><div class="spec-sub">SC: ${scSub}</div></div>
    `;

    const shLabel = document.getElementById('shSectionLabel');
    if (shLabel) {
      shLabel.textContent = ref.isBlend
        ? `Tính nhanh Quá nhiệt (Superheat) • tham chiếu Sương (Dew)`
        : `Tính nhanh Quá nhiệt (Superheat) • chuẩn ${ref.superheat || '5 – 8 °C'}`;
    }

    updatePTSliderValues();

    const activePt = getActivePtMap(ref);
    const noteEl = document.getElementById('ptTableNote');
    if (noteEl) {
      const phaseText = ref.isBlend && ref.ptBubble
        ? (state.ptPhase === 'bubble' ? 'Điểm sôi (Bubble — Subcooling)' : 'Điểm sương (Dew — Superheat)')
        : 'Bão hoà (Đơn chất / Cận đẳng phí)';
      const bandText = ref.category === 'ac'
        ? ' • Hàng nổi: 4–10°C (dàn lạnh điều hoà)'
        : (ref.category === 'cold' ? ' • Hàng nổi: -20 đến -5°C (kho lạnh)' : '');
      noteEl.innerHTML = `<strong>${escapeHtml(state.selectedGas)}</strong> — ${phaseText}${bandText}. Nguồn: CoolProp 7.2.0 / NIST.`;
    }

    const tbody = document.getElementById('ptTableBody');
    const temps = Object.keys(activePt).map(Number).sort((a, b) => a - b);
    tbody.innerHTML = temps.map(t => {
      const psi = activePt[String(t)];
      const bar = (psi * 0.0689476).toFixed(2);
      const mpa = (psi * 0.00689476).toFixed(2);
      const isHighlight = ref.category === 'ac'
        ? (t >= 4 && t <= 10)
        : (ref.category === 'cold' ? (t >= -20 && t <= -5) : false);
      const vacHtml = psi < 0 ? `<span class="pt-vac-tag">${formatVacuumInHg(psi)}</span>` : '';
      return `
        <tr class="${isHighlight ? 'highlight-row' : ''}">
          <td>${t}°C</td>
          <td>${psi.toFixed(1)}${vacHtml}</td>
          <td>${bar}</td>
          <td>${mpa}</td>
        </tr>
      `;
    }).join('');
  }

  function updatePTSliderValues() {
    const ref = (window.HVAC_REFRIGERANTS || {})[state.selectedGas];
    if (!ref) return;
    const t = Number(state.ptTemp);
    const slider = document.getElementById('ptTempSlider');
    if (slider) {
      const min = Number(slider.min || -20);
      const max = Number(slider.max || 55);
      const pct = Math.max(0, Math.min(100, ((t - min) / (max - min)) * 100));
      slider.style.setProperty('--range-pct', `${pct}%`);
    }
    const labelEl = document.getElementById('ptTempLabel');
    if (labelEl) {
      labelEl.textContent = ref.isBlend && ref.ptBubble
        ? (state.ptPhase === 'bubble' ? 'Nhiệt độ bão hòa — Sôi (Bubble) (°C)' : 'Nhiệt độ bão hòa — Sương (Dew) (°C)')
        : 'Nhiệt độ bão hòa (°C)';
    }
    const psi = interpolatePsi(getActivePtMap(ref), t);
    document.getElementById('ptTempDisplay').textContent = `${t} °C`;
    document.getElementById('ptPsiVal').textContent = psi.toFixed(1);
    const psiSub = document.getElementById('ptPsiSub');
    if (psiSub) {
      psiSub.textContent = psi < 0 ? formatVacuumInHg(psi) : '';
    }
    document.getElementById('ptBarVal').textContent = (psi * 0.0689476).toFixed(2);
    document.getElementById('ptMpaVal').textContent = (psi * 0.00689476).toFixed(2);
    updateSuperheat();
  }

  function updateSuperheat() {
    const input = document.getElementById('shMeasuredTemp');
    const out = document.getElementById('shResult');
    if (!input || !out) return;
    if (input.value === '') {
      out.textContent = 'Nhập nhiệt ống hút';
      out.style.color = 'var(--text-muted)';
      return;
    }
    const ref = (window.HVAC_REFRIGERANTS || {})[state.selectedGas];
    const [minSh, maxSh] = parseSuperheatRange(ref && ref.superheat);
    const measured = parseFloat(input.value);
    const tSat = Number(state.ptTemp);
    // Superheat luôn tham chiếu điểm sương (Dew) đối với gas hỗn hợp
    const sh = measured - tSat;
    let status = `Chuẩn (${minSh}–${maxSh}°C)`;
    let color = 'var(--success)';
    if (sh < Math.max(2, minSh - 1.5)) {
      status = 'Thấp (Nguy cơ ngập lỏng!)';
      color = 'var(--danger)';
    } else if (sh > maxSh + 2) {
      status = 'Cao (Thiếu gas / nghẹt)';
      color = 'var(--warning)';
    }
    const dewNote = (ref && ref.isBlend && state.ptPhase === 'bubble') ? ' (chuyển Dew để chính xác)' : '';
    out.textContent = `${sh.toFixed(1)}°C • ${status}${dewNote}`;
    out.style.color = color;
  }

  function initBTUConverter() {
    const btuEl = document.getElementById('convBtu');
    const hpEl = document.getElementById('convHp');
    const kwEl = document.getElementById('convKw');
    const rtEl = document.getElementById('convRt');

    function updateFromBtu(btu) {
      if (isNaN(btu) || btu < 0) return;
      hpEl.value = (btu / 9000).toFixed(2);
      kwEl.value = (btu / 3412.14).toFixed(2);
      rtEl.value = (btu / 12000).toFixed(2);
    }

    btuEl.addEventListener('input', () => updateFromBtu(parseFloat(btuEl.value)));
    hpEl.addEventListener('input', () => {
      const btu = parseFloat(hpEl.value) * 9000;
      if (!isNaN(btu)) {
        btuEl.value = Math.round(btu);
        kwEl.value = (btu / 3412.14).toFixed(2);
        rtEl.value = (btu / 12000).toFixed(2);
      }
    });
    kwEl.addEventListener('input', () => {
      const btu = parseFloat(kwEl.value) * 3412.14;
      if (!isNaN(btu)) {
        btuEl.value = Math.round(btu);
        hpEl.value = (btu / 9000).toFixed(2);
        rtEl.value = (btu / 12000).toFixed(2);
      }
    });
    rtEl.addEventListener('input', () => {
      const btu = parseFloat(rtEl.value) * 12000;
      if (!isNaN(btu)) {
        btuEl.value = Math.round(btu);
        hpEl.value = (btu / 9000).toFixed(2);
        kwEl.value = (btu / 3412.14).toFixed(2);
      }
    });

    const roomInput = document.getElementById('roomType');

    function getRoomFactorObj(val) {
      const list = window.HVAC_ROOM_FACTORS || [];
      return list.find(f => String(f.btuPerM3) === String(val)) || list[0] || { label: 'Phòng ngủ gia đình', btuPerM3: 200 };
    }

    function syncRoomTypeTrigger() {
      const f = getRoomFactorObj(roomInput.value);
      roomInput.value = String(f.btuPerM3);
      renderTriggerBadge('roomTypeTrigger', {
        icon: 'home',
        label: f.label,
        sub: `${f.btuPerM3} BTU/m³`
      });
    }

    let roomCalcMode = 'basic';
    const PRO_COEFF = {
      // U: W/m2K, shgc: he so buc xa mat troi qua kinh
      glass: { single: { u: 5.8, shgc: 0.82 }, double: { u: 2.8, shgc: 0.65 }, lowe: { u: 1.8, shgc: 0.35 } },
      sunWm2: { none: 50, north: 150, south: 300, eastwest: 550 },
      shade: { none: 1, curtain: 0.55, external: 0.3 },
      wallU: { brick100: 2.6, brick200: 1.9, concrete: 2.4, panel: 0.6, metal: 4.5 },
      roofU: { above: 0.8, insulated: 0.6, concrete: 2.2, metal: 4.2 },
      ach: { tight: 0.5, normal: 1, leaky: 2 }
    };
    function proNum(id, min, max) {
      let v = parseFloat(document.getElementById(id).value);
      if (isNaN(v)) v = 0;
      return Math.min(max, Math.max(min, v));
    }
    function calcRoomPro(l, w, h) {
      const area = l * w, vol = area * h;
      const dT = Math.max(0, proNum('proTempOut', 0, 60) - proNum('proTempIn', 0, 40));
      const g = PRO_COEFF.glass[document.getElementById('proGlassType').value] || PRO_COEFF.glass.single;
      const glassArea = proNum('proGlassArea', 0, 500);
      const glassW = glassArea * g.u * dT
        + glassArea * g.shgc * (PRO_COEFF.sunWm2[document.getElementById('proSun').value] || 0)
          * (PRO_COEFF.shade[document.getElementById('proShade').value] ?? 1);
      const wallW = proNum('proWallArea', 0, 1000)
        * (PRO_COEFF.wallU[document.getElementById('proWallType').value] || 1.9) * dT;
      const roofType = document.getElementById('proRoofType').value;
      const roofW = area * (PRO_COEFF.roofU[roofType] || 0.8) * (roofType === 'above' ? dT / 2 : dT);
      const peopleW = proNum('proPeople', 0, 200) * 150; // nhiet hien + an moi nguoi
      const devicesW = proNum('proDevices', 0, 100000);
      const infiltrationW = vol * (PRO_COEFF.ach[document.getElementById('proInfiltration').value] || 1) * 0.45 * dT;
      const parts = [
        ['Vách kính (truyền nhiệt + bức xạ)', glassW],
        ['Tường ngoài', wallW],
        ['Trần / mái', roofW],
        ['Người', peopleW],
        ['Đèn + thiết bị', devicesW],
        ['Gió lọt', infiltrationW]
      ];
      const subtotalW = parts.reduce((sum, part) => sum + part[1], 0);
      const totalW = subtotalW * (1 + proNum('proReserve', 0, 30) / 100);
      const neededBtu = Math.round(totalW * 3.41214);
      const stdSizes = [9000, 12000, 18000, 24000, 28000, 36000, 48000, 60000];
      const recommended = stdSizes.find(size => size >= neededBtu) || (Math.ceil(neededBtu / 6000) * 6000);
      const rows = parts.map(([label, watts]) => {
        const pct = subtotalW > 0 ? (watts / subtotalW * 100) : 0;
        return `<div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px;margin-top:4px;"><span>${label}</span><strong>${Math.round(watts * 3.41214).toLocaleString('vi-VN')} BTU/h (${pct.toFixed(0)}%)</strong></div>`
          + `<div style="height:5px;background:var(--border);border-radius:3px;overflow:hidden;"><div style="height:100%;width:${pct.toFixed(1)}%;background:var(--primary);"></div></div>`;
      }).join('');
      document.getElementById('roomResult').innerHTML = `
        <div style="font-size:12.5px;color:var(--text-secondary);">Diện tích: <strong>${area.toFixed(1)} m²</strong> • Thể tích: <strong>${vol.toFixed(1)} m³</strong> • ΔT: <strong>${dT.toFixed(0)}°C</strong></div>
        <div style="font-size:17px;font-weight:800;margin:6px 0;color:var(--primary-strong);">Công suất cần: ${neededBtu.toLocaleString('vi-VN')} BTU/h (${(totalW / 1000).toFixed(2)} kW lạnh)</div>
        <div style="font-size:13px;">Khuyên dùng máy: <strong>${recommended.toLocaleString('vi-VN')} BTU (~${(recommended / 9000).toFixed(1)} HP)</strong></div>
        <div style="margin-top:8px;">${rows}</div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:8px;">Đã gồm hệ số dự phòng. Ước tính khảo sát nhanh theo hệ số U/SHGC tham khảo, không thay thiết kế chuyên nghiệp.</div>
      `;
    }

    function calcRoom() {
      const l = parseFloat(document.getElementById('roomL').value) || 0;
      const w = parseFloat(document.getElementById('roomW').value) || 0;
      const h = parseFloat(document.getElementById('roomH').value) || 0;
      if (roomCalcMode === 'pro') { calcRoomPro(l, w, h); return; }
      const factor = parseFloat(roomInput.value) || 200;
      const area = l * w;
      const vol = area * h;
      const neededBtu = Math.round(vol * factor);

      const stdSizes = [9000, 12000, 18000, 24000, 28000, 36000, 48000, 60000];
      const recommended = stdSizes.find(s => s >= neededBtu) || (Math.ceil(neededBtu / 6000) * 6000);
      const hpRec = (recommended / 9000).toFixed(1);

      document.getElementById('roomResult').innerHTML = `
        <div style="font-size:12.5px;color:var(--text-secondary);">Diện tích: <strong>${area.toFixed(1)} m²</strong> • Thể tích: <strong>${vol.toFixed(1)} m³</strong></div>
        <div style="font-size:17px;font-weight:800;margin:6px 0;color:var(--primary-strong);">
          Công suất cần: ${neededBtu.toLocaleString('vi-VN')} BTU/h
        </div>
        <div style="font-size:13px;">
          Khuyên dùng máy: <strong>${recommended.toLocaleString('vi-VN')} BTU (~${hpRec} HP)</strong>
        </div>
      `;
    }

    document.getElementById('roomTypeTrigger').addEventListener('click', () => {
      const opts = (window.HVAC_ROOM_FACTORS || []).map(f => ({
        value: String(f.btuPerM3),
        label: f.label,
        sub: `Hệ số tải lạnh: ${f.btuPerM3} BTU/m³`,
        icon: 'home'
      }));
      openPickerSheet({
        title: 'Chọn loại không gian',
        subtitle: 'Tự động tính tải lạnh theo thể tích phòng',
        searchable: false,
        selectedValue: String(roomInput.value),
        options: opts,
        onSelect: (val) => {
          roomInput.value = val;
          syncRoomTypeTrigger();
          calcRoom();
        }
      });
    });

    ['roomL', 'roomW', 'roomH'].forEach(id => {
      document.getElementById(id).addEventListener('input', calcRoom);
      document.getElementById(id).addEventListener('change', calcRoom);
    });
    document.querySelectorAll('#roomCalcModeTabs .sub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        roomCalcMode = btn.dataset.roomMode;
        document.querySelectorAll('#roomCalcModeTabs .sub-tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('roomBasicPanel').style.display = roomCalcMode === 'basic' ? 'block' : 'none';
        document.getElementById('roomProPanel').style.display = roomCalcMode === 'pro' ? 'block' : 'none';
        calcRoom();
      });
    });
    ['proTempOut','proTempIn','proGlassArea','proGlassType','proSun','proShade','proWallArea','proWallType','proRoofType','proPeople','proDevices','proInfiltration','proReserve'].forEach(id => {
      document.getElementById(id).addEventListener('input', calcRoom);
      document.getElementById(id).addEventListener('change', calcRoom);
    });
    syncRoomTypeTrigger();
    calcRoom();
  }

  function switchNtcTab(key) {
    state.activeNtcTab = key;
    document.querySelectorAll('#ntcSubTabs .sub-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.ntc === key);
    });
    ['ac', 'fridge', 'other', 'table'].forEach(k => {
      const panel = document.getElementById('ntc-panel-' + k);
      if (panel) panel.style.display = (k === key) ? 'block' : 'none';
    });
  }

  function renderSensorNotesList(containerEl, specs) {
    if (!containerEl) return;
    if (!specs.length) {
      containerEl.innerHTML = '';
      return;
    }
    containerEl.innerHTML = specs.map(s => {
      const devBadge = s.deviceType && s.deviceType !== 'ac' && s.deviceType !== 'fridge'
        ? `<span class="sys-tag icon-inline">${renderIcon(getDeviceInfo(s.deviceType).icon)}<span>${escapeHtml(getDeviceInfo(s.deviceType).label)}</span></span>`
        : '';
      const actions = s.isCustom ? `
        <div class="mini-actions">
          <span class="custom-badge">Tự thêm</span>
          <button type="button" class="btn-mini btn-icon-inline" data-edit-sensor="${escapeHtml(s.id)}">${uiSvg('edit')}<span>Sửa</span></button>
          <button type="button" class="btn-mini danger btn-icon-inline" data-del-sensor="${escapeHtml(s.id)}" aria-label="Xóa">${uiSvg('trash')}</button>
        </div>
      ` : '';
      return `
        <div class="sensor-note-card">
          <div class="sensor-note-head">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="color:var(--text);">${escapeHtml(s.brand)}</strong>
              ${devBadge}
            </div>
            ${actions}
          </div>
          ${s.note ? `<div>${escapeHtml(s.note)}</div>` : ''}
        </div>
      `;
    }).join('');

    containerEl.querySelectorAll('[data-edit-sensor]').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = (state.customSensors || []).find(x => x.id === btn.dataset.editSensor);
        if (found) openSensorModal(found);
      });
    });
    containerEl.querySelectorAll('[data-del-sensor]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const found = (state.customSensors || []).find(x => x.id === btn.dataset.delSensor);
        if (found && await appConfirm(`Xóa trị số cảm biến tự thêm của hãng "${found.brandName || found.brand}"?`, { danger: true })) {
          state.customSensors = state.customSensors.filter(x => x.id !== found.id);
          saveJSON(STORAGE_KEYS.CUSTOM_SENSORS, state.customSensors);
          renderNTCTable();
          showToast('Đã xóa trị số cảm biến');
        }
      });
    });
  }

  function renderNTCTable() {
    const customList = state.customSensors || [];
    const formatCustomName = (s) => {
      const bName = s.brandId ? getBrandInfo(s.brandId).name : (s.brandName || 'Hãng khác');
      return s.isCustom ? `${bName} (tự thêm)` : bName;
    };

    // 1. Bảng đầu dò Điều hòa theo hãng
    const acBody = document.getElementById('acSensorTableBody');
    const acNotes = document.getElementById('acSensorNotes');
    const customAc = customList.filter(s => s.deviceType === 'ac').map(s => ({
      ...s,
      brand: s.brandId ? getBrandInfo(s.brandId).name : s.brandName,
      displayBrand: formatCustomName(s),
      room: s.col1 || '—',
      indoorCoil: s.col2 || '—',
      outdoor: s.col3 || '—',
      discharge: s.col4 || '—',
      suction: s.col5 || '—'
    }));
    const allAcSpecs = [...customAc, ...(window.AC_SENSOR_SPECS || [])];

    if (acBody) {
      acBody.innerHTML = allAcSpecs.map(s => `
        <tr>
          <td style="text-align:left;font-family:inherit;font-weight:700;color:var(--primary-strong);">
            ${escapeHtml(s.displayBrand || s.brand)}
            ${s.model ? `<div style="font-size:10.5px;color:var(--text-secondary);font-weight:600;">${escapeHtml(s.model)}</div>` : ''}
          </td>
          <td>${escapeHtml(s.discharge || '—')}</td>
          <td>${escapeHtml(s.suction || '—')}</td>
          <td>${escapeHtml(s.outdoor || '—')}</td>
          <td>${escapeHtml(s.indoorCoil || '—')}</td>
          <td>${escapeHtml(s.room || '—')}</td>
        </tr>
      `).join('');
      const allAcNotes = [...customAc.filter(s => s.note), ...(window.AC_SENSOR_NOTES || [])];
      renderSensorNotesList(acNotes, allAcNotes);
    }

    // 2. Bảng đầu dò Tủ lạnh theo hãng
    const frBody = document.getElementById('fridgeSensorTableBody');
    const frNotes = document.getElementById('fridgeSensorNotes');
    const customFridge = customList.filter(s => s.deviceType === 'fridge').map(s => ({
      ...s,
      brand: s.brandId ? getBrandInfo(s.brandId).name : s.brandName,
      displayBrand: formatCustomName(s),
      freezer: s.col1 || '—',
      fridge: s.col2 || '—',
      defrost: s.col3 || '—',
      atZero: s.col4 || '—'
    }));
    const allFridgeSpecs = [...customFridge, ...(window.FRIDGE_SENSOR_SPECS || [])];

    if (frBody) {
      frBody.innerHTML = allFridgeSpecs.map(s => `
        <tr>
          <td style="text-align:left;font-family:inherit;font-weight:700;color:#34D399;">
            ${escapeHtml(s.displayBrand || s.brand)}
            ${s.model ? `<div style="font-size:10.5px;color:var(--text-secondary);font-weight:600;">${escapeHtml(s.model)}</div>` : ''}
          </td>
          <td>${escapeHtml(s.freezer)}</td>
          <td>${escapeHtml(s.fridge)}</td>
          <td>${escapeHtml(s.defrost)}</td>
          <td>${escapeHtml(s.atZero)}</td>
        </tr>
      `).join('');
      renderSensorNotesList(frNotes, allFridgeSpecs);
    }

    // 3. Bảng đầu dò Máy giặt & Thiết bị khác
    const otherBody = document.getElementById('otherSensorTableBody');
    const otherNotes = document.getElementById('otherSensorNotes');
    const otherSpecs = customList.filter(s => s.deviceType !== 'ac' && s.deviceType !== 'fridge').map(s => ({
      ...s,
      brand: s.brandId ? getBrandInfo(s.brandId).name : s.brandName
    }));
    if (otherBody) {
      if (!otherSpecs.length) {
        otherBody.innerHTML = `
          <tr>
            <td colspan="5" style="padding:14px 8px;color:var(--text-muted);font-family:inherit;">
              Chưa có trị số tự thêm cho Máy giặt / thiết bị khác. Bấm <strong>"＋ Thêm trị số"</strong> ở trên để lưu thông số đầu dò của hãng bạn hay làm.
            </td>
          </tr>
        `;
      } else {
        otherBody.innerHTML = otherSpecs.map(s => {
          const dev = getDeviceInfo(s.deviceType);
          return `
            <tr>
              <td style="text-align:left;font-family:inherit;font-weight:700;color:#A78BFA;">
                ${escapeHtml(s.brand)}
                <div class="icon-inline" style="font-size:10.5px;color:var(--text-secondary);font-weight:600;">${renderIcon(dev.icon)}<span>${escapeHtml(dev.label)}</span></div>
              </td>
              <td>${escapeHtml(s.col1 || '—')}</td>
              <td>${escapeHtml(s.col2 || '—')}</td>
              <td>${escapeHtml(s.col3 || '—')}</td>
              <td>${escapeHtml(s.col4 || '—')}</td>
            </tr>
          `;
        }).join('');
      }
      renderSensorNotesList(otherNotes, otherSpecs);
    }

    // 4. Bảng đối chiếu Nhiệt độ - Điện trở NTC (-15°C → 50°C)
    const tbody = document.getElementById('ntcTableBody');
    if (tbody) {
      tbody.innerHTML = (window.HVAC_NTC_TABLE || []).map(row => `
        <tr class="${row.temp === 25 ? 'highlight-row' : ''}">
          <td>${row.temp}°C</td>
          <td>${row.r2k.toFixed(1)}</td>
          <td>${row.r5k.toFixed(1)}</td>
          <td>${row.r10k.toFixed(1)}</td>
          <td>${row.r15k.toFixed(1)}</td>
          <td>${row.r20k.toFixed(1)}</td>
          <td>${row.r50k.toFixed(1)}</td>
        </tr>
      `).join('');
    }
  }

  // ==================== TAB 4: NOTEBOOK (FAV / HISTORY / CUSTOM) ====================
  function renderNotebook() {
    const actionsEl = document.getElementById('notebookActions');
    const listEl = document.getElementById('notebookList');
    let items = [];

    if (state.activeNotebookSub === 'favorites') {
      actionsEl.innerHTML = '';
      items = state.favorites.map(findCodeById).filter(Boolean);
      if (!items.length) {
        listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">${uiSvg('star', 'ui-svg ui-svg-lg')}</div><p>Chưa có mã lỗi yêu thích nào.</p><p style="font-size:13px;margin-top:5px;">Mở bất kỳ mã lỗi nào và bấm "Yêu thích" để lưu lại dùng nhanh.</p></div>`;
        return;
      }
    } else if (state.activeNotebookSub === 'history') {
      actionsEl.innerHTML = state.history.length
        ? `<button class="btn btn-danger btn-block btn-icon-inline" id="btnClearHistory">${uiSvg('trash')}<span>Xóa lịch sử tra cứu (${state.history.length})</span></button>`
        : '';
      const clrBtn = document.getElementById('btnClearHistory');
      if (clrBtn) {
        clrBtn.addEventListener('click', async () => {
          if (!await appConfirm(`Xóa toàn bộ lịch sử tra cứu (${state.history.length} mục)?`, { danger: true })) return;
          state.history = [];
          saveJSON(STORAGE_KEYS.HISTORY, []);
          renderNotebook();
          renderHomeRecent();
          showToast('Đã xóa lịch sử tra cứu');
        });
      }
      items = state.history.map(findCodeById).filter(Boolean);
      if (!items.length) {
        listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">${uiSvg('clock', 'ui-svg ui-svg-lg')}</div><p>Lịch sử tra cứu trống.</p></div>`;
        return;
      }
    } else if (state.activeNotebookSub === 'tips') {
      renderTipsSection(actionsEl, listEl);
      return;
    } else if (state.activeNotebookSub === 'customers') {
      actionsEl.innerHTML = '';
      if (window.HVAC_QUOTE && window.HVAC_QUOTE.renderCustomers) window.HVAC_QUOTE.renderCustomers(listEl);
      return;
    } else if (state.activeNotebookSub === 'materials') {
      actionsEl.innerHTML = '';
      if (window.HVAC_QUOTE && window.HVAC_QUOTE.renderMaterials) window.HVAC_QUOTE.renderMaterials(listEl);
      return;
    } else {
      actionsEl.innerHTML = `
        <button class="btn btn-primary" style="flex:1;" id="btnAddCustomFromTab">＋ Thêm mã lỗi mới</button>
        <button class="btn btn-secondary btn-icon-inline" id="btnOpenBackupFromTab">${uiSvg('qr')}<span>QR Sao lưu</span></button>
      `;
      document.getElementById('btnAddCustomFromTab').addEventListener('click', () => openCustomCodeModal(null));
      document.getElementById('btnOpenBackupFromTab').addEventListener('click', () => openBackupModal('export'));

      items = state.customCodes.map(c => ({ ...c, deviceType: inferDeviceType(c) }));
      if (!items.length) {
        listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">${uiSvg('wrench', 'ui-svg ui-svg-lg')}</div><p>Bạn chưa tự thêm mã lỗi riêng nào.</p><p style="font-size:13px;margin-top:5px;">Lưu lại các mã lỗi hiếm gặp ngoài công trường để tra cứu lại chỉ trong 1 giây!</p></div>`;
        return;
      }
    }

    listEl.innerHTML = items.map(buildCodeCardHTML).join('');
    bindCardClicks(listEl);
  }

  function getAllTips() {
    const builtIn = Array.isArray(window.HVAC_TIPS) ? window.HVAC_TIPS : [];
    const custom = Array.isArray(state.customTips) ? state.customTips.map(t => ({ ...t, isCustom: true })) : [];
    return [...custom, ...builtIn];
  }

  function openTipModal(tipObj) {
    const form = document.getElementById('tipForm');
    if (!form) return;
    form.reset();
    const isEdit = !!(tipObj && tipObj.id);
    document.getElementById('tipModalTitle').textContent = isEdit ? 'Chỉnh sửa mẹo hay' : 'Thêm mẹo hay mới';
    document.getElementById('tfId').value = isEdit ? tipObj.id : '';
    document.getElementById('tfCategory').value = isEdit ? (tipObj.category || 'ac') : (state.activeTipCategory !== 'all' ? state.activeTipCategory : 'ac');
    document.getElementById('tfTitle').value = isEdit ? (tipObj.title || '') : '';
    document.getElementById('tfSummary').value = isEdit ? (tipObj.summary || '') : '';
    document.getElementById('tfSteps').value = isEdit ? (tipObj.steps || []).join('\n') : '';
    document.getElementById('tfNote').value = isEdit ? (tipObj.note || '') : '';
    document.getElementById('tfTags').value = isEdit ? (tipObj.tags || []).join(', ') : '';
    openModal('tipModal');
  }

  function handleTipFormSubmit(e) {
    e.preventDefault();
    const title = document.getElementById('tfTitle').value.trim();
    const stepsRaw = document.getElementById('tfSteps').value;
    const steps = stepsRaw.split('\n').map(x => x.trim()).filter(Boolean);
    if (!title || !steps.length) {
      showToast('Vui lòng nhập tiêu đề và ít nhất 1 bước thực hiện');
      return;
    }
    const editId = document.getElementById('tfId').value.trim();
    const tipObj = {
      id: editId || `custom_tip_${Date.now().toString(36)}`,
      category: document.getElementById('tfCategory').value || 'ac',
      title,
      summary: document.getElementById('tfSummary').value.trim(),
      steps,
      note: document.getElementById('tfNote').value.trim(),
      tags: document.getElementById('tfTags').value.split(',').map(x => x.trim()).filter(Boolean),
      isCustom: true
    };
    if (editId) {
      state.customTips = (state.customTips || []).map(x => x.id === editId ? tipObj : x);
    } else {
      state.customTips = [tipObj, ...(state.customTips || [])];
    }
    state.openTipId = tipObj.id;
    saveJSON(STORAGE_KEYS.CUSTOM_TIPS, state.customTips);
    closeModal('tipModal');
    renderNotebook();
    showToast(editId ? 'Đã cập nhật mẹo hay' : 'Đã thêm mẹo hay mới');
    nativeVibrate();
  }

  function renderTipsSection(actionsEl, listEl) {
    const tips = getAllTips();
    const cats = Array.isArray(window.HVAC_TIP_CATEGORIES)
      ? window.HVAC_TIP_CATEGORIES
      : [{ id: 'all', label: 'Tất cả' }];

    actionsEl.innerHTML = `
      <div class="tips-toolbar">
        <div class="tips-search-row">
          <div class="tips-search-wrap">
            ${uiSvg('search', 'ui-svg ui-svg-xs tips-search-icon')}
            <input type="search" id="tipsSearchInput" class="form-control tips-search-input" placeholder="Tìm mẹo sửa chữa, từ khoá..." value="${escapeHtml(state.tipQuery || '')}" />
          </div>
          <button type="button" class="btn btn-primary btn-icon-inline tips-add-btn" id="btnAddTipFromTab">
            ${uiSvg('plus')}<span>Thêm mẹo</span>
          </button>
        </div>
        <div class="tips-cat-tabs" id="tipsCatTabs">
          ${cats.map(c => {
            const count = c.id === 'all' ? tips.length : tips.filter(t => t.category === c.id).length;
            return `<button type="button" class="tips-cat-tab ${state.activeTipCategory === c.id ? 'active' : ''}" data-tip-cat="${escapeHtml(c.id)}">${escapeHtml(c.label)} (${count})</button>`;
          }).join('')}
        </div>
      </div>
    `;

    const addBtn = document.getElementById('btnAddTipFromTab');
    if (addBtn) addBtn.addEventListener('click', () => openTipModal(null));

    const searchInput = document.getElementById('tipsSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.tipQuery = searchInput.value;
        renderTipsList(listEl, tips, cats);
      });
    }

    const tabsWrap = document.getElementById('tipsCatTabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('.tips-cat-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeTipCategory = btn.dataset.tipCat;
          tabsWrap.querySelectorAll('.tips-cat-tab').forEach(b => b.classList.toggle('active', b === btn));
          renderTipsList(listEl, tips, cats);
        });
      });
    }

    renderTipsList(listEl, tips, cats);
  }

  function renderTipsList(listEl, tips, cats) {
    const catMap = {};
    cats.forEach(c => { catMap[c.id] = c.label; });
    const q = normalizeVi(state.tipQuery || '');

    const filtered = tips.filter(t => {
      if (state.activeTipCategory !== 'all' && t.category !== state.activeTipCategory) return false;
      if (!q) return true;
      const hay = normalizeVi(`${t.title} ${t.summary || ''} ${(t.steps || []).join(' ')} ${t.note || ''} ${(t.tags || []).join(' ')}`);
      return hay.includes(q);
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state"><p>Không tìm thấy mẹo phù hợp với từ khoá "${escapeHtml(state.tipQuery)}".</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.map(t => {
      const isOpen = state.openTipId === t.id;
      const catLabel = catMap[t.category] || 'Kinh nghiệm';
      return `
        <article class="tip-card ${isOpen ? 'open' : ''}" data-tip-id="${escapeHtml(t.id)}">
          <button type="button" class="tip-card-head" aria-expanded="${isOpen ? 'true' : 'false'}">
            <div class="tip-card-head-main">
              <div class="tip-badge-row">
                <span class="tip-cat-badge cat-${escapeHtml(t.category)}">${escapeHtml(catLabel)}</span>
                ${t.isCustom ? '<span class="custom-badge">Tự thêm</span>' : ''}
              </div>
              <span class="tip-card-title">${escapeHtml(t.title)}</span>
              ${t.summary ? `<span class="tip-card-summary">${escapeHtml(t.summary)}</span>` : ''}
            </div>
            <span class="tip-chevron" aria-hidden="true">${uiSvg('chevronDown')}</span>
          </button>
          ${isOpen ? `
            <div class="tip-card-body">
              <ol class="tip-steps">
                ${(t.steps || []).map(st => `<li>${escapeHtml(st)}</li>`).join('')}
              </ol>
              ${t.note ? `<div class="tip-note-box"><strong>Lưu ý:</strong> ${escapeHtml(t.note)}</div>` : ''}
              <div class="tip-card-foot">
                ${t.isCustom ? `
                  <button type="button" class="tip-copy-btn" data-edit-tip="${escapeHtml(t.id)}">${uiSvg('edit')}<span>Sửa</span></button>
                  <button type="button" class="tip-copy-btn danger" data-del-tip="${escapeHtml(t.id)}">${uiSvg('trash')}<span>Xóa</span></button>
                ` : ''}
                <button type="button" class="tip-copy-btn" data-copy-tip="${escapeHtml(t.id)}">${uiSvg('copy')}<span>Sao chép</span></button>
              </div>
            </div>
          ` : ''}
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('.tip-card-head').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.tip-card');
        const id = card ? card.dataset.tipId : null;
        state.openTipId = (state.openTipId === id) ? null : id;
        renderTipsList(listEl, tips, cats);
      });
    });

    listEl.querySelectorAll('[data-edit-tip]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = (state.customTips || []).find(x => x.id === btn.dataset.editTip);
        if (found) openTipModal(found);
      });
    });

    listEl.querySelectorAll('[data-del-tip]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const found = (state.customTips || []).find(x => x.id === btn.dataset.delTip);
        if (found && await appConfirm(`Xóa mẹo tự thêm "${found.title}"?`, { danger: true })) {
          state.customTips = (state.customTips || []).filter(x => x.id !== found.id);
          if (state.openTipId === found.id) state.openTipId = null;
          saveJSON(STORAGE_KEYS.CUSTOM_TIPS, state.customTips);
          renderNotebook();
          showToast('Đã xóa mẹo hay');
        }
      });
    });

    listEl.querySelectorAll('[data-copy-tip]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const t = tips.find(x => x.id === btn.dataset.copyTip);
        if (!t) return;
        const text = [
          `[${catMap[t.category] || 'Mẹo hay'}] ${t.title}`,
          t.summary || '',
          ...(t.steps || []).map((st, idx) => `${idx + 1}. ${st}`),
          t.note ? `Lưu ý: ${t.note}` : ''
        ].filter(Boolean).join('\n');
        nativeCopy(text, 'Đã sao chép mẹo sửa chữa');
      });
    });
  }

  // ==================== CUSTOM BOTTOM-SHEET PICKER ENGINE ====================
  function renderTriggerBadge(triggerId, { icon, color, label, sub }) {
    const btn = document.getElementById(triggerId);
    if (!btn) return;
    const badgeContent = color
      ? `<span class="picker-dot" style="background:${safeCssColor(color)}"></span>`
      : renderIcon(icon || 'gear');
    btn.innerHTML = `
      <div class="picker-trigger-left">
        <span class="picker-badge">${badgeContent}</span>
        <div class="picker-text">
          <span class="picker-val">${escapeHtml(label || '')}</span>
          ${sub ? `<span class="picker-sub">${escapeHtml(sub)}</span>` : ''}
        </div>
      </div>
      <span class="picker-chevron">${uiSvg('chevronDown')}</span>
    `;
  }

  function openPickerSheet(config) {
    const {
      title = 'Chọn mục',
      subtitle = '',
      searchable = false,
      selectedValue = '',
      options = [],
      addLabel = '',
      onAdd = null,
      onSearchAdd = null,
      onSelect = null
    } = config;

    document.getElementById('pickerTitle').textContent = title;
    document.getElementById('pickerSubtitle').textContent = subtitle;

    const searchWrap = document.getElementById('pickerSearchWrap');
    const searchInput = document.getElementById('pickerSearchInput');
    const showSearch = searchable || options.length >= 6;
    searchWrap.style.display = showSearch ? 'block' : 'none';
    searchInput.value = '';

    const footerEl = document.getElementById('pickerFooter');
    if (addLabel && onAdd) {
      footerEl.style.display = 'block';
      footerEl.innerHTML = `<button type="button" class="btn btn-primary btn-block" id="btnPickerFooterAdd">${escapeHtml(addLabel)}</button>`;
      document.getElementById('btnPickerFooterAdd').addEventListener('click', () => {
        closeModal('pickerModal');
        onAdd();
      });
    } else {
      footerEl.style.display = 'none';
      footerEl.innerHTML = '';
    }

    const listEl = document.getElementById('pickerOptionsList');

    function renderOptions(query) {
      const q = normalizeVi(query);
      const filtered = q
        ? options.filter(o => normalizeVi(`${o.label} ${o.sub || ''}`).includes(q))
        : options;

      let html = filtered.map(o => {
        const isSel = String(o.value) === String(selectedValue);
        const iconHtml = o.color
          ? `<span class="picker-dot" style="background:${safeCssColor(o.color)}"></span>`
          : renderIcon(o.icon || 'wrench', 'ui-svg ui-svg-sm');
        return `
          <button type="button" class="picker-option ${isSel ? 'selected' : ''}" data-opt-val="${escapeHtml(o.value)}">
            <div class="picker-option-left">
              <span class="picker-option-icon">${iconHtml}</span>
              <div style="min-width:0;flex:1;">
                <div class="picker-option-title">
                  <span>${escapeHtml(o.label)}</span>
                  ${o.badge ? `<span class="custom-badge">${escapeHtml(o.badge)}</span>` : ''}
                </div>
                ${o.sub ? `<div class="picker-option-sub">${escapeHtml(o.sub)}</div>` : ''}
              </div>
            </div>
            <span class="picker-check">${uiSvg('check')}</span>
          </button>
        `;
      }).join('');

      if (q && onSearchAdd && !filtered.some(o => normalizeVi(o.label) === q)) {
        html += `
          <button type="button" class="btn btn-secondary btn-block" id="btnPickerQuickCreate" style="margin-top:4px;">
            ＋ Thêm mới "${escapeHtml(query.trim())}"
          </button>
        `;
      } else if (!filtered.length) {
        html = `<div style="text-align:center;padding:24px 10px;color:var(--text-muted);font-size:13px;">Không tìm thấy lựa chọn phù hợp.</div>`;
      }

      listEl.innerHTML = html;

      listEl.querySelectorAll('.picker-option').forEach(btn => {
        btn.addEventListener('click', () => {
          nativeVibrate();
          closeModal('pickerModal');
          if (onSelect) onSelect(btn.dataset.optVal);
        });
      });

      const quickBtn = document.getElementById('btnPickerQuickCreate');
      if (quickBtn && onSearchAdd) {
        quickBtn.addEventListener('click', () => {
          closeModal('pickerModal');
          onSearchAdd(query.trim());
        });
      }
    }

    searchInput.oninput = () => renderOptions(searchInput.value);
    renderOptions('');
    openModal('pickerModal');
  }

  function buildDevicePickerOptions(brandId, selectedValue) {
    const brandDevices = brandId ? brandDeviceTypes(brandId) : [];
    return getDeviceList()
      .filter(d => !brandDevices.length || brandDevices.includes(d.id)
        || d.id === selectedValue)
      .map(d => ({
      value: d.id,
      label: d.label,
      icon: d.icon,
      sub: d.isCustom ? 'Loại thiết bị tự thêm' : 'Danh mục chuẩn hệ thống',
      badge: d.isCustom ? 'Tự thêm' : ''
    }));
  }

  function buildBrandPickerOptions(deviceId, selectedValue) {
    const allCodes = getAllCodes();
    return getAllBrands()
      .filter(b => !deviceId || b.id === selectedValue
        || brandDeviceTypes(b.id).includes(deviceId))
      .map(b => {
      const devLabels = brandDeviceTypes(b.id).map(id => getDeviceInfo(id).label).join(' • ');
      const realCount = countRealCodes(allCodes.filter(c => c.brand === b.id));
      return {
        value: b.id,
        label: b.name,
        color: b.color,
        sub: `${devLabels || b.category || 'Hãng thiết bị'} • ${formatViNumber(realCount)} mã`,
        badge: b.isCustom ? 'Tự thêm' : ''
      };
    });
  }

  // ==================== CUSTOM BRAND & DEVICE MODALS ====================
  let onBrandSavedCallback = null;
  let onDeviceSavedCallback = null;

  function openBrandModal(existingBrand, onSaved, prefillName) {
    onBrandSavedCallback = onSaved || null;
    document.getElementById('brandForm').reset();
    document.getElementById('bfId').value = existingBrand ? existingBrand.id : '';
    document.getElementById('brandModalTitle').textContent = existingBrand
      ? `Sửa hãng ${existingBrand.name}`
      : 'Thêm hãng mới';
    document.getElementById('bfName').value = existingBrand ? existingBrand.name : (prefillName || '');
    document.getElementById('bfCheckMethod').value = existingBrand ? (existingBrand.checkMethod || '') : '';

    const activeColor = existingBrand ? existingBrand.color : BRAND_COLOR_PALETTE[0];
    document.getElementById('bfColor').value = activeColor;
    const swatchEl = document.getElementById('bfColorSwatches');
    swatchEl.innerHTML = BRAND_COLOR_PALETTE.map(c =>
      `<button type="button" class="color-swatch ${c === activeColor ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
    ).join('');
    swatchEl.querySelectorAll('.color-swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('bfColor').value = btn.dataset.color;
        swatchEl.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    const activeDevs = new Set(existingBrand && existingBrand.devices && existingBrand.devices.length
      ? existingBrand.devices
      : ['ac', 'washer', 'fridge']);
    const devGroup = document.getElementById('bfDevicesGroup');
    devGroup.innerHTML = getDeviceList().map(d => `
      <button type="button" class="multi-chip btn-icon-inline ${activeDevs.has(d.id) ? 'active' : ''}" data-dev-id="${escapeHtml(d.id)}">
        ${renderIcon(d.icon)}<span>${escapeHtml(d.label)}</span>
      </button>
    `).join('');
    devGroup.querySelectorAll('.multi-chip').forEach(btn => {
      btn.addEventListener('click', () => btn.classList.toggle('active'));
    });

    openModal('brandModal');
  }

  function handleBrandFormSubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('bfId').value;
    const name = document.getElementById('bfName').value.trim();
    if (!name) return;

    const selectedDevs = Array.from(document.querySelectorAll('#bfDevicesGroup .multi-chip.active'))
      .map(b => b.dataset.devId);
    const devices = selectedDevs.length ? selectedDevs : ['ac'];
    const category = devices.map(id => getDeviceInfo(id).label).join(' • ');
    const slug = normalizeVi(name).replace(/\s+/g, '-') || 'brand';

    const brandObj = {
      id: editId || (`custom-brand-${slug}-${Date.now().toString(36)}`),
      name,
      color: safeCssColor(document.getElementById('bfColor').value, '#0EA5E9'),
      category,
      devices,
      systems: [],
      checkMethod: document.getElementById('bfCheckMethod').value.trim(),
      isCustom: true
    };

    if (editId) {
      state.customBrands = state.customBrands.map(b => b.id === editId ? brandObj : b);
    } else {
      state.customBrands = [...state.customBrands, brandObj];
    }
    saveJSON(STORAGE_KEYS.CUSTOM_BRANDS, state.customBrands);
    closeModal('brandModal');
    updateDevicePillsUI();
    renderBrandChips();
    renderSystemFilters();
    renderModelFilters();
    renderBrandsGrid();
    renderCodeList();
    showToast(`Đã lưu hãng ${brandObj.name}`);
    nativeVibrate();

    if (onBrandSavedCallback) {
      const cb = onBrandSavedCallback;
      onBrandSavedCallback = null;
      cb(brandObj);
    }
  }

  function openDeviceModal(onSaved, prefillName) {
    onDeviceSavedCallback = onSaved || null;
    document.getElementById('deviceForm').reset();
    document.getElementById('dfId').value = '';
    document.getElementById('dfName').value = prefillName || '';

    const activeIcon = DEVICE_ICON_PALETTE[0];
    document.getElementById('dfIcon').value = activeIcon;
    const iconWrap = document.getElementById('dfIconSwatches');
    iconWrap.innerHTML = DEVICE_ICON_PALETTE.map(ic =>
      `<button type="button" class="emoji-swatch ${ic === activeIcon ? 'active' : ''}" data-icon="${ic}" aria-label="${ic}">${renderIcon(ic, 'ui-svg ui-svg-sm')}</button>`
    ).join('');
    iconWrap.querySelectorAll('.emoji-swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('dfIcon').value = btn.dataset.icon;
        iconWrap.querySelectorAll('.emoji-swatch').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    const activeColor = BRAND_COLOR_PALETTE[7];
    document.getElementById('dfColor').value = activeColor;
    const colorWrap = document.getElementById('dfColorSwatches');
    colorWrap.innerHTML = BRAND_COLOR_PALETTE.map(c =>
      `<button type="button" class="color-swatch ${c === activeColor ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`
    ).join('');
    colorWrap.querySelectorAll('.color-swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('dfColor').value = btn.dataset.color;
        colorWrap.querySelectorAll('.color-swatch').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    openModal('deviceModal');
  }

  function handleDeviceFormSubmit(e) {
    e.preventDefault();
    const label = document.getElementById('dfName').value.trim();
    if (!label) return;
    const slug = normalizeVi(label).replace(/\s+/g, '_') || 'device';
    const devObj = {
      id: `custom_dev_${slug}_${Date.now().toString(36)}`,
      label,
      icon: document.getElementById('dfIcon').value || 'wrench',
      color: safeCssColor(document.getElementById('dfColor').value, '#06B6D4'),
      isCustom: true
    };
    state.customDevices = [...(state.customDevices || []), devObj];
    saveJSON(STORAGE_KEYS.CUSTOM_DEVICES, state.customDevices);
    closeModal('deviceModal');
    renderDeviceFilters();
    renderBrandChips();
    showToast(`Đã thêm loại thiết bị "${devObj.label}"`);
    nativeVibrate();

    if (onDeviceSavedCallback) {
      const cb = onDeviceSavedCallback;
      onDeviceSavedCallback = null;
      cb(devObj);
    }
  }

  // ==================== CUSTOM SENSOR SPECS MODAL ====================
  function updateSensorModalFieldLabels(devId) {
    const l1 = document.getElementById('sfLabel1');
    const l2 = document.getElementById('sfLabel2');
    const l3 = document.getElementById('sfLabel3');
    const l4 = document.getElementById('sfLabel4');
    const i1 = document.getElementById('sfCol1');
    const i2 = document.getElementById('sfCol2');
    const i3 = document.getElementById('sfCol3');
    const i4 = document.getElementById('sfCol4');

    if (devId === 'fridge') {
      l1.textContent = 'Cảm biến ngăn đá (@25°C) *';
      l2.textContent = 'Cảm biến ngăn mát (@25°C)';
      l3.textContent = 'Cảm biến xả đá';
      l4.textContent = 'Trị số tại 0°C';
      i1.placeholder = 'VD: 2 – 2.5 kΩ';
      i2.placeholder = 'VD: 5 kΩ';
      i3.placeholder = 'VD: 2 kΩ';
      i4.placeholder = 'VD: ~6.5 – 8 kΩ';
    } else if (devId === 'ac') {
      l1.textContent = 'Cảm biến phòng (@25°C) *';
      l2.textContent = 'Cảm biến dàn lạnh';
      l3.textContent = 'Ngoài trời';
      l4.textContent = 'Ống đẩy';
      i1.placeholder = 'VD: 10 kΩ';
      i2.placeholder = 'VD: 10 kΩ';
      i3.placeholder = 'VD: 10 kΩ';
      i4.placeholder = 'VD: 50 kΩ';
    } else {
      l1.textContent = 'Cảm biến nước / chính (@25°C) *';
      l2.textContent = 'Cảm biến phụ / sấy';
      l3.textContent = 'Phao / Áp lực / Khác';
      l4.textContent = 'Trị số tham chiếu';
      i1.placeholder = 'VD: 10 kΩ @ 25°C';
      i2.placeholder = 'VD: 5 kΩ / 50 kΩ';
      i3.placeholder = 'VD: ~22–26 kHz';
      i4.placeholder = 'VD: ~32 kΩ @ 0°C';
    }
  }

  function syncSensorFormTriggers() {
    const devId = document.getElementById('sfDevice').value || 'ac';
    const dev = getDeviceInfo(devId);
    renderTriggerBadge('sfDeviceTrigger', {
      icon: dev.icon,
      label: dev.label
    });

    const brandId = document.getElementById('sfBrand').value || 'daikin';
    const brand = getBrandInfo(brandId);
    renderTriggerBadge('sfBrandTrigger', {
      color: brand.color,
      label: brand.name
    });

    updateSensorModalFieldLabels(devId);
  }

  function openSensorModal(existingSensor) {
    document.getElementById('sensorForm').reset();
    if (existingSensor) {
      document.getElementById('sensorModalTitle').textContent = 'Sửa trị số cảm biến';
      document.getElementById('sfId').value = existingSensor.id;
      document.getElementById('sfDevice').value = existingSensor.deviceType || 'ac';
      document.getElementById('sfBrand').value = existingSensor.brandId || getAllBrands()[0].id;
      document.getElementById('sfCol1').value = existingSensor.col1 || '';
      document.getElementById('sfCol2').value = existingSensor.col2 || '';
      document.getElementById('sfCol3').value = existingSensor.col3 || '';
      document.getElementById('sfCol4').value = existingSensor.col4 || '';
      document.getElementById('sfNote').value = existingSensor.note || '';
    } else {
      document.getElementById('sensorModalTitle').textContent = 'Thêm trị số đầu dò / cảm biến';
      document.getElementById('sfId').value = '';
      let defDev = state.activeNtcTab === 'fridge' ? 'fridge' : (state.activeNtcTab === 'other' ? 'washer' : 'ac');
      if (state.selectedBrand !== 'all') {
        const brandDevices = brandDeviceTypes(state.selectedBrand);
        if (brandDevices.length && !brandDevices.includes(defDev)) defDev = brandDevices[0];
      }
      document.getElementById('sfDevice').value = defDev;
      const firstBrand = getAllBrands()[0];
      document.getElementById('sfBrand').value = state.selectedBrand !== 'all' ? state.selectedBrand : (firstBrand ? firstBrand.id : 'daikin');
    }
    syncSensorFormTriggers();
    openModal('sensorModal');
  }

  function handleSensorFormSubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('sfId').value;
    const devId = document.getElementById('sfDevice').value || 'ac';
    const brandId = document.getElementById('sfBrand').value;
    const brandObj = getBrandInfo(brandId);

    const sensorObj = {
      id: editId || (`custom-sensor-${Date.now()}`),
      deviceType: devId,
      brandId: brandObj.id,
      brandName: brandObj.name,
      col1: document.getElementById('sfCol1').value.trim(),
      col2: document.getElementById('sfCol2').value.trim() || '—',
      col3: document.getElementById('sfCol3').value.trim() || '—',
      col4: document.getElementById('sfCol4').value.trim() || '—',
      note: document.getElementById('sfNote').value.trim(),
      isCustom: true
    };

    if (editId) {
      state.customSensors = state.customSensors.map(s => s.id === editId ? sensorObj : s);
    } else {
      state.customSensors = [sensorObj, ...(state.customSensors || [])];
    }
    saveJSON(STORAGE_KEYS.CUSTOM_SENSORS, state.customSensors);
    closeModal('sensorModal');
    renderNTCTable();
    switchNtcTab(devId === 'ac' ? 'ac' : (devId === 'fridge' ? 'fridge' : 'other'));
    showToast(`Đã lưu trị số cảm biến ${brandObj.name}`);
    nativeVibrate();
  }

  // ==================== CUSTOM ERROR CODE MODAL ====================
  function syncCustomFormTriggers() {
    const devId = document.getElementById('cfDevice').value || 'ac';
    const dev = getDeviceInfo(devId);
    renderTriggerBadge('cfDeviceTrigger', { icon: dev.icon, label: dev.label });

    const brandId = document.getElementById('cfBrand').value || 'daikin';
    const brand = getBrandInfo(brandId);
    renderTriggerBadge('cfBrandTrigger', { color: brand.color, label: brand.name });

    const sevId = document.getElementById('cfSeverity').value || 'warning';
    const sev = window.HVAC_SEVERITY[sevId] || window.HVAC_SEVERITY.warning;
    renderTriggerBadge('cfSeverityTrigger', { color: sev.color, label: sev.label });

    const sysId = document.getElementById('cfSystem').value || 'residential';
    const sys = getSystemTypeInfo(sysId, devId);
    renderTriggerBadge('cfSystemTrigger', { color: sys.color, label: sys.label });
  }

  function openCustomCodeModal(existingItem, prefillCode) {
    document.getElementById('customCodeForm').reset();

    if (existingItem) {
      document.getElementById('customModalTitle').textContent = `Sửa mã lỗi ${existingItem.code}`;
      document.getElementById('cfId').value = existingItem.id;
      document.getElementById('cfDevice').value = existingItem.deviceType || inferDeviceType(existingItem);
      document.getElementById('cfBrand').value = existingItem.brand;
      document.getElementById('cfCode').value = existingItem.code;
      document.getElementById('cfSystem').value = existingItem.systemType || 'residential';
      document.getElementById('cfSeverity').value = existingItem.severity || 'warning';
      document.getElementById('cfBlinkPattern').value = existingItem.blinkPattern || '';
      const cfModelEl = document.getElementById('cfModel');
      if (cfModelEl) cfModelEl.value = existingItem.model || '';
      document.getElementById('cfTitle').value = existingItem.title || '';
      document.getElementById('cfComponent').value = existingItem.component || '';
      document.getElementById('cfSymptoms').value = (existingItem.symptoms || []).join(', ');
      document.getElementById('cfCauses').value = (existingItem.causes || []).join('\n');
      document.getElementById('cfCheckSteps').value = (existingItem.checkSteps || []).join('\n');
      document.getElementById('cfSolutions').value = (existingItem.solutions || []).join('\n');
    } else {
      document.getElementById('customModalTitle').textContent = 'Thêm mã lỗi cá nhân';
      document.getElementById('cfId').value = '';
      let defDev = state.selectedDevice !== 'all' ? state.selectedDevice : 'ac';
      if (state.selectedBrand !== 'all') {
        const brandDevices = brandDeviceTypes(state.selectedBrand);
        if (brandDevices.length && !brandDevices.includes(defDev)) defDev = brandDevices[0];
      }
      document.getElementById('cfDevice').value = defDev;
      document.getElementById('cfSystem').value = defDev === 'washer'
        ? 'front_load'
        : (defDev === 'fridge' ? 'inverter_fridge' : 'residential');
      document.getElementById('cfSeverity').value = 'warning';
      const cfModelEl = document.getElementById('cfModel');
      if (cfModelEl) {
        cfModelEl.value = (state.selectedModel !== 'all' && state.selectedModel !== '__common__') ? state.selectedModel : '';
      }
      const firstBrand = getAllBrands()[0];
      document.getElementById('cfBrand').value = state.selectedBrand !== 'all'
        ? state.selectedBrand
        : (firstBrand ? firstBrand.id : 'daikin');
      if (prefillCode) {
        document.getElementById('cfCode').value = prefillCode.toUpperCase().trim();
      }
    }

    syncCustomFormTriggers();
    openModal('customModal');
  }

  function handleCustomFormSubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('cfId').value;
    const splitLines = v => v.split('\n').map(s => s.trim()).filter(Boolean);
    const splitComma = v => v.split(',').map(s => s.trim()).filter(Boolean);
    const blinkPat = document.getElementById('cfBlinkPattern').value.trim();
    const modelVal = document.getElementById('cfModel') ? document.getElementById('cfModel').value.trim() : '';

    const newItem = {
      id: editId || ('custom-' + Date.now()),
      deviceType: document.getElementById('cfDevice').value,
      brand: document.getElementById('cfBrand').value,
      code: document.getElementById('cfCode').value.trim().toUpperCase(),
      systemType: document.getElementById('cfSystem').value,
      model: modelVal,
      severity: document.getElementById('cfSeverity').value,
      blinkPattern: blinkPat,
      isBlink: Boolean(blinkPat),
      title: document.getElementById('cfTitle').value.trim(),
      component: document.getElementById('cfComponent').value.trim() || 'Tự thêm bởi KTV',
      symptoms: splitComma(document.getElementById('cfSymptoms').value),
      causes: splitLines(document.getElementById('cfCauses').value),
      checkSteps: splitLines(document.getElementById('cfCheckSteps').value),
      solutions: splitLines(document.getElementById('cfSolutions').value),
      isCustom: true
    };

    if (editId) {
      state.customCodes = state.customCodes.map(c => c.id === editId ? newItem : c);
    } else {
      state.customCodes = [newItem, ...state.customCodes];
    }
    saveJSON(STORAGE_KEYS.CUSTOM_CODES, state.customCodes);
    closeModal('customModal');
    updateDevicePillsUI();
    renderBrandChips();
    renderSystemFilters();
    renderModelFilters();
    renderCodeList();
    renderNotebook();
    renderHomeRecent();
    renderBrandsGrid();
    showToast(`Đã lưu mã lỗi ${newItem.code}`);
    nativeVibrate();
  }

  // ==================== BACKUP & RESTORE (QR / JSON / URL HASH) ====================
  const PWA_RESTORE_BASE = 'https://duyhien94k.github.io/HVAC-NOTE/';
  const backupRuntime = {
    tab: 'export',
    restoreMode: 'merge',
    qrPayloads: [],
    qrIndex: 0,
    encodedString: '',
    encodedEncrypted: false,
    encodedDirty: true,
    needsPassword: false,
    multiParts: {},
    multiTotal: 0,
    pendingRestoreObj: null,
    camStream: null,
    camTimer: null
  };

  function collectBackupObject() {
    return {
      v: 1,
      c: state.customCodes || [],
      b: state.customBrands || [],
      d: state.customDevices || [],
      s: state.customSensors || [],
      t: state.customTips || [],
      n: state.notes || {},
      f: state.favorites || [],
      q: window.HVAC_QUOTE ? window.HVAC_QUOTE.getBackupData() : null,
      j: window.HVAC_JOBS ? window.HVAC_JOBS.getBackupData() : null
    };
  }

  const BACKUP_MAX_BYTES = 10 * 1024 * 1024;
  const BACKUP_MAX_NODES = 250000;
  const BACKUP_MAX_DEPTH = 12;
  const BACKUP_MAX_ARRAY = 5000;
  const BACKUP_MAX_KEYS = 5000;
  const BACKUP_MAX_STRING = 50000;

  // Backup QR/JSON là dữ liệu không tin cậy (có thể do người khác gửi).
  // Làm sạch đệ quy trước khi lưu vào localStorage: bỏ khoá nguy hiểm,
  // chuẩn hoá mọi trường color thành mã hex, và chặn cấu trúc quá lớn/
  // quá sâu thay vì khôi phục một phần rồi mất dữ liệu âm thầm.
  function sanitizeBackupValue(value, depth, budget) {
    if (--budget.remaining < 0) throw new Error('File sao lưu quá lớn');
    if (value == null || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string') {
      if (value.length > BACKUP_MAX_STRING) throw new Error('File sao lưu chứa trường dữ liệu quá dài');
      return value;
    }
    if (depth > BACKUP_MAX_DEPTH) throw new Error('File sao lưu lồng nhau quá sâu');
    if (Array.isArray(value)) {
      if (value.length > BACKUP_MAX_ARRAY) throw new Error('File sao lưu chứa danh sách quá lớn');
      return value.map(item => sanitizeBackupValue(item, depth + 1, budget));
    }
    if (typeof value === 'object') {
      const entries = Object.entries(value);
      if (entries.length > BACKUP_MAX_KEYS) throw new Error('File sao lưu chứa quá nhiều trường dữ liệu');
      const out = {};
      for (const [key, item] of entries) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        out[key] = key === 'color'
          ? safeCssColor(item)
          : sanitizeBackupValue(item, depth + 1, budget);
      }
      return out;
    }
    return null;
  }

  function normalizeBackupObject(rawInput) {
    if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) return null;
    const raw = sanitizeBackupValue(rawInput, 0, { remaining: BACKUP_MAX_NODES });
    const c = Array.isArray(raw.c) ? raw.c : (Array.isArray(raw.customCodes) ? raw.customCodes : []);
    const b = Array.isArray(raw.b) ? raw.b : (Array.isArray(raw.customBrands) ? raw.customBrands : []);
    const d = Array.isArray(raw.d) ? raw.d : (Array.isArray(raw.customDevices) ? raw.customDevices : []);
    const s = Array.isArray(raw.s) ? raw.s : (Array.isArray(raw.customSensors) ? raw.customSensors : []);
    const t = Array.isArray(raw.t) ? raw.t : (Array.isArray(raw.customTips) ? raw.customTips : []);
    const n = (raw.n && typeof raw.n === 'object') ? raw.n : ((raw.notes && typeof raw.notes === 'object') ? raw.notes : {});
    const f = Array.isArray(raw.f) ? raw.f : (Array.isArray(raw.favorites) ? raw.favorites : []);
    const q = (raw.q && typeof raw.q === 'object') ? raw.q : ((raw.quote && typeof raw.quote === 'object') ? raw.quote : null);
    const j = (raw.j && typeof raw.j === 'object') ? raw.j : ((raw.jobs && typeof raw.jobs === 'object') ? raw.jobs : null);
    return { customCodes: c, customBrands: b, customDevices: d, customSensors: s, customTips: t, notes: n, favorites: f, quote: q, jobs: j };
  }

  function uint8ToBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToUint8(b64u) {
    let b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  async function encodeBackupString(obj) {
    const jsonBytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'function') {
      try {
        const cs = new CompressionStream('deflate-raw');
        const writer = cs.writable.getWriter();
        writer.write(jsonBytes);
        writer.close();
        const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
        if (compressed.length < jsonBytes.length) {
          return 'HVACZ1:' + uint8ToBase64Url(compressed);
        }
      } catch (_) {}
    }
    return 'HVACB1:' + uint8ToBase64Url(jsonBytes);
  }

  async function decodeBackupPayload(token, password) {
    let str = (token || '').trim();
    if (str.length > BACKUP_MAX_BYTES) throw new Error('Mã sao lưu quá lớn (tối đa 10 MB)');
    const hashMatch = str.match(/#restore=([^\s&#]+)/);
    if (hashMatch) {
      str = decodeURIComponent(hashMatch[1]);
    }
    // File .json đã mã hoá là wrapper {"hvacBackup":"encrypted","token":"HVACENC1:..."}
    if (str.startsWith('{')) {
      try {
        const wrapper = JSON.parse(str);
        if (wrapper && typeof wrapper.token === 'string' &&
            wrapper.token.trim().startsWith('HVACENC1:')) {
          str = wrapper.token.trim();
        }
      } catch (_) { /* JSON thường sẽ được parse ở dưới */ }
    }
    if (str.startsWith('HVACENC1:')) {
      if (!window.HvacBackupCrypto) {
        throw new Error('Bản sao lưu đã mã hoá nhưng thiết bị không hỗ trợ giải mã (WebCrypto).');
      }
      // Sai mật khẩu / dữ liệu bị sửa: decryptText ném lỗi, không trả một phần.
      const inner = await window.HvacBackupCrypto.decryptText(str, password || '');
      return decodeBackupPayload(inner);
    }
    if (str.startsWith('HVACZ1:')) {
      if (typeof DecompressionStream !== 'function') {
        throw new Error('Trình duyệt không hỗ trợ giải nén deflate-raw, hãy dùng file .json');
      }
      const bytes = base64UrlToUint8(str.slice(7));
      if (bytes.length > BACKUP_MAX_BYTES) throw new Error('Mã sao lưu quá lớn (tối đa 10 MB)');
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      // Đọc theo luồng và dừng ngay khi vượt giới hạn: không để một mã
      // QR/file nén độc hại giải nén thành dữ liệu khổng lồ trong bộ nhớ.
      const reader = ds.readable.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > BACKUP_MAX_BYTES) {
          try { await reader.cancel(); } catch (_) {}
          throw new Error('Dữ liệu sao lưu sau giải nén quá lớn (tối đa 10 MB)');
        }
        chunks.push(value);
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
      return normalizeBackupObject(JSON.parse(new TextDecoder().decode(out)));
    }
    if (str.startsWith('HVACB1:')) {
      const bytes = base64UrlToUint8(str.slice(7));
      return normalizeBackupObject(JSON.parse(new TextDecoder().decode(bytes)));
    }
    if (str.startsWith('{')) {
      return normalizeBackupObject(JSON.parse(str));
    }
    return null;
  }

  function renderBackupStatsUI() {
    const statsEl = document.getElementById('backupStats');
    if (!statsEl) return;
    statsEl.innerHTML = `
      <span class="backup-stat-pill"><svg class="ui-svg ui-svg-xs" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>${(state.customCodes || []).length} mã tự thêm</span>
      <span class="backup-stat-pill"><svg class="ui-svg ui-svg-xs" viewBox="0 0 24 24"><path d="M3 21h18M4 21V9l5 3V9l5 3V5h6v16"/></svg>${(state.customBrands || []).length} hãng mới</span>
      <span class="backup-stat-pill"><svg class="ui-svg ui-svg-xs" viewBox="0 0 24 24"><path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"/></svg>${(state.customSensors || []).length} đầu dò</span>
      <span class="backup-stat-pill"><svg class="ui-svg ui-svg-xs" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>${Object.keys(state.notes || {}).length} ghi chú</span>
      <span class="backup-stat-pill"><svg class="ui-svg ui-svg-xs" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>${(state.favorites || []).length} yêu thích</span>
    `;
  }

  function renderActiveBackupQr() {
    const canvas = document.getElementById('backupQrCanvas');
    const statusEl = document.getElementById('backupQrStatus');
    const pagerEl = document.getElementById('backupQrPager');
    const labelEl = document.getElementById('qrPageLabel');
    const payloads = backupRuntime.qrPayloads;
    if (!canvas || !payloads.length || !window.HVAC_QR) return;

    const currentText = payloads[backupRuntime.qrIndex];
    const qrInfo = window.HVAC_QR.drawToCanvas(canvas, currentText, { size: 256, quiet: 3 });
    if (!qrInfo) {
      statusEl.textContent = 'Dữ liệu quá lớn để hiển thị QR, hãy tải file .json!';
      pagerEl.style.display = 'none';
      return;
    }

    if (payloads.length === 1) {
      pagerEl.style.display = 'none';
      statusEl.textContent = `1 mã QR duy nhất (Version ${qrInfo.version} • ${currentText.length} ký tự). Quét bằng Camera máy mới để mở & phục hồi!`;
    } else {
      pagerEl.style.display = 'flex';
      labelEl.textContent = `${backupRuntime.qrIndex + 1} / ${payloads.length}`;
      statusEl.textContent = `Dữ liệu lớn được chia thành ${payloads.length} mã QR (đang xem phần ${backupRuntime.qrIndex + 1}). Quét lần lượt từng phần hoặc dùng file .json.`;
    }
  }

  function backupEncryptSelected() {
    const toggle = document.getElementById('backupEncryptToggle');
    return !!(toggle && toggle.checked);
  }

  // Cảnh báo riêng tư trước MỖI lần xuất/chia sẻ bản sao lưu văn bản thuần
  // (QR, copy mã, tải file, lưu/gửi ảnh QR): một lần cho mỗi lần xuất.
  // Đã chọn mã hoá thì không cần cảnh báo này.
  async function confirmPlaintextExport() {
    if (backupEncryptSelected()) return true;
    const message =
      'Bản sao lưu KHÔNG mã hoá chứa dữ liệu riêng tư: tên, số điện thoại, ' +
      'địa chỉ khách hàng, báo giá, công việc và ghi chú. Bất kỳ ai có mã QR ' +
      'hoặc file này đều đọc được toàn bộ. Chỉ gửi/lưu ở nơi tin cậy, hoặc ' +
      'bật "Mã hoá bản sao lưu bằng mật khẩu" ở trên. Tiếp tục xuất?';
    if (typeof appConfirm !== 'function') return false; // không có hộp thoại thì không xuất
    return appConfirm(message, {
      title: 'Cảnh báo riêng tư',
      confirmText: 'Tiếp tục xuất',
      cancelText: 'Huỷ'
    });
  }

  function readExportPassword() {
    if (!backupEncryptSelected()) return '';
    const pwEl = document.getElementById('backupEncryptPassword');
    const pw2El = document.getElementById('backupEncryptPassword2');
    const pw = pwEl ? pwEl.value : '';
    const pw2 = pw2El ? pw2El.value : '';
    if (!window.HvacBackupCrypto) {
      throw new Error('Thiết bị/trình duyệt không hỗ trợ WebCrypto nên không mã hoá được.');
    }
    if (pw.length < 6) throw new Error('Mật khẩu sao lưu cần tối thiểu 6 ký tự.');
    if (pw !== pw2) throw new Error('Hai lần nhập mật khẩu chưa khớp nhau.');
    return pw;
  }

  // Mã sao lưu hiện tại (HVACZ1/HVACB1, hoặc HVACENC1 nếu chọn mã hoá).
  // Chỉ tạo lại khi lựa chọn mã hoá/mật khẩu thay đổi (encodedDirty).
  async function ensureBackupEncoded() {
    if (backupRuntime.encodedString && !backupRuntime.encodedDirty) {
      return backupRuntime.encodedString;
    }
    const password = readExportPassword();
    const plain = await encodeBackupString(collectBackupObject());
    backupRuntime.encodedString = password
      ? await window.HvacBackupCrypto.encryptText(plain, password)
      : plain;
    backupRuntime.encodedEncrypted = !!password;
    backupRuntime.encodedDirty = false;
    return backupRuntime.encodedString;
  }

  // Xoá QR/mã đã tạo: mở tab xuất không tự hiện QR văn bản thuần nữa, và
  // đổi lựa chọn mã hoá không để lại QR cũ trên màn hình.
  function resetBackupExport(clearPasswords) {
    backupRuntime.qrPayloads = [];
    backupRuntime.qrIndex = 0;
    backupRuntime.encodedString = '';
    backupRuntime.encodedEncrypted = false;
    backupRuntime.encodedDirty = true;
    if (clearPasswords) {
      ['backupEncryptPassword', 'backupEncryptPassword2'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
    }
    const canvas = document.getElementById('backupQrCanvas');
    if (canvas && canvas.getContext) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    const pagerEl = document.getElementById('backupQrPager');
    if (pagerEl) pagerEl.style.display = 'none';
    const statusEl = document.getElementById('backupQrStatus');
    if (statusEl) {
      statusEl.textContent = 'Chọn mã hoá bằng mật khẩu (nên bật khi gửi qua Zalo/email) rồi bấm "Tạo mã QR sao lưu", hoặc tải file .json.';
    }
  }

  async function refreshBackupQrExport(opts) {
    if (!(opts && opts.alreadyWarned) && !await confirmPlaintextExport()) return false;
    const statusEl = document.getElementById('backupQrStatus');
    if (statusEl) statusEl.textContent = 'Đang tạo mã QR sao lưu...';
    let encoded;
    try {
      encoded = await ensureBackupEncoded();
    } catch (err) {
      if (statusEl) statusEl.textContent = err.message || 'Không tạo được mã sao lưu.';
      showToast(err.message || 'Không tạo được mã sao lưu', 4500);
      return false;
    }
    backupRuntime.qrIndex = 0;

    const urlPayload = `${PWA_RESTORE_BASE}#restore=${encoded}`;
    if (urlPayload.length <= 1550) {
      backupRuntime.qrPayloads = [urlPayload];
    } else if (encoded.length <= 1850) {
      backupRuntime.qrPayloads = [encoded];
    } else {
      const chunkSize = 1100;
      const total = Math.ceil(encoded.length / chunkSize);
      const list = [];
      for (let i = 0; i < total; i++) {
        list.push(`HVACP1:${i + 1}/${total}:${encoded.slice(i * chunkSize, (i + 1) * chunkSize)}`);
      }
      backupRuntime.qrPayloads = list;
    }
    renderActiveBackupQr();
    return true;
  }

  function stopQrCamera() {
    if (backupRuntime.camTimer) {
      clearInterval(backupRuntime.camTimer);
      backupRuntime.camTimer = null;
    }
    if (backupRuntime.camStream) {
      backupRuntime.camStream.getTracks().forEach(t => t.stop());
      backupRuntime.camStream = null;
    }
    const wrap = document.getElementById('qrScanWrap');
    const video = document.getElementById('qrScanVideo');
    if (video) video.srcObject = null;
    if (wrap) wrap.style.display = 'none';
  }

  async function inspectRestoreInput(rawText) {
    const prevEl = document.getElementById('restorePreviewBox');
    const trimmed = (rawText || '').trim();
    if (!trimmed) {
      backupRuntime.pendingRestoreObj = null;
      prevEl.style.display = 'none';
      return;
    }

    // Handle multi-part QR chunk HVACP1:idx/total:data
    const partMatch = trimmed.match(/^HVACP1:(\d+)\/(\d+):([\s\S]+)$/);
    if (partMatch) {
      const idx = parseInt(partMatch[1], 10);
      const total = parseInt(partMatch[2], 10);
      if (backupRuntime.multiTotal !== total) {
        backupRuntime.multiParts = {};
        backupRuntime.multiTotal = total;
      }
      backupRuntime.multiParts[idx] = partMatch[3].trim();
      const got = Object.keys(backupRuntime.multiParts).length;
      if (got < total) {
        backupRuntime.pendingRestoreObj = null;
        prevEl.style.display = 'block';
        prevEl.innerHTML = `Đã nhận phần <strong>${got}/${total}</strong>. Hãy quét hoặc dán tiếp các phần còn lại!`;
        return;
      }
      let assembled = '';
      for (let i = 1; i <= total; i++) assembled += (backupRuntime.multiParts[i] || '');
      return inspectRestoreInput(assembled);
    }

    const looksEncrypted = trimmed.includes('HVACENC1:');
    const pwWrap = document.getElementById('backupRestorePasswordWrap');
    if (pwWrap) pwWrap.style.display = looksEncrypted ? 'block' : 'none';
    const pwEl = document.getElementById('backupRestorePassword');
    try {
      const parsed = await decodeBackupPayload(trimmed, pwEl ? pwEl.value : '');
      if (!parsed) throw new Error('Không nhận diện được định dạng sao lưu');
      backupRuntime.pendingRestoreObj = parsed;
      backupRuntime.needsPassword = false;
      if (pwWrap) pwWrap.style.display = 'none';
      prevEl.style.display = 'block';
      prevEl.innerHTML = `<strong>Dữ liệu hợp lệ:</strong> ${parsed.customCodes.length} mã lỗi • ${parsed.customBrands.length} hãng • ${parsed.customDevices.length} thiết bị • ${parsed.customSensors.length} đầu dò • ${(parsed.customTips || []).length} mẹo • ${Object.keys(parsed.notes).length} ghi chú • ${parsed.favorites.length} yêu thích.`;
    } catch (err) {
      backupRuntime.pendingRestoreObj = null;
      backupRuntime.needsPassword =
        looksEncrypted && (!err.code || err.code === 'HVAC_ENCRYPTED_NEEDS_PASSWORD' ||
          err.code === 'HVAC_DECRYPT_FAILED');
      if (pwWrap && looksEncrypted) pwWrap.style.display = 'block';
      prevEl.style.display = 'block';
      prevEl.innerHTML = `️ ${escapeHtml(err.message || 'Mã sao lưu hoặc JSON không hợp lệ')}`;
    }
  }

  async function startQrCamera() {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Máy chưa hỗ trợ quét trực tiếp trong web — hãy quét bằng Camera mặc định rồi dán mã hoặc chọn file .json!');
      return;
    }
    try {
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      backupRuntime.camStream = stream;
      const wrap = document.getElementById('qrScanWrap');
      const video = document.getElementById('qrScanVideo');
      const hint = document.getElementById('qrScanHint');
      wrap.style.display = 'block';
      video.srcObject = stream;
      await video.play();

      backupRuntime.camTimer = setInterval(async () => {
        if (!backupRuntime.camStream || video.readyState < 2) return;
        try {
          const codes = await detector.detect(video);
          if (codes && codes.length && codes[0].rawValue) {
            const val = codes[0].rawValue;
            document.getElementById('restoreInput').value = val;
            await inspectRestoreInput(val);
            nativeVibrate();
            if (backupRuntime.pendingRestoreObj) {
              stopQrCamera();
              showToast('Đã đọc xong mã QR sao lưu!');
            } else if (backupRuntime.needsPassword) {
              stopQrCamera();
              showToast('Mã QR đã mã hoá — nhập mật khẩu rồi bấm Phục hồi dữ liệu', 4500);
            } else if (backupRuntime.multiTotal > 1) {
              hint.textContent = `Đã quét ${Object.keys(backupRuntime.multiParts).length}/${backupRuntime.multiTotal} — đưa tiếp phần kế...`;
            }
          }
        } catch (_) {}
      }, 350);
    } catch (_) {
      stopQrCamera();
      showToast('Không mở được Camera — hãy cấp quyền hoặc dùng Camera mặc định/file .json');
    }
  }

  function mergeById(existing, incoming) {
    const map = new Map();
    (existing || []).forEach(item => { if (item && item.id) map.set(item.id, item); });
    (incoming || []).forEach(item => { if (item && item.id) map.set(item.id, item); });
    return Array.from(map.values());
  }

  // Trả true chỉ khi mọi phần (app + báo giá + công việc) đã ghi xong.
  // Ghi lỗi (đầy bộ nhớ…) thì quay lui về snapshot cũ, không khôi phục
  // một phần và không báo thành công; dữ liệu đang nhập được giữ nguyên.
  function applyBackupObject(parsed, mode) {
    if (!parsed) return false;
    const next = {};
    if (mode === 'replace') {
      next.customCodes = parsed.customCodes;
      next.customBrands = parsed.customBrands;
      next.customDevices = parsed.customDevices;
      next.customSensors = parsed.customSensors;
      next.customTips = parsed.customTips || [];
      next.notes = parsed.notes;
      next.favorites = parsed.favorites;
    } else {
      next.customCodes = mergeById(state.customCodes, parsed.customCodes);
      next.customBrands = mergeById(state.customBrands, parsed.customBrands);
      next.customDevices = mergeById(state.customDevices, parsed.customDevices);
      next.customSensors = mergeById(state.customSensors, parsed.customSensors);
      next.customTips = mergeById(state.customTips || [], parsed.customTips || []);
      next.notes = { ...(state.notes || {}), ...(parsed.notes || {}) };
      next.favorites = Array.from(new Set([...(parsed.favorites || []), ...(state.favorites || [])]));
    }

    const appEntries = [
      [STORAGE_KEYS.CUSTOM_CODES, next.customCodes],
      [STORAGE_KEYS.CUSTOM_BRANDS, next.customBrands],
      [STORAGE_KEYS.CUSTOM_DEVICES, next.customDevices],
      [STORAGE_KEYS.CUSTOM_SENSORS, next.customSensors],
      [STORAGE_KEYS.CUSTOM_TIPS, next.customTips],
      [STORAGE_KEYS.NOTES, next.notes],
      [STORAGE_KEYS.FAVORITES, next.favorites]
    ];
    // Khoá của quote.js/jobs.js để quay lui toàn bộ nếu một phần ghi lỗi.
    const allKeys = appEntries.map(e => e[0]).concat([
      'hvac_quote_stores_v1', 'hvac_quote_prices_v1', 'hvac_quotes_v1',
      'hvac_quote_customers_v1', 'hvac_quote_catalog_v1', 'hvac_jobs_v1'
    ]);
    const snapshot = window.HvacStorage ? window.HvacStorage.snapshot(allKeys) : null;
    const rollback = () => {
      if (snapshot && window.HvacStorage) window.HvacStorage.restoreSnapshot(snapshot);
      if (window.HVAC_QUOTE && window.HVAC_QUOTE.refresh) window.HVAC_QUOTE.refresh();
      if (window.HVAC_JOBS && window.HVAC_JOBS.refresh) window.HVAC_JOBS.refresh();
    };

    const savedApp = window.HvacStorage
      ? window.HvacStorage.saveMany(appEntries)
      : appEntries.every(([k, v]) => saveJSON(k, v));
    if (!savedApp) return false; // state chưa đổi, toast lỗi đã hiện

    if (window.HVAC_QUOTE && parsed.quote &&
        window.HVAC_QUOTE.applyBackupData(parsed.quote, mode) === false) {
      rollback();
      return false;
    }
    if (window.HVAC_JOBS && parsed.jobs &&
        window.HVAC_JOBS.applyBackupData(parsed.jobs, mode) === false) {
      rollback();
      return false;
    }

    Object.assign(state, next);
    updateDrawerCounts();
    renderDeviceFilters();
    renderBrandChips();
    renderBrandsGrid();
    renderCodeList();
    renderNotebook();
    renderHomeRecent();
    renderNTCTable();
    renderBackupStatsUI();
    nativeVibrate();
    return true;
  }

  function switchBackupTab(tab) {
    backupRuntime.tab = tab;
    document.querySelectorAll('#backupSubTabs .sub-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.backupTab === tab);
    });
    document.getElementById('backup-panel-export').style.display = tab === 'export' ? 'block' : 'none';
    document.getElementById('backup-panel-import').style.display = tab === 'import' ? 'block' : 'none';
    if (tab !== 'import') stopQrCamera();
    if (tab === 'export') resetBackupExport(false);
  }

  function openBackupModal(initialTab, prefillRestoreText) {
    renderBackupStatsUI();
    backupRuntime.multiParts = {};
    backupRuntime.multiTotal = 0;
    backupRuntime.needsPassword = false;
    resetBackupExport(true);
    const restorePw = document.getElementById('backupRestorePassword');
    if (restorePw) restorePw.value = '';
    const restorePwWrap = document.getElementById('backupRestorePasswordWrap');
    if (restorePwWrap) restorePwWrap.style.display = 'none';
    if (prefillRestoreText) {
      document.getElementById('restoreInput').value = prefillRestoreText;
      inspectRestoreInput(prefillRestoreText);
    } else {
      document.getElementById('restoreInput').value = '';
      document.getElementById('restorePreviewBox').style.display = 'none';
      backupRuntime.pendingRestoreObj = null;
    }
    switchBackupTab(initialTab || 'export');
    openModal('backupModal');
  }

  // ==================== INIT APP ====================
  function init() {
    initTheme();
    updateDrawerCounts();
    updateDevicePillsUI();
    renderBrandChips();
    renderSystemFilters();
    renderModelFilters();
    renderCodeList();
    renderHomeRecent();
    renderBrandsGrid();
    renderPTChartTool();
    initBTUConverter();
    renderNTCTable();
    const openToolTab = tool => {
      state.activeTool = tool;
      document.querySelectorAll('.tool-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
      document.querySelectorAll('.tool-section').forEach(sec => sec.classList.toggle('active', sec.id === 'tool-' + tool));
      switchTab('tools');
    };
    const openJobsTab = () => openToolTab('history');
    // Chạm thông báo công việc trên điện thoại: native gọi hàm này (app đang
    // mở) hoặc mở app với ?open=work (app đang đóng) để vào thẳng Công việc.
    window.__openWorkTab = () => openToolTab('jobs');
    if (/[?&]open=work\b/.test(window.location.search || '')) {
      setTimeout(() => openToolTab('jobs'), 300);
    }
    if (window.HVAC_QUOTE) window.HVAC_QUOTE.initQuoteTool({ showToast, nativeVibrate, openManage: () => {
        state.activeNotebookSub = 'customers';
        document.querySelectorAll('#notebookSubTabs .sub-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.sub === 'customers'));
        switchTab('notebook');
      }, openQuote: () => {
        state.activeTool = 'quote';
        document.querySelectorAll('.tool-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === 'quote'));
        document.querySelectorAll('.tool-section').forEach(sec => sec.classList.toggle('active', sec.id === 'tool-quote'));
        switchTab('tools');
      } });
    if (window.HVAC_SHSC) window.HVAC_SHSC.initShscTool({ showToast });
    if (window.HVAC_JOBS) {
      const jobReminders = window.HVAC_JOBS.initJobsTool({ showToast, openJobs: openJobsTab });
      if (jobReminders > 0) {
        setTimeout(() => showToast('Có ' + jobReminders + ' việc cần chú ý'), 1200);
      }
    }

    // Left Drawer open/close & navigation
    document.getElementById('btnOpenDrawer').addEventListener('click', openDrawer);
    document.getElementById('btnCloseDrawer').addEventListener('click', closeDrawer);
    ['btnDrawerGoHome', 'btnDrawerTitleGoHome'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          closeDrawer();
          switchTab('home');
        });
      }
    });
    const drawerOverlay = document.getElementById('sideDrawer');
    drawerOverlay.addEventListener('click', (e) => {
      if (e.target === drawerOverlay) closeDrawer();
    });

    document.querySelectorAll('.drawer-item[data-drawer-nav]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.drawerNav;
        closeDrawer();
        goToDeviceCategory(nav, false);
      });
    });

    document.querySelectorAll('.drawer-item[data-drawer-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.drawerAction;
        closeDrawer();
        if (act === 'blink') {
          goToDeviceCategory('all', true);
        } else if (act === 'remote' || act === 'tools' || act === 'notebook') {
          switchTab(act);
        } else if (act === 'backup') {
          openBackupModal('export');
        }
      });
    });

    const remoteSearchInput = document.getElementById('remoteSearchInput');
    const clearRemoteBtn = document.getElementById('btnClearRemoteSearch');
    const toggleRemoteGuideBtn = document.getElementById('btnToggleRemoteGuide');
    if (remoteSearchInput && clearRemoteBtn) {
      remoteSearchInput.addEventListener('input', () => {
        state.remoteQuery = remoteSearchInput.value;
        clearRemoteBtn.classList.toggle('visible', remoteSearchInput.value.length > 0);
        renderRemoteBrandList();
      });
      clearRemoteBtn.addEventListener('click', () => {
        remoteSearchInput.value = '';
        state.remoteQuery = '';
        clearRemoteBtn.classList.remove('visible');
        renderRemoteBrandList();
      });
    }
    if (toggleRemoteGuideBtn) {
      toggleRemoteGuideBtn.addEventListener('click', () => {
        state.remoteGuideOpen = !state.remoteGuideOpen;
        toggleRemoteGuideBtn.textContent = state.remoteGuideOpen ? 'Ẩn hướng dẫn' : 'Cách cài đặt';
        renderRemoteGuide();
      });
    }

    // Home dashboard cards & quick actions
    const openToolSubTab = (toolName) => {
      state.activeTool = toolName;
      document.querySelectorAll('.tool-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === toolName));
      document.querySelectorAll('.tool-section').forEach(s => s.classList.toggle('active', s.id === 'tool-' + toolName));
      switchTab('tools');
    };

    document.querySelectorAll('.home-cat-card[data-go-device]').forEach(card => {
      card.addEventListener('click', () => goToDeviceCategory(card.dataset.goDevice, false));
    });
    const bindClick = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    bindClick('btnHomeBlink', () => goToDeviceCategory('all', true));
    bindClick('btnHomeRemote', () => switchTab('remote'));
    bindClick('btnHomePtChart', () => openToolSubTab('pt'));
    bindClick('btnHomeTools', () => openToolSubTab('btu'));
    bindClick('btnHomeAddBrand', () => openBrandModal(null));
    bindClick('btnHomeQuickBlinkIcon', () => goToDeviceCategory('all', true));
    bindClick('btnHomeSeeAllHistory', () => {
      state.activeNotebookSub = 'history';
      document.querySelectorAll('#notebookSubTabs .sub-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.sub === 'history'));
      switchTab('notebook');
    });

    // Settings Modal
    bindClick('btnOpenSettings', () => {
      if (typeof refreshSettingsStoreName === 'function') refreshSettingsStoreName();
      openModal('settingsModal');
    });
    bindClick('btnCloseSettings', () => closeModal('settingsModal'));
    const settingsModal = document.getElementById('settingsModal');
    if (settingsModal) {
      settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) closeModal('settingsModal');
      });
    }
    bindClick('btnSettingsBackup', () => {
      closeModal('settingsModal');
      openBackupModal('export');
    });
    bindClick('btnSettingsGuide', () => {
      closeModal('settingsModal');
      openModal('guideModal');
    });
    bindClick('btnSettingsFeedback', () => {
      closeModal('settingsModal');
      openModal('feedbackModal');
    });

    // Home search box jumps cleanly into search tab with synced query
    const homeSearch = document.getElementById('homeSearchInput');
    const searchInput = document.getElementById('searchInput');
    const clearBtn = document.getElementById('btnClearSearch');

    let searchDebounceTimer = null;
    function syncAndSearch(val) {
      if (searchDebounceTimer) {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = null;
      }
      state.searchQuery = val;
      searchInput.value = val;
      homeSearch.value = val;
      clearBtn.classList.toggle('visible', val.length > 0);
      renderCodeList();
    }

    homeSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        // Tìm từ trang chủ giữ nguyên hãng/thiết bị đang lọc như ô tìm
        // trong Tra cứu, không xoá hãng (Lily: làm cho các hãng luôn).
        syncAndSearch(homeSearch.value);
        switchTab('search');
      }
    });

    // Bottom Navigation
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Search Input: debounce 180ms — gõ liên tục không lọc/dựng lại danh
    // sách từng ký tự; ô tìm kiếm và nút xoá vẫn phản hồi ngay.
    searchInput.addEventListener('input', () => {
      const val = searchInput.value;
      state.searchQuery = val;
      homeSearch.value = val;
      clearBtn.classList.toggle('visible', val.length > 0);
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        searchDebounceTimer = null;
        renderCodeList();
      }, 180);
    });
    clearBtn.addEventListener('click', () => {
      syncAndSearch('');
      searchInput.focus();
    });

    // Reset Filters
    document.getElementById('btnResetFilters').addEventListener('click', () => {
      state.selectedDevice = 'all';
      state.selectedBrand = 'all';
      state.selectedSystem = 'all';
      state.selectedModel = 'all';
      state.blinkOnly = false;
      updateDevicePillsUI();
      renderBrandChips();
      renderSystemFilters();
      renderModelFilters();
      syncAndSearch('');
      updateDrawerActiveUI();
    });

    // Tool sub-tabs
    document.querySelectorAll('.tool-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeTool = btn.dataset.tool;
        document.querySelectorAll('.tool-tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tool-section').forEach(s => s.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tool-' + state.activeTool).classList.add('active');
      });
    });

    // NTC sensor sub-tabs
    document.querySelectorAll('#ntcSubTabs .sub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchNtcTab(btn.dataset.ntc));
    });

    // PT Slider & Superheat
    const ptSlider = document.getElementById('ptTempSlider');
    ptSlider.addEventListener('input', () => {
      state.ptTemp = Number(ptSlider.value);
      updatePTSliderValues();
    });
    document.getElementById('shMeasuredTemp').addEventListener('input', updateSuperheat);

    // Notebook sub-tabs
    document.querySelectorAll('#notebookSubTabs .sub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeNotebookSub = btn.dataset.sub;
        document.querySelectorAll('#notebookSubTabs .sub-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderNotebook();
      });
    });

    // Quick Add buttons & Form Submits
    document.getElementById('btnCreateWorkQuick').addEventListener('click', () => {
      openToolTab('jobs');
      if (window.HVAC_JOBS && window.HVAC_JOBS.openCreateWork) window.HVAC_JOBS.openCreateWork();
    });
    document.getElementById('btnOpenAddBrandFromTab').addEventListener('click', () => openBrandModal(null));
    document.getElementById('btnOpenAddSensor').addEventListener('click', () => openSensorModal(null));
    document.getElementById('customCodeForm').addEventListener('submit', handleCustomFormSubmit);
    document.getElementById('sensorForm').addEventListener('submit', handleSensorFormSubmit);
    document.getElementById('brandForm').addEventListener('submit', handleBrandFormSubmit);
    document.getElementById('deviceForm').addEventListener('submit', handleDeviceFormSubmit);
    const tipForm = document.getElementById('tipForm');
    if (tipForm) tipForm.addEventListener('submit', handleTipFormSubmit);
    bindClick('btnCloseTipModal', () => closeModal('tipModal'));
    const tipModalEl = document.getElementById('tipModal');
    if (tipModalEl) tipModalEl.addEventListener('click', (e) => { if (e.target === tipModalEl) closeModal('tipModal'); });

    // Inline Quick-Add Buttons inside Modals
    document.getElementById('btnQuickAddDeviceFromCode').addEventListener('click', () => {
      openDeviceModal((d) => {
        document.getElementById('cfDevice').value = d.id;
        syncCustomFormTriggers();
      });
    });
    document.getElementById('btnQuickAddBrandFromCode').addEventListener('click', () => {
      openBrandModal(null, (b) => {
        document.getElementById('cfBrand').value = b.id;
        syncCustomFormTriggers();
      });
    });
    document.getElementById('btnQuickAddDeviceFromSensor').addEventListener('click', () => {
      openDeviceModal((d) => {
        document.getElementById('sfDevice').value = d.id;
        syncSensorFormTriggers();
      });
    });
    document.getElementById('btnQuickAddBrandFromSensor').addEventListener('click', () => {
      openBrandModal(null, (b) => {
        document.getElementById('sfBrand').value = b.id;
        syncSensorFormTriggers();
      });
    });

    // Picker Triggers for Custom Code Modal
    document.getElementById('cfDeviceTrigger').addEventListener('click', () => {
      openPickerSheet({
        title: 'Chọn loại thiết bị',
        subtitle: 'Có thể thêm loại thiết bị mới nếu cần',
        selectedValue: document.getElementById('cfDevice').value,
        options: buildDevicePickerOptions(document.getElementById('cfBrand').value, document.getElementById('cfDevice').value),
        addLabel: '＋ Thêm loại thiết bị mới',
        onAdd: () => openDeviceModal((d) => {
          document.getElementById('cfDevice').value = d.id;
          syncCustomFormTriggers();
        }),
        onSearchAdd: (q) => openDeviceModal((d) => {
          document.getElementById('cfDevice').value = d.id;
          syncCustomFormTriggers();
        }, q),
        onSelect: (val) => {
          document.getElementById('cfDevice').value = val;
          if (!document.getElementById('cfId').value) {
            document.getElementById('cfSystem').value = val === 'washer'
              ? 'front_load'
              : (val === 'fridge' ? 'inverter_fridge' : 'residential');
          }
          syncCustomFormTriggers();
        }
      });
    });

    document.getElementById('cfBrandTrigger').addEventListener('click', () => {
      openPickerSheet({
        title: 'Chọn hãng sản xuất',
        subtitle: 'Gõ để tìm nhanh hoặc thêm hãng mới',
        searchable: true,
        selectedValue: document.getElementById('cfBrand').value,
        options: buildBrandPickerOptions(document.getElementById('cfDevice').value, document.getElementById('cfBrand').value),
        addLabel: '＋ Thêm hãng mới',
        onAdd: () => openBrandModal(null, (b) => {
          document.getElementById('cfBrand').value = b.id;
          syncCustomFormTriggers();
        }),
        onSearchAdd: (q) => openBrandModal(null, (b) => {
          document.getElementById('cfBrand').value = b.id;
          syncCustomFormTriggers();
        }, q),
        onSelect: (val) => {
          document.getElementById('cfBrand').value = val;
          syncCustomFormTriggers();
        }
      });
    });

    document.getElementById('cfSeverityTrigger').addEventListener('click', () => {
      const sevMap = window.HVAC_SEVERITY || {};
      const opts = [
        { value: 'critical', label: sevMap.critical ? sevMap.critical.label : 'Nghiêm trọng', color: '#EF4444', sub: 'Lỗi nặng / dừng máy hoặc chập công suất' },
        { value: 'warning', label: sevMap.warning ? sevMap.warning.label : 'Cảnh báo', color: '#F59E0B', sub: 'Sai cảm biến, quạt yếu hoặc giảm hiệu suất' },
        { value: 'info', label: sevMap.info ? sevMap.info.label : 'Thông tin', color: '#38BDF8', sub: 'Nhắc vệ sinh, hở cửa hoặc cảnh báo nhẹ' }
      ];
      openPickerSheet({
        title: 'Chọn mức độ lỗi',
        selectedValue: document.getElementById('cfSeverity').value,
        options: opts,
        onSelect: (val) => {
          document.getElementById('cfSeverity').value = val;
          syncCustomFormTriggers();
        }
      });
    });

    document.getElementById('cfSystemTrigger').addEventListener('click', () => {
      const sysMap = getSystemTypeMap();
      const cfDev = document.getElementById('cfDevice').value;
      const opts = Object.keys(sysMap)
        .filter(key => !cfDev || sysMap[key].device === cfDev
          || key === document.getElementById('cfSystem').value)
        .map(key => {
        const s = sysMap[key];
        const d = getDeviceInfo(s.device);
        return {
          value: key,
          label: s.label,
          color: s.color,
          sub: d.label
        };
      });
      openPickerSheet({
        title: 'Chọn phân loại dòng máy',
        searchable: true,
        selectedValue: document.getElementById('cfSystem').value,
        options: opts,
        onSelect: (val) => {
          document.getElementById('cfSystem').value = val;
          syncCustomFormTriggers();
        }
      });
    });

    // Picker Triggers for Sensor Modal
    document.getElementById('sfDeviceTrigger').addEventListener('click', () => {
      openPickerSheet({
        title: 'Chọn loại thiết bị',
        subtitle: 'Tự động đổi các cột trị số cảm biến tương ứng',
        selectedValue: document.getElementById('sfDevice').value,
        options: buildDevicePickerOptions(document.getElementById('sfBrand').value, document.getElementById('sfDevice').value),
        addLabel: '＋ Thêm loại thiết bị mới',
        onAdd: () => openDeviceModal((d) => {
          document.getElementById('sfDevice').value = d.id;
          syncSensorFormTriggers();
        }),
        onSearchAdd: (q) => openDeviceModal((d) => {
          document.getElementById('sfDevice').value = d.id;
          syncSensorFormTriggers();
        }, q),
        onSelect: (val) => {
          document.getElementById('sfDevice').value = val;
          syncSensorFormTriggers();
        }
      });
    });

    document.getElementById('sfBrandTrigger').addEventListener('click', () => {
      openPickerSheet({
        title: 'Chọn hãng cảm biến',
        subtitle: 'Chọn hãng có sẵn hoặc thêm hãng mới',
        searchable: true,
        selectedValue: document.getElementById('sfBrand').value,
        options: buildBrandPickerOptions(document.getElementById('sfDevice').value, document.getElementById('sfBrand').value),
        addLabel: '＋ Thêm hãng mới',
        onAdd: () => openBrandModal(null, (b) => {
          document.getElementById('sfBrand').value = b.id;
          syncSensorFormTriggers();
        }),
        onSearchAdd: (q) => openBrandModal(null, (b) => {
          document.getElementById('sfBrand').value = b.id;
          syncSensorFormTriggers();
        }, q),
        onSelect: (val) => {
          document.getElementById('sfBrand').value = val;
          syncSensorFormTriggers();
        }
      });
    });

    // Backup & Restore QR Modal listeners
    document.querySelectorAll('#backupSubTabs .sub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchBackupTab(btn.dataset.backupTab));
    });
    document.getElementById('btnQrPrev').addEventListener('click', () => {
      if (backupRuntime.qrIndex > 0) {
        backupRuntime.qrIndex--;
        renderActiveBackupQr();
      }
    });
    document.getElementById('btnQrNext').addEventListener('click', () => {
      if (backupRuntime.qrIndex < backupRuntime.qrPayloads.length - 1) {
        backupRuntime.qrIndex++;
        renderActiveBackupQr();
      }
    });
    // Đổi lựa chọn mã hoá/mật khẩu: xoá QR cũ để không còn QR văn bản
    // thuần (hoặc mật khẩu cũ) trên màn hình.
    const encryptToggle = document.getElementById('backupEncryptToggle');
    if (encryptToggle) encryptToggle.addEventListener('change', () => {
      const fields = document.getElementById('backupEncryptFields');
      if (fields) fields.style.display = encryptToggle.checked ? 'block' : 'none';
      resetBackupExport(!encryptToggle.checked);
    });
    ['backupEncryptPassword', 'backupEncryptPassword2'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => resetBackupExport(false));
    });
    document.getElementById('btnGenerateBackupQr').addEventListener('click', () => {
      refreshBackupQrExport();
    });
    document.getElementById('btnCopyBackupCode').addEventListener('click', async () => {
      if (!await confirmPlaintextExport()) return;
      let text;
      try {
        const encoded = await ensureBackupEncoded();
        text = backupRuntime.qrPayloads.length === 1 &&
            backupRuntime.qrPayloads[0].includes(encoded)
          ? backupRuntime.qrPayloads[0]
          : encoded;
      } catch (err) {
        showToast(err.message || 'Không tạo được mã sao lưu', 4500);
        return;
      }
      nativeCopy(text, 'Đã sao chép mã sao lưu (gửi sang máy mới để phục hồi)');
    });
    document.getElementById('btnDownloadBackupJson').addEventListener('click', async () => {
      if (!await confirmPlaintextExport()) return;
      let jsonStr;
      let fname = `SoTayHVAC-Backup-${new Date().toISOString().slice(0, 10)}.json`;
      try {
        if (backupEncryptSelected()) {
          const token = await ensureBackupEncoded();
          jsonStr = JSON.stringify(
            { hvacBackup: 'encrypted', version: 1, token }, null, 2);
          fname = `SoTayHVAC-Backup-MaHoa-${new Date().toISOString().slice(0, 10)}.json`;
        } else {
          jsonStr = JSON.stringify({
            customCodes: state.customCodes,
            customBrands: state.customBrands,
            customDevices: state.customDevices,
            customSensors: state.customSensors,
            customTips: state.customTips || [],
            notes: state.notes,
            favorites: state.favorites,
            quote: window.HVAC_QUOTE ? window.HVAC_QUOTE.getBackupData() : null,
            jobs: window.HVAC_JOBS ? window.HVAC_JOBS.getBackupData() : null
          }, null, 2);
        }
      } catch (err) {
        showToast(err.message || 'Không tạo được file sao lưu', 4500);
        return;
      }
      if (window.AndroidBridge && typeof window.AndroidBridge.saveBackupFile === 'function') {
        const ok = window.AndroidBridge.saveBackupFile(fname, jsonStr, 'application/json');
        if (ok) {
          showToast('Đã lưu file vào Download/SoTayHVAC/' + fname);
          nativeVibrate();
          return;
        }
      }
      try {
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Đang tải file sao lưu .json');
      } catch (_) {
        nativeCopy(jsonStr, 'Đã sao chép nội dung JSON sao lưu');
      }
    });
    document.getElementById('btnSaveQrPng').addEventListener('click', async () => {
      if (!await confirmPlaintextExport()) return;
      // Chưa tạo QR (hoặc vừa đổi mật khẩu) thì tạo trước, không cảnh báo lần hai.
      if (!backupRuntime.qrPayloads.length &&
          !await refreshBackupQrExport({ alreadyWarned: true })) {
        return;
      }
      const canvas = document.getElementById('backupQrCanvas');
      if (!canvas) return;
      const fname = `SoTayHVAC-QR-${backupRuntime.qrIndex + 1}.png`;
      if (window.AndroidBridge && typeof window.AndroidBridge.saveBase64Image === 'function') {
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const ok = window.AndroidBridge.saveBase64Image(fname, dataUrl, true);
          if (ok) {
            showToast('Đã lưu ảnh QR vào Pictures/SoTayHVAC');
            nativeVibrate();
            return;
          }
        } catch (_) {}
      }
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        if (navigator.canShare && typeof File === 'function') {
          try {
            const file = new File([blob], fname, { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: 'QR Sao lưu Sổ Tay HVAC' });
              return;
            }
          } catch (_) {}
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Đã lưu ảnh mã QR');
      }, 'image/png');
    });

    const copyDevEmailBtn = document.getElementById('btnCopyDevEmail');
    if (copyDevEmailBtn) {
      copyDevEmailBtn.addEventListener('click', () => {
        nativeCopy('duyhien94k@gmail.com', 'Đã sao chép email duyhien94k@gmail.com');
      });
    }

    document.getElementById('btnStartQrScan').addEventListener('click', startQrCamera);
    document.getElementById('btnStopQrScan').addEventListener('click', stopQrCamera);
    document.getElementById('restoreInput').addEventListener('input', (e) => {
      inspectRestoreInput(e.target.value);
    });
    const restorePwInput = document.getElementById('backupRestorePassword');
    if (restorePwInput) restorePwInput.addEventListener('change', () => {
      inspectRestoreInput(document.getElementById('restoreInput').value);
    });
    document.getElementById('backupFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > BACKUP_MAX_BYTES) {
        showToast('File sao lưu quá lớn (tối đa 10 MB)');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        document.getElementById('restoreInput').value = String(reader.result || '');
        inspectRestoreInput(document.getElementById('restoreInput').value);
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    document.querySelectorAll('#restoreModeGroup .multi-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        backupRuntime.restoreMode = btn.dataset.rmode;
        document.querySelectorAll('#restoreModeGroup .multi-chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
    document.getElementById('btnApplyRestore').addEventListener('click', async () => {
      if (!backupRuntime.pendingRestoreObj) {
        // Bản sao lưu mã hoá: thử giải mã bằng mật khẩu vừa nhập trước.
        const raw = document.getElementById('restoreInput').value;
        if (raw && raw.includes('HVACENC1:')) {
          await inspectRestoreInput(raw);
        }
      }
      if (!backupRuntime.pendingRestoreObj) {
        showToast(backupRuntime.needsPassword
          ? 'Hãy nhập đúng mật khẩu của bản sao lưu đã mã hoá'
          : 'Vui lòng quét QR, chọn file .json hoặc dán mã hợp lệ trước', 4500);
        return;
      }
      if (backupRuntime.restoreMode === 'replace' &&
          !await appConfirm('Ghi đè toàn bộ dữ liệu tự thêm hiện có trên máy này? Dữ liệu hiện tại sẽ bị thay thế hoàn toàn.',
            { title: 'Phục hồi ghi đè', confirmText: 'Ghi đè', danger: true })) {
        return;
      }
      if (!applyBackupObject(backupRuntime.pendingRestoreObj, backupRuntime.restoreMode)) {
        // Ghi lỗi (đầy bộ nhớ…): giữ nguyên modal + mã/mật khẩu đang nhập,
        // không báo thành công. Toast lỗi đã hiện từ storage.js.
        showToast('Chưa phục hồi được — dữ liệu cũ vẫn nguyên, hãy giải phóng bộ nhớ rồi thử lại', 5000);
        return;
      }
      if (window.location.hash && window.location.hash.includes('restore=')) {
        try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
      }
      closeModal('backupModal');
      showToast('Đã phục hồi toàn bộ dữ liệu thành công!');
    });

    // Drawer Footer: Feedback (mailto duyhien94k@gmail.com) & User Guide
    const FEEDBACK_EMAIL = 'duyhien94k@gmail.com';
    function buildFeedbackPayload() {
      const topic = document.getElementById('fbTopic').value || 'Góp ý Sổ Tay HVAC';
      const sender = document.getElementById('fbSender').value.trim();
      const devInfo = document.getElementById('fbDeviceInfo').value.trim();
      const msg = document.getElementById('fbMessage').value.trim();
      const subject = `[Sổ Tay HVAC] ${topic}${devInfo ? ' - ' + devInfo : ''}`;
      const body = [
        `Chủ đề: ${topic}`,
        sender ? `Người gửi: ${sender}` : '',
        devInfo ? `Hãng / Dòng máy: ${devInfo}` : '',
        '',
        'Nội dung góp ý:',
        msg
      ].filter(x => x !== '').join('\n');
      return { subject, body, msg };
    }

    document.getElementById('btnOpenFeedback').addEventListener('click', () => {
      closeDrawer();
      openModal('feedbackModal');
    });
    document.getElementById('btnOpenGuide').addEventListener('click', () => {
      closeDrawer();
      openModal('guideModal');
    });
    document.getElementById('fbTopicTrigger').addEventListener('click', () => {
      const opts = [
        { value: 'Bổ sung mã lỗi mới', label: 'Bổ sung mã lỗi mới', icon: 'pin', sub: 'Gửi thêm mã lỗi còn thiếu cho hãng' },
        { value: 'Bổ sung trị số đầu dò / cảm biến', label: 'Bổ sung trị số đầu dò / cảm biến', icon: 'sliders', sub: 'Thông số NTC thực tế theo hãng' },
        { value: 'Báo lỗi sai thông tin / hiển thị', label: 'Báo lỗi sai thông tin / hiển thị', icon: 'alert', sub: 'Sửa nội dung mã lỗi chưa chuẩn' },
        { value: 'Đề xuất tính năng mới', label: 'Đề xuất tính năng mới', icon: 'lightbulb', sub: 'Ý tưởng nâng cấp ứng dụng' },
        { value: 'Liên hệ khác', label: 'Liên hệ khác', icon: 'mail', sub: 'Trao đổi trực tiếp với tác giả' }
      ];
      openPickerSheet({
        title: 'Chọn chủ đề góp ý',
        selectedValue: document.getElementById('fbTopic').value,
        options: opts,
        onSelect: (val) => {
          document.getElementById('fbTopic').value = val;
          const found = opts.find(o => o.value === val) || opts[0];
          renderTriggerBadge('fbTopicTrigger', { icon: found.icon, label: found.label });
        }
      });
    });

    document.getElementById('feedbackForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const { subject, body, msg } = buildFeedbackPayload();
      if (!msg) {
        showToast('Vui lòng nhập nội dung góp ý');
        return;
      }
      if (window.AndroidBridge && window.AndroidBridge.openEmail) {
        const ok = window.AndroidBridge.openEmail(FEEDBACK_EMAIL, subject, body);
        if (ok) {
          closeModal('feedbackModal');
          showToast('Đang mở ứng dụng Email...');
          return;
        }
      }
      const mailtoUrl = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.location.href = mailtoUrl;
      closeModal('feedbackModal');
      showToast(`Đang mở trình gửi mail tới ${FEEDBACK_EMAIL}`);
    });

    document.getElementById('btnCopyFeedback').addEventListener('click', () => {
      const { subject, body } = buildFeedbackPayload();
      const fullText = `Gửi tới: ${FEEDBACK_EMAIL}\nTiêu đề: ${subject}\n\n${body}`;
      nativeCopy(fullText, `Đã sao chép nội dung & địa chỉ ${FEEDBACK_EMAIL}`);
    });

    // ==================== KIỂM TRA CẬP NHẬT & HIỂN THỊ PHIÊN BẢN ====================
    const RELEASES_API = 'https://api.github.com/repos/duyhien94k/HVAC-NOTE/releases/latest';
    const RELEASES_PAGE = 'https://github.com/duyhien94k/HVAC-NOTE/releases/latest';
    const PWA_VERSION_JSON = 'https://duyhien94k.github.io/HVAC-NOTE/version.json';

    const updateState = {
      checking: false,
      hasUpdate: false,
      latestVer: '',
      latestCode: 0,
      updateMode: 'pwa',
      activeMode: '',
      otaAvailable: false,
      otaBlockedReason: '',
      nativeBehind: false,
      webNewer: false,
      otaUrl: '',
      otaSha256: '',
      downloadUrl: RELEASES_PAGE,
      releaseUrl: RELEASES_PAGE
    };

    function normalizeVer(v) {
      return String(v || '').trim().replace(/^[vV]/, '');
    }

    function getNativeVersionCode() {
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersionCode === 'function') {
          return Number(window.AndroidBridge.getAppVersionCode()) || 0;
        }
      } catch (e) {}
      return 0;
    }

    // Bản preview (package *.preview / versionName chứa "preview") không kiểm tra
    // cập nhật: OTA release sẽ ghi đè www đang thử nghiệm, làm mất tính năng mới.
    function isPreviewBuildInfo(versionName, packageName, bridgeFlag) {
      if (bridgeFlag === true) return true;
      if (String(packageName || '').endsWith('.preview')) return true;
      return String(versionName || '').toLowerCase().includes('preview');
    }

    function isPreviewBuild() {
      try {
        const b = window.AndroidBridge;
        if (!b) return false;
        const flag = typeof b.isPreviewBuild === 'function' ? !!b.isPreviewBuild() : false;
        const pkg = typeof b.getPackageName === 'function' ? b.getPackageName() : '';
        const ver = typeof b.getAppVersion === 'function' ? b.getAppVersion() : '';
        return isPreviewBuildInfo(ver, pkg, flag);
      } catch (e) {
        return false;
      }
    }

    function supportsNativeOta() {
      if (isPreviewBuild()) return false;
      try {
        return !!(window.AndroidBridge
          && typeof window.AndroidBridge.supportsOtaUpdate === 'function'
          && window.AndroidBridge.supportsOtaUpdate()
          && typeof window.AndroidBridge.downloadAndApplyOtaVerified === 'function');
      } catch (e) {
        return false;
      }
    }

    function getNativeVersion() {
      try {
        if (window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function') {
          return normalizeVer(window.AndroidBridge.getAppVersion());
        }
      } catch (e) {}
      return '';
    }

    function getWebVersion() {
      return (window.HVAC_APP_VERSION && window.HVAC_APP_VERSION.version)
        ? normalizeVer(window.HVAC_APP_VERSION.version)
        : '';
    }

    function getCurrentAppVersion() {
      const nativeVer = getNativeVersion();
      const webVer = getWebVersion();
      if (nativeVer && webVer) {
        return compareSemVer(webVer, nativeVer) > 0 ? webVer : nativeVer;
      }
      return webVer || nativeVer || '1.8.0';
    }

    function compareSemVer(a, b) {
      const pa = normalizeVer(a).split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
      const pb = normalizeVer(b).split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
      const len = Math.max(pa.length, pb.length, 3);
      for (let i = 0; i < len; i++) {
        const va = pa[i] || 0;
        const vb = pb[i] || 0;
        if (va > vb) return 1;
        if (va < vb) return -1;
      }
      return 0;
    }

    // App cũ: web (OTA) có thể đã mới nhất trong khi APK native vẫn rất cũ.
    // Khi đó vẫn phải coi là có cập nhật để hiện nút Cập nhật APK.
    function computeUpdateAvailability(opts) {
      const o = opts || {};
      const webNewer = Boolean(o.latestVer && o.currentVer
        && compareSemVer(o.latestVer, o.currentVer) > 0);
      const nativeBehind = Boolean(o.isNative
        && Number(o.nativeCode) > 0
        && Number(o.latestCode) > Number(o.nativeCode));
      return {
        webNewer,
        nativeBehind,
        nativeOnly: nativeBehind && !webNewer,
        hasUpdate: webNewer || nativeBehind
      };
    }

    // versionCode = 110 + patch (xem scripts/resolve_version.py); dùng khi
    // version.json tải lỗi để vẫn biết APK mới nhất có code bao nhiêu.
    function deriveLatestCode(latestVer, latestCode) {
      const code = Number(latestCode) || 0;
      if (code > 0) return code;
      const parts = normalizeVer(latestVer).split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
      return (parts[0] === 2 && parts[1] === 0 && parts[2] > 0) ? 110 + parts[2] : 0;
    }

    function parseChangelogLines(rawBody, fallbackList) {
      const lines = [];
      String(rawBody || '').split(/\r?\n/).forEach(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('---')) return;
        const cleaned = trimmed.replace(/^[-*•]\s+/, '').trim();
        if (cleaned && !/^https?:\/\/\S+$/i.test(cleaned)) {
          lines.push(cleaned);
        }
      });
      if (lines.length) return lines.slice(0, 12);
      if (Array.isArray(fallbackList) && fallbackList.length) return fallbackList;
      return ['Cập nhật dữ liệu mã lỗi & cải thiện hiệu năng ứng dụng.'];
    }

    function fetchJsonTimeout(url, ms) {
      return new Promise((resolve, reject) => {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = setTimeout(() => {
          if (ctrl) ctrl.abort();
          reject(new Error('timeout'));
        }, ms);
        fetch(url, {
          cache: 'no-store',
          headers: { 'Accept': 'application/vnd.github+json, application/json' },
          signal: ctrl ? ctrl.signal : undefined
        })
          .then(r => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          })
          .then(data => { clearTimeout(timer); resolve(data); })
          .catch(err => { clearTimeout(timer); reject(err); });
      });
    }

    function formatBytesMb(bytes) {
      if (!bytes || bytes <= 0) return '0 KB';
      if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    function setCarProgress(pct, downloaded, total, stageText) {
      const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
      const wrap = document.getElementById('updProgressWrap');
      const fill = document.getElementById('updProgressFill');
      const car = document.getElementById('updProgressCar');
      const pctEl = document.getElementById('updProgressPct');
      const bytesEl = document.getElementById('updProgressBytes');
      const stageEl = document.getElementById('updProgressStage');

      if (wrap) wrap.style.display = '';
      if (fill) fill.style.width = safePct + '%';
      if (car) car.style.left = safePct + '%';
      if (pctEl) pctEl.textContent = safePct + '%';
      if (stageEl && stageText) stageEl.textContent = stageText;
      if (bytesEl) {
        bytesEl.textContent = total > 0
          ? `${formatBytesMb(downloaded)} / ${formatBytesMb(total)}`
          : (downloaded > 0 ? `${formatBytesMb(downloaded)} đã tải` : 'Đang kết nối máy chủ...');
      }
    }

    window.__onApkDownloadProgress = function (pct, downloaded, total) {
      if ((updateState.activeMode || updateState.updateMode) === 'ota') {
        const numPct = Number(pct) || 0;
        const stage = numPct >= 100
          ? 'Cập nhật xong! Đang khởi động lại giao diện...'
          : (numPct >= 86 ? 'Đang giải nén & áp dụng bản mới...': 'Đang tải gói cập nhật nhanh...');
        setCarProgress(pct, downloaded, total, stage);
        return;
      }
      setCarProgress(pct, downloaded, total, 'Đang tải bản cập nhật trong app...');
    };

    window.__onApkDownloadComplete = function (ok, info) {
      updateState.downloading = false;
      const confirmBtn = document.getElementById('btnConfirmUpdate');
      const otaBtn = document.getElementById('btnOtaUpdate');
      const skipBtn = document.getElementById('btnSkipUpdate');
      if (skipBtn) skipBtn.disabled = false;

      if (ok && info === 'ota_applied') {
        updateState.downloadedReady = false;
        setCarProgress(100, 1, 1, 'Cập nhật thành công! Đang tải lại giao diện mới...');
        const bytesEl = document.getElementById('updProgressBytes');
        if (bytesEl) bytesEl.textContent = 'Không cần cài lại APK • Dữ liệu cá nhân vẫn giữ nguyên';
        if (otaBtn) {
          otaBtn.disabled = true;
          otaBtn.textContent = 'Đang khởi động lại...';
        }
        if (confirmBtn) confirmBtn.disabled = true;
        if (skipBtn) skipBtn.disabled = true;
      } else if (ok && info === 'installing') {
        updateState.downloadedReady = true;
        setCarProgress(100, 1, 1, 'Tải xong! Đang mở trình cài đặt APK...');
        const bytesEl = document.getElementById('updProgressBytes');
        if (bytesEl) bytesEl.textContent = 'Nhấn "Cài đặt" trên hộp thoại Android để hoàn tất';
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Cài đặt ngay';
        }
        if (otaBtn) otaBtn.disabled = true;
      } else if (ok && info === 'need_install_permission') {
        updateState.downloadedReady = true;
        setCarProgress(100, 1, 1, '️ Cần cấp quyền cài đặt 1 lần cho Sổ Tay HVAC');
        const bytesEl = document.getElementById('updProgressBytes');
        if (bytesEl) bytesEl.textContent = 'Bật "Cho phép từ nguồn này" rồi quay lại app để tự cài';
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Cài đặt ngay';
        }
        if (otaBtn) otaBtn.disabled = true;
      } else {
        updateState.downloadedReady = false;
        setCarProgress(0, 0, 0, '️ Cập nhật thất bại: '+ (info || 'Vui lòng thử lại'));
        const failedMode = updateState.activeMode || updateState.updateMode;
        if (otaBtn) {
          otaBtn.disabled = !updateState.otaAvailable;
          otaBtn.textContent = failedMode === 'ota' ? 'Thử cập nhật nhanh lại' : 'Cập nhật nhanh';
        }
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = failedMode === 'apk' ? 'Thử tải APK lại' : 'Cập nhật APK';
        }
      }
    };

    function renderUpdateModalContent({ currentVer, latestVer, hasUpdate, statusText, changelog, isOfflineOrError, updateMode }) {
      const isNative = !!(window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function');
      const mode = updateMode || updateState.updateMode || (isNative ? 'apk' : 'pwa');
      document.getElementById('updCurrentVer').textContent = 'v' + currentVer;
      document.getElementById('updLatestVer').textContent = latestVer ? ('v' + latestVer) : '---';
      document.getElementById('updStatusText').textContent = statusText;

      const logVerTag = document.getElementById('updLogVerTag');
      if (logVerTag) logVerTag.textContent = 'v' + (latestVer || currentVer);

      const progWrap = document.getElementById('updProgressWrap');
      if (progWrap && !updateState.downloading) progWrap.style.display = 'none';
      updateState.downloadedReady = false;

      const badge = document.getElementById('updBadge');
      const title = document.getElementById('updModalTitle');
      const skipBtn = document.getElementById('btnSkipUpdate');
      const otaBtn = document.getElementById('btnOtaUpdate');
      const confirmBtn = document.getElementById('btnConfirmUpdate');
      const actionsEl = document.getElementById('updActions');
      const hintBox = document.getElementById('updHintBox');

      confirmBtn.disabled = false;
      skipBtn.disabled = false;
      if (otaBtn) otaBtn.disabled = false;
      if (actionsEl) actionsEl.classList.remove('upd-actions-dual');

      if (hasUpdate) {
        badge.textContent = 'MỚI';
        title.textContent = updateState.nativeBehind && !updateState.webNewer
          ? 'Cần cập nhật APK'
          : 'Có bản cập nhật mới!';
        skipBtn.style.display = '';
        skipBtn.textContent = 'Để sau';
        confirmBtn.style.display = '';
        if (isNative) {
          // Hai lựa chọn: OTA nhanh (chỉ web/dữ liệu) hoặc APK (toàn bộ, kể cả native)
          if (actionsEl) actionsEl.classList.add('upd-actions-dual');
          confirmBtn.textContent = 'Cập nhật APK';
          if (otaBtn) {
            otaBtn.style.display = '';
            otaBtn.textContent = 'Cập nhật nhanh';
            otaBtn.disabled = !updateState.otaAvailable;
          }
          let otaNote;
          if (updateState.otaAvailable) {
            otaNote = '<strong>Cập nhật nhanh</strong>: chỉ tải gói giao diện/dữ liệu, không cài lại APK và không sửa phần native.';
          } else if (updateState.otaBlockedReason === 'native') {
            otaNote = '<strong>Cập nhật nhanh</strong> không dùng được cho bản này vì cần nâng cấp phần native của ứng dụng.';
          } else if (updateState.otaBlockedReason === 'applied') {
            otaNote = '<strong>Cập nhật nhanh</strong> đã áp dụng xong — phần còn lại chỉ cập nhật được bằng APK.';
          } else if (updateState.otaBlockedReason === 'unsupported') {
            otaNote = '<strong>Cập nhật nhanh</strong> không dùng được vì bản APK đang cài chưa hỗ trợ OTA.';
          } else {
            otaNote = '<strong>Cập nhật nhanh</strong> hiện không khả dụng cho bản này.';
          }
          hintBox.innerHTML = otaNote
            + ' <strong>Cập nhật APK</strong>: tự tải file APK mới và mở trình cài đặt, cập nhật toàn bộ kể cả phần native.'
            + ' Cả hai cách đều giữ nguyên sổ tay, ghi chú và mã tự thêm.';
        } else {
          if (otaBtn) otaBtn.style.display = 'none';
          confirmBtn.textContent = 'Cập nhật ngay';
          hintBox.innerHTML = 'Chọn <strong>Cập nhật ngay</strong> để làm mới bộ nhớ đệm Offline PWA lên phiên bản mới nhất.';
        }
      } else {
        badge.textContent = isOfflineOrError ? 'THÔNG TIN' : 'MỚI NHẤT';
        title.textContent = isOfflineOrError ? 'Phiên bản hiện tại' : 'Đang dùng bản mới nhất';
        skipBtn.style.display = 'none';
        if (otaBtn) otaBtn.style.display = 'none';
        confirmBtn.style.display = '';
        confirmBtn.textContent = 'Đóng';
        hintBox.innerHTML = 'Ứng dụng sẽ tự động kiểm tra bản mới khi có mạng và chỉ hỏi bạn 1 lần cho mỗi bản cập nhật.';
      }

      const listEl = document.getElementById('updChangelogList');
      listEl.innerHTML = changelog.map((item, idx) =>
        `<li><span class="upd-log-idx">${idx + 1}</span><span>${escapeHtml(item)}</span></li>`
      ).join('');
    }

    async function fetchRemoteReleaseInfo(localFallback) {
      const isNative = !!(window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function');
      const canOta = isNative && supportsNativeOta();
      const nativeCode = getNativeVersionCode();
      const currentVer = getCurrentAppVersion();

      let pwaJson = null;
      let pwaVer = '';
      try {
        pwaJson = await fetchJsonTimeout(PWA_VERSION_JSON + '?t=' + Date.now(), 5500);
        pwaVer = normalizeVer(pwaJson && pwaJson.version);
      } catch (e) {}

      const minNativeCode = Number((pwaJson && pwaJson.minNativeCode) || 0);
      const pwaCode = Number((pwaJson && pwaJson.versionCode) || 0);
      const pwaBundle = String((pwaJson && pwaJson.otaBundle) || '').trim();
      const pwaSha256 = String((pwaJson && pwaJson.otaSha256) || '').trim().toLowerCase();
      const pwaHashOk = /^[0-9a-f]{64}$/.test(pwaSha256);
      // OTA chỉ dùng được khi gói web thật sự mới hơn web đang chạy;
      // web đã mới nhất mà native cũ thì chỉ còn đường APK.
      const otaUsable = Boolean(canOta && pwaJson && pwaVer && pwaBundle && pwaHashOk
        && minNativeCode <= nativeCode && compareSemVer(pwaVer, currentVer) > 0);
      const nativeBehindNow = Boolean(isNative && nativeCode > 0 && pwaCode > nativeCode);
      const otaBlockedReason = otaUsable ? ''
        : (!isNative ? ''
          : (!canOta ? 'unsupported'
            : (minNativeCode > nativeCode ? 'native'
              : (nativeBehindNow && compareSemVer(pwaVer, currentVer) <= 0 ? 'applied' : ''))));

      // Trên Android hỗ trợ OTA: ưu tiên cập nhật trực tiếp gói web/dữ liệu (~400 KB) không cần cài lại APK
      if (canOta && pwaJson && pwaVer) {
        const minNative = Number(pwaJson.minNativeCode || 0);
        const otaBundle = String(pwaJson.otaBundle || '').trim();
        const otaSha256 = String(pwaJson.otaSha256 || '').trim().toLowerCase();
        const otaChangelog = parseChangelogLines('', pwaJson.changelog || localFallback);
        const otaCode = Number(pwaJson.versionCode || 0);

        // Native builds with verified OTA must not apply a bundle without a
        // published SHA-256; fall through to the APK route in that case.
        const otaHashOk = /^[0-9a-f]{64}$/.test(otaSha256);
        if (otaBundle && otaHashOk && minNative <= nativeCode && compareSemVer(pwaVer, currentVer) > 0) {
          return {
            latestVer: pwaVer,
            latestCode: otaCode,
            updateMode: 'ota',
            otaAvailable: true,
            otaBlockedReason: '',
            otaUrl: otaBundle,
            otaSha256,
            changelog: otaChangelog,
            downloadUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${pwaVer}/SoTayHVAC-v${pwaVer}.apk`,
            releaseUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/tag/v${pwaVer}`
          };
        }

        // Nếu không phải nâng cấp nhân native và Pages không mới hơn bản đang chạy, kiểm tra nhanh tag release (không tốn quota API)
        if (minNative <= nativeCode && compareSemVer(pwaVer, currentVer) <= 0) {
          let quickTag = '';
          if (typeof window.AndroidBridge.resolveLatestReleaseTag === 'function') {
            try {
              quickTag = normalizeVer(window.AndroidBridge.resolveLatestReleaseTag());
            } catch (e) {}
          }
          if (!quickTag || compareSemVer(quickTag, currentVer) <= 0) {
            return {
              latestVer: pwaVer,
              latestCode: otaCode,
              updateMode: 'ota',
              otaAvailable: false,
              otaBlockedReason,
              otaUrl: otaBundle,
              otaSha256,
              changelog: otaChangelog,
              downloadUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${pwaVer}/SoTayHVAC-v${pwaVer}.apk`,
              releaseUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/tag/v${pwaVer}`
            };
          }
        }
      }

      // Trường hợp máy bản cũ chưa có OTA, hoặc bản mới yêu cầu nâng cấp nhân Android (minNativeCode > nativeCode)
      let nativeTagVer = '';
      if (isNative && typeof window.AndroidBridge.resolveLatestReleaseTag === 'function') {
        try {
          nativeTagVer = normalizeVer(window.AndroidBridge.resolveLatestReleaseTag());
        } catch (e) {}
      }

      let apiInfo = null;
      try {
        const sep = RELEASES_API.includes('?') ? '&' : '?';
        const data = await fetchJsonTimeout(RELEASES_API + sep + 't=' + Date.now(), 6000);
        const apiVer = normalizeVer(data.tag_name);
        if (apiVer) {
          const assets = Array.isArray(data.assets) ? data.assets : [];
          const apkAsset = assets.find(a => a && a.name && a.name.toLowerCase().endsWith('.apk'));
          apiInfo = {
            latestVer: apiVer,
            latestCode: Number((pwaJson && pwaJson.versionCode) || 0),
            updateMode: isNative ? 'apk' : 'pwa',
            otaAvailable: otaUsable,
            otaBlockedReason,
            otaUrl: otaUsable ? pwaBundle : '',
            otaSha256: otaUsable ? pwaSha256 : '',
            changelog: parseChangelogLines(data.body, localFallback),
            downloadUrl: (apkAsset && apkAsset.browser_download_url)
              ? apkAsset.browser_download_url
              : `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${apiVer}/SoTayHVAC-v${apiVer}.apk`,
            releaseUrl: data.html_url || RELEASES_PAGE
          };
        }
      } catch (e) {}

      // Trên Android native: ưu tiên tag thực tế mới hơn từ /releases/latest (không bị giới hạn API 4G hay cache)
      if (nativeTagVer && (!apiInfo || compareSemVer(nativeTagVer, apiInfo.latestVer) > 0)) {
        const changelog = (pwaJson && Array.isArray(pwaJson.changelog) && pwaJson.changelog.length)
          ? parseChangelogLines('', pwaJson.changelog)
          : (apiInfo ? apiInfo.changelog : localFallback);
        return {
          latestVer: nativeTagVer,
          latestCode: Number((pwaJson && pwaJson.versionCode) || 0),
          updateMode: 'apk',
          otaAvailable: otaUsable,
          otaBlockedReason,
          otaUrl: otaUsable ? pwaBundle : '',
          otaSha256: otaUsable ? pwaSha256 : '',
          changelog,
          downloadUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${nativeTagVer}/SoTayHVAC-v${nativeTagVer}.apk`,
          releaseUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/tag/v${nativeTagVer}`
        };
      }

      if (apiInfo) return apiInfo;

      if (pwaJson && pwaVer) {
        return {
          latestVer: pwaVer,
          latestCode: Number(pwaJson.versionCode || 0),
          updateMode: isNative ? 'apk' : 'pwa',
          otaAvailable: otaUsable,
          otaBlockedReason,
          otaUrl: otaUsable ? pwaBundle : '',
          otaSha256: otaUsable ? pwaSha256 : '',
          changelog: parseChangelogLines('', pwaJson.changelog || localFallback),
          downloadUrl: (isNative && pwaVer)
            ? `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${pwaVer}/SoTayHVAC-v${pwaVer}.apk`
            : RELEASES_PAGE,
          releaseUrl: RELEASES_PAGE
        };
      }

      throw new Error('Không lấy được thông tin phiên bản mới');
    }

    function setUpdateBtnLabel(btn, text) {
      if (!btn) return;
      const sp = btn.querySelector('span');
      if (sp) sp.textContent = text;
      else btn.textContent = text;
    }

    async function checkForAppUpdate(manual) {
      if (updateState.checking) return;
      const currentVer = getCurrentAppVersion();
      if (isPreviewBuild()) {
        updateState.hasUpdate = false;
        updateState.nativeBehind = false;
        updateState.webNewer = false;
        updateState.otaAvailable = false;
        const pill = document.getElementById('headerVersionPill');
        if (pill) pill.textContent = `v${currentVer} • Preview`;
        if (manual) {
          renderUpdateModalContent({
            currentVer,
            latestVer: currentVer,
            hasUpdate: false,
            isOfflineOrError: false,
            statusText: 'Bản preview — không kiểm tra cập nhật để tránh ghi đè tính năng đang thử nghiệm.',
            changelog: ['Bản preview dùng để kiểm tra tính năng mới trước khi phát hành.']
          });
          openModal('updateModal');
        }
        return;
      }
      const localChangelog = (window.HVAC_APP_VERSION && Array.isArray(window.HVAC_APP_VERSION.changelog))
        ? window.HVAC_APP_VERSION.changelog
        : ['Sổ Tay HVAC Offline'];

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (manual) {
          updateState.hasUpdate = false;
          updateState.nativeBehind = false;
          updateState.webNewer = false;
          renderUpdateModalContent({
            currentVer,
            latestVer: '',
            hasUpdate: false,
            isOfflineOrError: true,
            statusText: 'Thiết bị đang offline — chưa thể kiểm tra bản mới trên máy chủ.',
            changelog: localChangelog
          });
          openModal('updateModal');
        }
        return;
      }

      const btn = null; // nút Update ở drawer đã dời về Cài đặt (btnSettingsUpdate)
      updateState.checking = true;
      if (manual && btn) setUpdateBtnLabel(btn, '...');

      try {
        const remote = await fetchRemoteReleaseInfo(localChangelog);
        const isNative = !!(window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function');
        const nativeVer = getNativeVersion();
        const avail = computeUpdateAvailability({
          isNative,
          nativeCode: getNativeVersionCode(),
          latestCode: deriveLatestCode(remote.latestVer, remote.latestCode),
          currentVer,
          latestVer: remote.latestVer
        });
        const isNewer = avail.hasUpdate;
        const newUrl = remote.downloadUrl || RELEASES_PAGE;
        const newMode = remote.updateMode || 'pwa';
        if (updateState.downloadUrl !== newUrl
          || updateState.latestVer !== (remote.latestVer || currentVer)
          || updateState.updateMode !== newMode) {
          updateState.downloadedReady = false;
          updateState.activeMode = '';
        }

        updateState.hasUpdate = isNewer;
        updateState.nativeBehind = avail.nativeBehind;
        updateState.webNewer = avail.webNewer;
        updateState.latestVer = remote.latestVer || currentVer;
        updateState.latestCode = deriveLatestCode(remote.latestVer, remote.latestCode);
        updateState.updateMode = newMode;
        updateState.otaAvailable = !!remote.otaAvailable;
        updateState.otaBlockedReason = remote.otaBlockedReason || '';
        updateState.otaUrl = remote.otaUrl || '';
        updateState.otaSha256 = remote.otaSha256 || '';
        updateState.downloadUrl = newUrl;
        updateState.releaseUrl = remote.releaseUrl || RELEASES_PAGE;

        if (btn) btn.classList.toggle('has-update', isNewer);
        const headerVerBtn = document.getElementById('btnHeaderUpdate');
        const headerVerPill = document.getElementById('headerVersionPill');
        if (headerVerBtn) headerVerBtn.classList.toggle('has-update', isNewer);
        if (headerVerPill) {
          headerVerPill.textContent = avail.nativeOnly
            ? `v${remote.latestVer} • Cần APK`
            : (isNewer
              ? `v${remote.latestVer} • Bản mới`
              : `v${currentVer} • Cập nhật`);
        }

        if (isNewer) {
          // Native tụt hậu dùng khoá bỏ qua riêng (':apk') để lần nhắc OTA
          // trước đó không chặn mất lời nhắc cài APK cho cùng phiên bản.
          const promptKey = avail.nativeOnly ? `${remote.latestVer}:apk` : remote.latestVer;
          const dismissedVer = localStorage.getItem(STORAGE_KEYS.UPDATE_DISMISSED_VER) || '';
          const dismissedBase = dismissedVer.replace(/:apk$/, '');
          const shouldAutoPrompt = dismissedVer !== promptKey
            && (avail.nativeOnly || !dismissedBase
              || compareSemVer(remote.latestVer, dismissedBase) > 0);
          if (manual || shouldAutoPrompt) {
            // Đánh dấu ngay để chỉ hỏi 1 lần duy nhất cho phiên bản này cho tới khi có bản kế tiếp
            try {
              localStorage.setItem(STORAGE_KEYS.UPDATE_DISMISSED_VER, promptKey);
            } catch (err) {}
            const statusText = avail.nativeOnly
              ? `Giao diện đã ở bản mới nhất v${remote.latestVer}, nhưng APK đang cài là bản cũ${nativeVer ? ` v${nativeVer}` : ''}. Hãy chọn Cập nhật APK để cập nhật phần native.`
              : (avail.nativeBehind
                ? `Phát hiện phiên bản mới v${remote.latestVer} (hiện tại v${currentVer}, APK đang cài${nativeVer ? ` v${nativeVer}` : ' bản cũ'}).`
                : `Phát hiện phiên bản mới v${remote.latestVer} (hiện tại v${currentVer}).`);
            renderUpdateModalContent({
              currentVer: avail.nativeOnly && nativeVer ? nativeVer : currentVer,
              latestVer: remote.latestVer,
              hasUpdate: true,
              isOfflineOrError: false,
              updateMode: newMode,
              statusText,
              changelog: remote.changelog
            });
            openModal('updateModal');
          }
        } else if (manual) {
          renderUpdateModalContent({
            currentVer,
            latestVer: remote.latestVer || currentVer,
            hasUpdate: false,
            isOfflineOrError: false,
            updateMode: newMode,
            statusText: `Bạn đang dùng phiên bản mới nhất (v${currentVer}).`,
            changelog: localChangelog
          });
          openModal('updateModal');
        }
      } catch (err) {
        if (manual) {
          updateState.hasUpdate = false;
          updateState.nativeBehind = false;
          updateState.webNewer = false;
          renderUpdateModalContent({
            currentVer,
            latestVer: '',
            hasUpdate: false,
            isOfflineOrError: true,
            statusText: '️ Không kết nối được máy chủ cập nhật lúc này. Vui lòng thử lại sau.',
            changelog: localChangelog
          });
          openModal('updateModal');
        }
      } finally {
        updateState.checking = false;
        if (btn) setUpdateBtnLabel(btn, updateState.hasUpdate ? 'Mới' : 'Update');
      }
    }

    // Hiển thị gọn v2.0.36 (bỏ hậu tố -previewNN của bản preview).
    const curVerText = 'v' + String(getCurrentAppVersion()).split('-')[0];
    const headerVerPillEl = document.getElementById('headerVersionPill');
    if (headerVerPillEl) headerVerPillEl.textContent = isPreviewBuild()
      ? `${curVerText} • Preview`
      : `${curVerText} • Cập nhật`;
    const settingsVerTagEl = document.getElementById('settingsVersionTag');
    if (settingsVerTagEl) settingsVerTagEl.textContent = isPreviewBuild() ? curVerText + ' · Preview' : curVerText;
    const headerUpdateBtn = document.getElementById('btnHeaderUpdate');
    if (headerUpdateBtn) {
      headerUpdateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        checkForAppUpdate(true);
      });
    }
    // Chuông = thông báo công việc (không còn kiểm tra cập nhật; cập nhật
    // nằm trong Cài đặt). Bấm chuông mở Công cụ > Công việc và xin quyền
    // thông báo trên điện thoại nếu chưa cấp.
    const workBellBtn = document.getElementById('btnWorkBell');
    if (workBellBtn) {
      workBellBtn.addEventListener('click', () => {
        openToolTab('jobs');
        const bridge = window.AndroidBridge;
        if (bridge && typeof bridge.requestNotificationPermission === 'function') {
          bridge.requestNotificationPermission();
        } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          Notification.requestPermission().then(() => {
            if (window.HVAC_JOBS) window.HVAC_JOBS.maybeNotifyWork('bell');
          }).catch(() => {});
        }
        if (window.HVAC_JOBS) window.HVAC_JOBS.updateJobsBadge();
      });
    }
    const settingsUpdateBtn = document.getElementById('btnSettingsUpdate');
    if (settingsUpdateBtn) {
      settingsUpdateBtn.addEventListener('click', () => {
        closeModal('settingsModal');
        checkForAppUpdate(true);
      });
    }

    // Cửa hàng mặc định: hiện ở hàng Cài đặt và dưới tên app trong drawer
    // (chỗ phiên bản/Update cũ); chạm vào mở panel nhỏ điền thông tin.
    function refreshSettingsStoreName() {
      const name = window.HVAC_QUOTE && window.HVAC_QUOTE.defaultStoreName
        ? window.HVAC_QUOTE.defaultStoreName() : '';
      const el = document.getElementById('settingsStoreName');
      if (el) el.textContent = name || 'Chưa đặt tên cửa hàng';
      const drawerEl = document.getElementById('drawerStoreName');
      if (drawerEl) {
        drawerEl.textContent = name || 'Chưa đặt tên cửa hàng';
        drawerEl.classList.toggle('is-empty', !name);
      }
    }
    refreshSettingsStoreName();
    const settingsStoreBtn = document.getElementById('btnSettingsStore');
    function openStoreSettingsPanel() {
      const panel = document.getElementById('settingsStorePanel');
      if (!panel || !settingsStoreBtn) return;
      if (panel.style.display === 'none') settingsStoreBtn.click();
    }
    if (settingsStoreBtn) {
      settingsStoreBtn.addEventListener('click', () => {
        const panel = document.getElementById('settingsStorePanel');
        if (!panel) return;
        const opening = panel.style.display === 'none';
        panel.style.display = opening ? '' : 'none';
        settingsStoreBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
        if (opening && window.HVAC_QUOTE && window.HVAC_QUOTE.renderStoreSettings) {
          window.HVAC_QUOTE.renderStoreSettings(panel, () => refreshSettingsStoreName());
        }
      });
    }
    const drawerStoreBtn = document.getElementById('btnDrawerStore');
    if (drawerStoreBtn) {
      drawerStoreBtn.addEventListener('click', () => {
        closeDrawer();
        refreshSettingsStoreName();
        openModal('settingsModal');
        openStoreSettingsPanel();
      });
    }

    document.getElementById('btnSkipUpdate').addEventListener('click', () => {
      closeModal('updateModal');
    });

    function setUpdateButtonsBusy(busyMode) {
      const otaBtn = document.getElementById('btnOtaUpdate');
      const confirmBtn = document.getElementById('btnConfirmUpdate');
      if (otaBtn) {
        otaBtn.disabled = true;
        if (busyMode === 'ota') otaBtn.textContent = 'Đang cập nhật...';
      }
      if (confirmBtn) {
        confirmBtn.disabled = true;
        if (busyMode === 'apk') confirmBtn.textContent = 'Đang tải APK...';
      }
    }

    function apkDownloadUrl() {
      const url = String(updateState.downloadUrl || '');
      if (url.toLowerCase().endsWith('.apk')) return url;
      const ver = normalizeVer(updateState.latestVer);
      return ver
        ? `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${ver}/SoTayHVAC-v${ver}.apk`
        : url;
    }

    function startOtaUpdate() {
      if (isPreviewBuild()) return;
      if (!updateState.hasUpdate || updateState.downloading) return;
      if (!supportsNativeOta() || !updateState.otaAvailable || !updateState.otaUrl) return;
      updateState.activeMode = 'ota';
      updateState.downloading = true;
      setUpdateButtonsBusy('ota');
      setCarProgress(5, 0, 0, 'Đang kết nối máy chủ cập nhật nhanh...');
      // Không còn đường OTA không kiểm tra SHA-256: APK cũ chưa có
      // downloadAndApplyOtaVerified phải cập nhật APK thay vì nhận OTA.
      const started = window.AndroidBridge.downloadAndApplyOtaVerified(
        updateState.otaUrl,
        updateState.latestVer || '',
        Number(updateState.latestCode || 0),
        updateState.otaSha256 || ''
      );
      if (!started) {
        window.__onApkDownloadComplete(false, 'Không khởi tạo được trình cập nhật nhanh');
      }
    }

    function startApkUpdate() {
      if (isPreviewBuild()) return;
      if (!updateState.hasUpdate || updateState.downloading) return;
      updateState.activeMode = 'apk';
      if (updateState.downloadedReady && typeof window.AndroidBridge.installCachedApk === 'function') {
        window.AndroidBridge.installCachedApk();
        return;
      }
      const apkUrl = apkDownloadUrl();
      if (typeof window.AndroidBridge.downloadAndInstallApk === 'function' && apkUrl.toLowerCase().endsWith('.apk')) {
        updateState.downloading = true;
        setUpdateButtonsBusy('apk');
        setCarProgress(2, 0, 0, 'Đang chuẩn bị tải bản cập nhật APK...');
        const started = window.AndroidBridge.downloadAndInstallApk(apkUrl);
        if (!started) {
          window.__onApkDownloadComplete(false, 'Không khởi tạo được trình tải');
        }
        return;
      }
      closeModal('updateModal');
      showToast('Đang mở liên kết tải bản cập nhật APK...');
      window.location.href = apkUrl || updateState.releaseUrl;
    }

    document.getElementById('btnOtaUpdate').addEventListener('click', () => {
      startOtaUpdate();
    });

    document.getElementById('btnConfirmUpdate').addEventListener('click', async () => {
      if (!updateState.hasUpdate) {
        closeModal('updateModal');
        return;
      }
      const isNative = !!(window.AndroidBridge && typeof window.AndroidBridge.getAppVersion === 'function');
      if (isNative) {
        startApkUpdate();
        return;
      }
      showToast('Đang tải lại bản PWA mới nhất...');
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(r => r.update()));
        }
      } catch (e) {}
      window.location.reload();
    });

    // Kiểm tra cập nhật nền tự động sau khi mở app (chỉ hỏi 1 lần mỗi phiên bản)
    setTimeout(() => { checkForAppUpdate(false); }, 1200);

    // Modal close buttons & backdrop clicks
    document.getElementById('btnCloseDetail').addEventListener('click', () => closeModal('detailModal'));
    document.getElementById('btnCloseBrandTip').addEventListener('click', () => closeModal('brandTipModal'));
    document.getElementById('btnCloseCustom').addEventListener('click', () => closeModal('customModal'));
    document.getElementById('btnCloseSensorModal').addEventListener('click', () => closeModal('sensorModal'));
    document.getElementById('btnCloseBrandModal').addEventListener('click', () => closeModal('brandModal'));
    document.getElementById('btnCloseDeviceModal').addEventListener('click', () => closeModal('deviceModal'));
    document.getElementById('btnClosePicker').addEventListener('click', () => closeModal('pickerModal'));
    document.getElementById('btnCloseBackupModal').addEventListener('click', () => closeModal('backupModal'));
    document.getElementById('btnCloseFeedback').addEventListener('click', () => closeModal('feedbackModal'));
    document.getElementById('btnCloseGuide').addEventListener('click', () => closeModal('guideModal'));
    document.getElementById('btnCloseUpdate').addEventListener('click', () => closeModal('updateModal'));

    ['detailModal', 'brandTipModal', 'customModal', 'sensorModal', 'brandModal', 'deviceModal', 'pickerModal', 'backupModal', 'feedbackModal', 'guideModal', 'updateModal'].forEach(id => {
      const overlay = document.getElementById(id);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(id);
      });
    });

    // Auto-detect #restore=... URL hash when opened from phone camera QR scan
    if (window.location.hash && window.location.hash.includes('#restore=')) {
      openBackupModal('import', window.location.href);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    init();
    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
