/**
 * Sổ Tay HVAC - Quá nhiệt / Quá lạnh (Superheat/Subcooling)
 * + gas bổ sung theo chiều dài ống (100% offline).
 * Áp suất trong bảng PT là PSIG; nội suy tuyến tính giữa các mốc.
 * Gas hỗn hợp: pt = điểm sương (dew, tính quá nhiệt),
 * ptBubble = điểm sôi (bubble, tính quá lạnh).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HVAC_SHSC = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const PSI_PER_BAR = 14.5038;
  const PSI_PER_KPA = 0.145038;
  // Hệ số gas bổ sung tham khảo (g/m ống lỏng) theo đường kính ống.
  const PIPE_RATES = { '6': 15, '9': 30, '12': 50, '16': 90, '19': 130 };

  function toPsi(value, unit) {
    const v = parseFloat(String(value == null ? '' : value).replace(',', '.'));
    if (!isFinite(v)) return NaN;
    if (unit === 'bar') return v * PSI_PER_BAR;
    if (unit === 'kpa') return v * PSI_PER_KPA;
    return v; // psi
  }
  function fromPsi(psi, unit) {
    if (!isFinite(psi)) return NaN;
    if (unit === 'bar') return psi / PSI_PER_BAR;
    if (unit === 'kpa') return psi / PSI_PER_KPA;
    return psi;
  }

  // Nhiệt độ bão hoà (°C) tại áp suất psi, nội suy tuyến tính trên bảng PT.
  // Ngoài khoảng bảng: ngoại suy theo đoạn cuối gần nhất (kẹp hệ số).
  function satTempFromPsi(ptTable, psi) {
    if (!ptTable || !isFinite(psi)) return NaN;
    const pts = Object.keys(ptTable)
      .map(t => [parseFloat(t), Number(ptTable[t])])
      .filter(p => isFinite(p[0]) && isFinite(p[1]))
      .sort((a, b) => a[1] - b[1]);
    if (pts.length < 2) return NaN;
    if (psi <= pts[0][1]) {
      const [t0, p0] = pts[0], [t1, p1] = pts[1];
      return t0 + (psi - p0) * (t1 - t0) / (p1 - p0);
    }
    for (let i = 1; i < pts.length; i++) {
      if (psi <= pts[i][1]) {
        const [t0, p0] = pts[i - 1], [t1, p1] = pts[i];
        return t0 + (psi - p0) * (t1 - t0) / (p1 - p0);
      }
    }
    const [t0, p0] = pts[pts.length - 2], [t1, p1] = pts[pts.length - 1];
    return t1 + (psi - p1) * (t1 - t0) / (p1 - p0);
  }

  // Đánh giá 1 chỉ số theo khoảng chuẩn (K). Trả {level, text}
  // level: 'low' | 'ok' | 'high'
  function verdictBand(value, lo, hi) {
    if (!isFinite(value)) return null;
    if (value < lo) return 'low';
    if (value > hi) return 'high';
    return 'ok';
  }

  /**
   * Tính quá nhiệt/quá lạnh + kết luận tổng.
   * gas: {pt, ptBubble?, isBlend}; inputs đã quy về psi, nhiệt độ °C.
   * opts: {shLo, shHi, scLo, scHi} mặc định 5–8K / 5–8K.
   */
  function calcShSc(gas, inp, opts) {
    opts = opts || {};
    const shLo = opts.shLo != null ? opts.shLo : 5, shHi = opts.shHi != null ? opts.shHi : 8;
    const scLo = opts.scLo != null ? opts.scLo : 5, scHi = opts.scHi != null ? opts.scHi : 8;
    const out = { sh: NaN, sc: NaN, satSuction: NaN, satLiquid: NaN, shLevel: null, scLevel: null, verdict: '', hints: [] };
    if (!gas || !gas.pt) return out;
    const bubble = gas.ptBubble || gas.pt;
    if (isFinite(inp.suctionPsi) && isFinite(inp.suctionTemp)) {
      out.satSuction = satTempFromPsi(gas.pt, inp.suctionPsi);
      out.sh = inp.suctionTemp - out.satSuction;
      out.shLevel = verdictBand(out.sh, shLo, shHi);
    }
    if (isFinite(inp.liquidPsi) && isFinite(inp.liquidTemp)) {
      out.satLiquid = satTempFromPsi(bubble, inp.liquidPsi);
      out.sc = out.satLiquid - inp.liquidTemp;
      out.scLevel = verdictBand(out.sc, scLo, scHi);
    }
    const sh = out.shLevel, sc = out.scLevel;
    if (sh && sc) {
      if (sh === 'ok' && sc === 'ok') {
        out.verdict = 'Bình thường';
        out.hints = ['Quá nhiệt và quá lạnh đều trong khoảng chuẩn — lượng gas có vẻ đủ.'];
      } else if (sh === 'high' && sc === 'low') {
        out.verdict = 'Thiếu gas';
        out.hints = ['Quá nhiệt cao + quá lạnh thấp: dấu hiệu thiếu gas. Kiểm tra rò rỉ trước khi bổ sung, nạp từ từ và đo lại.'];
      } else if (sh === 'low' && sc === 'high') {
        out.verdict = 'Thừa gas';
        out.hints = ['Quá nhiệt thấp + quá lạnh cao: dấu hiệu thừa gas. Thu hồi bớt gas, tránh lỏng về máy nén.'];
      } else if (sh === 'high' && sc === 'high') {
        out.verdict = 'Kiểm tra thêm';
        out.hints = ['Cả hai đều cao: nghi nghẹt phin lọc/van tiết lưu, hoặc dàn nóng bẩn/quạt yếu làm áp đẩy cao.'];
      } else if (sh === 'low' && sc === 'low') {
        out.verdict = 'Kiểm tra thêm';
        out.hints = ['Cả hai đều thấp: nghi dàn lạnh bẩn, quạt dàn lạnh yếu, lọc gió nghẹt hoặc tải lạnh thấp.'];
      } else {
        out.verdict = 'Kiểm tra thêm';
        out.hints = ['Một chỉ số lệch khoảng chuẩn: vệ sinh dàn, kiểm tra quạt và đo lại khi máy chạy ổn định 10–15 phút.'];
      }
    } else if (sh) {
      out.verdict = sh === 'ok' ? 'Bình thường' : (sh === 'high' ? 'Có thể thiếu gas' : 'Có thể thừa gas / tải thấp');
      out.hints = ['Mới có quá nhiệt — đo thêm phía lỏng để kết luận chắc hơn.'];
    } else if (sc) {
      out.verdict = sc === 'ok' ? 'Bình thường' : (sc === 'low' ? 'Có thể thiếu gas' : 'Có thể thừa gas');
      out.hints = ['Mới có quá lạnh — đo thêm phía hút để kết luận chắc hơn.'];
    }
    return out;
  }

  // Gas bổ sung (g): chỉ khi ống dài hơn tiêu chuẩn.
  function gasGrams(actualLen, stdLen, ratePerM) {
    const a = parseFloat(actualLen), s = parseFloat(stdLen), r = parseFloat(ratePerM);
    if (!isFinite(a) || !isFinite(s) || !isFinite(r) || r <= 0) return 0;
    return Math.max(0, Math.round((a - s) * r));
  }

  // ---------------- UI ----------------
  let toastFn = function () {};
  const ui = { unit: 'psi' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function num(id) {
    const el = document.getElementById(id);
    if (!el || el.value === '') return NaN;
    const v = parseFloat(String(el.value).replace(',', '.'));
    return isFinite(v) ? v : NaN;
  }
  function fmt(v, d) { return isFinite(v) ? v.toFixed(d == null ? 1 : d).replace('.', ',') : '—'; }

  function renderShsc() {
    const host = document.getElementById('shscHost');
    if (!host) return;
    const gases = (typeof window !== 'undefined' && window.HVAC_REFRIGERANTS) || {};
    const ids = Object.keys(gases);
    const gasOpts = ids.map(id =>
      '<option value="' + esc(id) + '"' + (id === 'R32' ? ' selected' : '') + '>' + esc(gases[id].name || id) + '</option>').join('');
    const pipeOpts = Object.keys(PIPE_RATES).map(d =>
      '<option value="' + d + '"' + (d === '6' ? ' selected' : '') + '>Ống lỏng Ø' + d + ' mm</option>').join('');
    host.innerHTML =
      '<div class="tool-card" id="shscCard">' +
      '<h3 class="tool-heading-icon"><span>Quá nhiệt / Quá lạnh</span></h3>' +
      '<div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Đo khi máy chạy ổn định 10–15 phút. Khoảng chuẩn tham khảo: quá nhiệt 5–8K, quá lạnh 5–8K (tuỳ hệ thống, van TXV/cáp — theo thông số hãng).</div>' +
      '<div class="form-row-2">' +
        '<div class="form-group"><label class="form-label" for="shscGas">Môi chất</label>' +
        '<select id="shscGas" class="form-control">' + gasOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="shscUnit">Đơn vị áp suất</label>' +
        '<select id="shscUnit" class="form-control">' +
          '<option value="psi" selected>PSI</option><option value="bar">Bar</option><option value="kpa">kPa</option>' +
        '</select></div>' +
      '</div>' +
      '<div class="form-row-2">' +
        '<div class="form-group"><label class="form-label" for="shscSuctionP">Áp suất hút (<span class="shsc-unit">PSI</span>)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscSuctionP" class="form-control" placeholder="VD: 130"></div>' +
        '<div class="form-group"><label class="form-label" for="shscSuctionT">Nhiệt ống hút (°C)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscSuctionT" class="form-control" placeholder="VD: 14"></div>' +
      '</div>' +
      '<div class="form-row-2">' +
        '<div class="form-group"><label class="form-label" for="shscLiquidP">Áp suất đẩy/lỏng (<span class="shsc-unit">PSI</span>)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscLiquidP" class="form-control" placeholder="VD: 420"></div>' +
        '<div class="form-group"><label class="form-label" for="shscLiquidT">Nhiệt ống lỏng (°C)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscLiquidT" class="form-control" placeholder="VD: 38"></div>' +
      '</div>' +
      '<div id="shscResult" class="shsc-result">Nhập áp suất + nhiệt độ ống để tính.</div>' +
      '</div>' +
      '<div class="tool-card" id="gasPipeCard">' +
      '<h3 class="tool-heading-icon"><span>Tính toán lượng nạp gas bổ sung theo chiều dài ống</span></h3>' +
      '<div class="form-row-2">' +
        '<div class="form-group"><label class="form-label" for="shscPipeLen">Ống thực tế (m)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscPipeLen" class="form-control" placeholder="VD: 12"></div>' +
        '<div class="form-group"><label class="form-label" for="shscPipeStd">Tiêu chuẩn (m)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscPipeStd" class="form-control" value="7.5"></div>' +
      '</div>' +
      '<div class="form-row-2">' +
        '<div class="form-group"><label class="form-label" for="shscPipeDia">Đường kính ống lỏng</label>' +
        '<select id="shscPipeDia" class="form-control">' + pipeOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label" for="shscPipeRate">Hệ số (g/m)</label>' +
        '<input type="number" step="any" inputmode="decimal" id="shscPipeRate" class="form-control" value="' + PIPE_RATES['6'] + '"></div>' +
      '</div>' +
      '<div id="shscGasResult" class="shsc-result">Nhập chiều dài ống thực tế để tính gram gas bổ sung (hệ số tham khảo, theo hãng).</div>' +
      '</div>';
    ['shscGas', 'shscSuctionP', 'shscSuctionT', 'shscLiquidP', 'shscLiquidT'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('input', updateShsc);
      el.addEventListener('change', updateShsc);
    });
    document.getElementById('shscUnit').addEventListener('change', e => {
      const old = ui.unit, next = e.target.value;
      ['shscSuctionP', 'shscLiquidP'].forEach(id => {
        const el = document.getElementById(id);
        const v = parseFloat(String(el.value).replace(',', '.'));
        if (isFinite(v)) el.value = String(Math.round(fromPsi(toPsi(v, old), next) * 100) / 100);
      });
      ui.unit = next;
      document.querySelectorAll('.shsc-unit').forEach(s => { s.textContent = next.toUpperCase(); });
      updateShsc();
    });
    document.getElementById('shscPipeDia').addEventListener('change', e => {
      document.getElementById('shscPipeRate').value = PIPE_RATES[e.target.value] || '';
      updateGas();
    });
    ['shscPipeLen', 'shscPipeStd', 'shscPipeRate'].forEach(id =>
      document.getElementById(id).addEventListener('input', updateGas));
  }

  function levelBadge(level) {
    if (level === 'ok') return '<span class="shsc-badge ok">Chuẩn</span>';
    if (level === 'low') return '<span class="shsc-badge low">Thấp</span>';
    if (level === 'high') return '<span class="shsc-badge high">Cao</span>';
    return '';
  }

  function updateShsc() {
    const box = document.getElementById('shscResult');
    if (!box) return;
    const gases = (typeof window !== 'undefined' && window.HVAC_REFRIGERANTS) || {};
    const gasId = document.getElementById('shscGas').value;
    const gas = gases[gasId];
    const r = calcShSc(gas, {
      suctionPsi: toPsi(num('shscSuctionP'), ui.unit),
      suctionTemp: num('shscSuctionT'),
      liquidPsi: toPsi(num('shscLiquidP'), ui.unit),
      liquidTemp: num('shscLiquidT')
    });
    if (!r.verdict) { box.innerHTML = 'Nhập áp suất + nhiệt độ ống để tính.'; return; }
    let html = '<div class="shsc-grid">';
    if (isFinite(r.sh)) html += '<div class="shsc-metric"><strong>' + fmt(r.sh) + ' K</strong><span>Quá nhiệt (SH)</span>' +
      '<div class="pt-metric-sub">Bão hoà sương ' + fmt(r.satSuction) + ' °C</div>' + levelBadge(r.shLevel) + '</div>';
    if (isFinite(r.sc)) html += '<div class="shsc-metric"><strong>' + fmt(r.sc) + ' K</strong><span>Quá lạnh (SC)</span>' +
      '<div class="pt-metric-sub">Bão hoà sôi ' + fmt(r.satLiquid) + ' °C</div>' + levelBadge(r.scLevel) + '</div>';
    html += '</div><div class="shsc-verdict">Kết luận: <strong>' + esc(r.verdict) + '</strong></div>';
    r.hints.forEach(h => { html += '<div class="shsc-hint">' + esc(h) + '</div>'; });
    html += '<div class="shsc-hint">Tham khảo hiện trường — luôn đối chiếu thông số hãng và điều kiện vận hành.</div>';
    box.innerHTML = html;
  }

  function updateGas() {
    const box = document.getElementById('shscGasResult');
    if (!box) return;
    const len = num('shscPipeLen'), std = num('shscPipeStd'), rate = num('shscPipeRate');
    if (!isFinite(len)) { box.innerHTML = 'Nhập chiều dài ống thực tế để tính gram gas bổ sung (hệ số tham khảo, theo hãng).'; return; }
    const g = gasGrams(len, std, rate);
    if (g <= 0) {
      box.innerHTML = 'Ống không dài hơn tiêu chuẩn — <strong>không cần bổ sung gas</strong> theo chiều dài.';
    } else {
      box.innerHTML = 'Dài hơn tiêu chuẩn ' + fmt(len - std) + ' m × ' + fmt(rate, 0) + ' g/m → bổ sung khoảng <strong>' +
        g.toLocaleString('vi-VN') + ' g</strong> gas. Nạp từ từ, đo lại quá nhiệt/quá lạnh.';
    }
  }

  function initShscTool(opts) {
    if (opts && opts.showToast) toastFn = opts.showToast;
    renderShsc();
  }

  return { PIPE_RATES, toPsi, fromPsi, satTempFromPsi, verdictBand, calcShSc, gasGrams, initShscTool };
});
