/**
 * Sổ Tay HVAC - Công việc (nút Tạo công việc, lịch, nhắc hẹn/bảo trì) +
 * Lịch sử (2 tab nhỏ Ca đã lưu / Báo giá đã lưu), 100% offline.
 * Khách hàng dùng chung dữ liệu đã nhớ của Báo giá; tiền do người dùng tự điền.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HVAC_JOBS = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const JOBS_KEY = 'hvac_jobs_v1';
  const DISMISS_KEY = 'hvac_jobs_dismiss_v1';
  const CUSTOMER_KEY = 'hvac_quote_customers_v1';
  const CATALOG_KEY = 'hvac_quote_catalog_v1';
  const MAX_JOBS = 1000;
  const DAY = 86400000;

  // ---------- Pure helpers ----------
  function normalizeName(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
  }
  function parseMoney(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.max(0, Math.round(v)) : 0;
    const d = String(v == null ? '' : v).replace(/[^\d]/g, '');
    return d ? parseInt(d, 10) : 0;
  }
  function formatVND(n) { return Math.round(Number(n) || 0).toLocaleString('vi-VN') + ' đ'; }
  function todayIso(now) {
    const d = now ? new Date(now) : new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function parseIsoDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d) ? null : d;
  }
  function sanitizeTime(v) {
    const t = String(v || '').trim();
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : '';
  }
  function formatJobDateTime(j) {
    const d = formatDateVi(j && j.date);
    const t = sanitizeTime(j && j.time);
    return t ? d + ' ' + t : d;
  }
  function formatDateVi(iso) {
    const d = parseIsoDate(iso);
    if (!d) return String(iso || '');
    const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  // Cộng tháng, kẹp cuối tháng: 31/1 + 1 tháng -> 28/2.
  function addMonthsIso(dateIso, months) {
    const d = parseIsoDate(dateIso);
    const m = parseInt(months, 10) || 0;
    if (!d || m <= 0) return '';
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + m);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return todayIso(d.getTime());
  }
  // Ngày hết bảo hành = ngày làm + số tháng bảo hành.
  function warrantyEndIso(dateIso, months) { return addMonthsIso(dateIso, months); }
  // Ngày bảo trì kế tiếp = ngày làm + số tháng bảo trì.
  function nextMaintenanceIso(dateIso, months) { return addMonthsIso(dateIso, months); }
  function daysLeftTo(iso, now) {
    const end = parseIsoDate(iso);
    if (!end) return null;
    const t = now ? new Date(now) : new Date();
    const start = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.round((end - start) / DAY);
  }
  // Số ngày còn lại tới bảo trì kế tiếp (âm = quá hạn). null nếu không bảo trì.
  function maintenanceDaysLeft(job, now) {
    return job && job.maintenanceMonths > 0 ? daysLeftTo(job.nextMaintenanceDate, now) : null;
  }
  // 7 ngày sắp tới kể từ hôm nay.
  function next7Days(now) {
    const t = now ? new Date(now) : new Date();
    const start = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      out.push({
        iso: todayIso(d.getTime()),
        weekday: labels[d.getDay()],
        day: d.getDate(),
        month: d.getMonth() + 1,
        isToday: i === 0
      });
    }
    return out;
  }
  // Nhãn khoảng lịch: "21/12 – 27/12".
  function calendarRangeLabel(days) {
    if (!days || !days.length) return '';
    const f = d => d.day + '/' + d.month;
    return f(days[0]) + ' – ' + f(days[days.length - 1]);
  }
  // Số ca (không trùng) trong một nhóm việc theo lịch.
  function countJobsInItems(items) {
    return new Set((items || []).map(it => it.jobId)).size;
  }
  // Dòng dưới lịch: ngày đang chọn -> số ca ngày đó; chưa chọn -> tổng 7 ngày.
  function calSummaryText(days, byDay, selectedDay) {
    if (selectedDay && byDay[selectedDay]) {
      const d = (days || []).find(x => x.iso === selectedDay);
      const label = d ? (d.isToday ? 'Hôm nay ' : 'Ngày ') + d.day + '/' + d.month : 'Ngày ' + formatDateVi(selectedDay);
      return label + ': ' + countJobsInItems(byDay[selectedDay]) + ' ca sắp tới';
    }
    const total = (days || []).reduce((sum, d) => sum + countJobsInItems(byDay[d.iso]), 0);
    return '7 ngày tới: ' + total + ' ca sắp tới — chạm một ngày để xem';
  }
  // Loại việc dự kiến khi hẹn (chưa biết sửa gì thì để trống/Kiểm tra).
  const PLANNED_TYPES = { baotri: 'Bảo trì', suachua: 'Sửa chữa', rap: 'Ráp máy', kiemtra: 'Kiểm tra' };
  function plannedTypeLabel(t) { return PLANNED_TYPES[t] || ''; }
  function isAppointment(job) { return !!job && job.status === 'hen'; }
  // Việc theo lịch của một ca: hẹn việc (chờ làm) / bảo trì đến hạn.
  // Bảo hành không nhắc (chỉ còn chip Còn/Hết BH trong Ca đã lưu).
  function scheduleItemsForJob(job, now) {
    const items = [];
    if (isAppointment(job)) {
      const left = daysLeftTo(job.date, now);
      if (left != null) items.push({ jobId: job.id, type: 'appointment', date: job.date, daysLeft: left, job });
      return items;
    }
    const mLeft = maintenanceDaysLeft(job, now);
    if (mLeft != null) items.push({ jobId: job.id, type: 'maintenance', date: job.nextMaintenanceDate, daysLeft: mLeft, job });
    return items;
  }
  // Gom việc vào 7 ngày tới; việc quá hạn dồn vào hôm nay để không bị sót.
  function itemsByDay(list, now, dismissed) {
    const days = next7Days(now);
    const today = days[0].iso;
    const map = {};
    days.forEach(d => { map[d.iso] = []; });
    sortJobs(list).forEach(job => {
      scheduleItemsForJob(job, now).forEach(it => {
        // Bảo trì đã Bỏ qua hôm nay thì ẩn cả ở ô/panel lịch hôm nay
        // (không "nhảy lên việc hôm nay"); việc đã hẹn không có Bỏ qua
        // hôm nay (Lily 2026-12-23) nên luôn hiện trên lịch.
        if (it.type !== 'appointment' && it.daysLeft <= 0 &&
            isDismissedOn(dismissed, it.jobId, it.type, today)) return;
        if (it.daysLeft < 0) map[days[0].iso].push(it);
        else if (map[it.date]) map[it.date].push(it);
      });
    });
    Object.values(map).forEach(arr => arr.sort((a, b) =>
      ((a.job.time || '99:99') < (b.job.time || '99:99') ? -1
        : (a.job.time || '99:99') > (b.job.time || '99:99') ? 1 : a.daysLeft - b.daysLeft)));
    return map;
  }
  // Nhắc chung: hẹn việc trong 7 ngày tới/quá hẹn, bảo trì đến hạn trong
  // 14 ngày hoặc quá hạn ≤30 ngày. Không nhắc bảo hành.
  function jobReminders(list, now) {
    const out = [];
    sortJobs(list).forEach(job => {
      scheduleItemsForJob(job, now).forEach(it => {
        const limit = it.type === 'appointment' ? 7 : 14;
        if (it.daysLeft <= limit && it.daysLeft >= -30) out.push(it);
      });
    });
    return out.sort((a, b) => a.daysLeft - b.daysLeft ||
      ((a.job.time || '99:99') < (b.job.time || '99:99') ? -1 : 1));
  }
  // Số trên chuông/tab: hẹn hôm nay hoặc quá hẹn + bảo trì đến hạn/quá hạn.
  // Hẹn còn vài ngày nữa chưa tính vào badge.
  function badgeCount(reminders) {
    return (reminders || []).filter(it =>
      it.type !== 'appointment' || it.daysLeft <= 0).length;
  }
  // Việc đưa vào thông báo điện thoại (hẹn chỉ khi hôm nay/quá hẹn).
  function notificationItems(reminders) {
    return (reminders || []).filter(it =>
      it.type !== 'appointment' || it.daysLeft <= 0);
  }
  // Tóm tắt thông báo công việc trên điện thoại từ danh sách nhắc đang hoạt động.
  function notificationSummary(reminders) {
    const list = reminders || [];
    if (!list.length) return null;
    const n = (type, overdue) => list.filter(it =>
      it.type === type && (overdue ? it.daysLeft < 0 : it.daysLeft >= 0)).length;
    const parts = [];
    if (n('appointment', true)) parts.push(n('appointment', true) + ' việc đã hẹn quá hẹn');
    const apptToday = list.filter(it => it.type === 'appointment' && it.daysLeft === 0).length;
    if (apptToday) parts.push(apptToday + ' việc đã hẹn hôm nay');
    if (n('maintenance', true)) parts.push(n('maintenance', true) + ' quá hạn bảo trì');
    if (n('maintenance', false)) parts.push(n('maintenance', false) + ' sắp tới hạn bảo trì');
    return {
      count: list.length,
      title: 'Nhắc công việc Sổ Tay HVAC',
      body: list.length + ' việc cần chú ý: ' + parts.join(', ')
    };
  }
  function notificationDedupeKey(reminders, today) {
    return (today || todayIso()) + '|' + (reminders || [])
      .map(it => it.jobId + ':' + it.type).sort().join(',');
  }
  // Nhắc riêng từng hẹn việc trước 1 giờ (chỉ hẹn có giờ hẹn, còn ở
  // tương lai). Native đặt AlarmManager theo remindAt; nếu tạo/sửa khi
  // đã trong vòng 1 giờ trước giờ hẹn thì remindAt đã qua -> native
  // thông báo ngay một lần. Hẹn không giờ vẫn chỉ nhắc chung như cũ.
  const APPT_REMIND_BEFORE_MS = 3600000;
  function appointmentReminders(list, now) {
    const nowMs = now ? new Date(now).getTime() : Date.now();
    const out = [];
    sortJobs(list).forEach(job => {
      if (!isAppointment(job) || !sanitizeTime(job.time)) return;
      const d = parseIsoDate(job.date);
      if (!d) return;
      const hm = job.time.split(':');
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(),
        +hm[0], +hm[1]).getTime();
      if (at <= nowMs) return;
      const who = job.customerName || job.customerPhone || 'khách';
      const body = [plannedTypeLabel(job.plannedType), job.plannedNote,
        job.device, job.customerAddress, job.customerPhone]
        .filter(Boolean).join(' • ');
      out.push({
        id: job.id, at, remindAt: at - APPT_REMIND_BEFORE_MS,
        title: 'Sắp tới giờ hẹn: ' + who + ' lúc ' + job.time,
        body: body || 'Bấm để xem công việc đã hẹn'
      });
    });
    return out.sort((a, b) => a.at - b.at);
  }
  // Hẹn lại: khách dời lịch -> chỉ đổi ngày/giờ, trạng thái vẫn Đã hẹn,
  // các thông tin khác giữ nguyên. Lịch nhắc trước 1 giờ tự đồng bộ khi
  // render lại (updateJobsBadge -> syncAppointmentReminders).
  function rescheduleAppointment(job, date, time, now) {
    const j = sanitizeJob(job);
    j.status = 'hen';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) j.date = String(date);
    j.time = sanitizeTime(time);
    j.updatedAt = now ? new Date(now).getTime() : Date.now();
    return sanitizeJob(j);
  }
  // Bỏ qua hôm nay: chỉ ẩn nhắc trong đúng ngày bấm; sang ngày sau
  // (dismissed[key] !== today) nhắc lại bình thường ở thẻ nhắc, chuông
  // và thông báo. Thuần để test được.
  function dismissKeyOf(jobId, type) { return jobId + ':' + type; }
  function isDismissedOn(dismissed, jobId, type, today) {
    return !!dismissed && dismissed[dismissKeyOf(jobId, type)] === today;
  }
  // Dọn dấu bỏ qua của ngày cũ: chỉ giữ đúng hôm nay, ngày sau nhắc lại.
  function pruneDismissed(dismissed, today) {
    const out = {};
    Object.keys(dismissed || {}).forEach(k => {
      // Dấu Bỏ qua của việc đã hẹn (bản cũ) bỏ hẳn: hẹn không còn
      // Bỏ qua hôm nay, chuông không trừ hẹn bị bỏ qua nữa.
      if (dismissed[k] === today && !k.endsWith(':appointment')) out[k] = today;
    });
    return out;
  }
  function activeRemindersOn(list, dismissed, now) {
    const today = todayIso(now);
    return jobReminders(list, now).filter(it =>
      it.type === 'appointment' ||
      !isDismissedOn(dismissed, it.jobId, it.type, today));
  }
  // Mục bảo trì hiện trong thẻ Nhắc bảo trì: mặc định 5 mục đầu, nhưng
  // mục quá hạn/đến hạn hôm nay (daysLeft <= 0) LUÔN hiện — mục đã Bỏ qua
  // hôm qua quay lại sáng nay phải thấy ngay trong thẻ nhắc, không bị
  // đẩy sau nút "Xem thêm".
  function visibleMaintenanceReminders(list, expanded, page) {
    const all = list || [];
    if (expanded) return all.slice();
    const n = page > 0 ? page : 5;
    return all.filter((it, i) => i < n || it.daysLeft <= 0);
  }
  // Đã bảo trì xong: dời lịch bảo trì kế tiếp từ hôm nay + số tháng đã chọn.
  function rollMaintenance(job, now) {
    const j = sanitizeJob(job);
    if (j.maintenanceMonths > 0) j.nextMaintenanceDate = addMonthsIso(todayIso(now), j.maintenanceMonths);
    return j;
  }
  // Số ngày còn lại tới hết bảo hành (âm = đã hết). null nếu không bảo hành.
  function warrantyDaysLeft(job, now) {
    return daysLeftTo(job && job.warrantyEnd, now);
  }
  // Vật tư đã thay dạng dòng như Báo giá: tên/ĐVT/số lượng/đơn giá.
  function sanitizeJobItems(items) {
    return (Array.isArray(items) ? items : []).map(it => ({
      name: String((it && it.name) || '').trim(),
      unit: String((it && it.unit) || '').trim(),
      qty: Math.max(0, parseFloat(it && it.qty) || 0),
      price: parseMoney(it && it.price)
    })).filter(it => it.name);
  }
  function jobItemsTotal(items) {
    return sanitizeJobItems(items).reduce((sum, it) => sum + Math.round(it.qty * it.price), 0);
  }
  // Tổng thu gợi ý = tổng vật tư + tiền công (người dùng sửa đè được).
  function suggestedJobTotal(items, labor) {
    return jobItemsTotal(items) + parseMoney(labor);
  }
  function partsSummary(job) {
    const items = sanitizeJobItems(job && job.items);
    if (items.length) return items.map(it =>
      it.name + (it.qty && it.qty !== 1 ? ' x' + it.qty : '')).join(', ');
    return String((job && job.parts) || '').trim();
  }
  // Ca cũ chỉ có chữ vật tư tự do: tách thành dòng để sửa như báo giá.
  function itemsFromLegacyParts(parts) {
    return String(parts || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean)
      .map(name => ({ name, unit: '', qty: 1, price: 0 }));
  }
  // Bảng điền khi bấm "Đã hoàn thành" ở nhắc bảo trì: ca mới hôm nay,
  // điền sẵn khách/máy/địa chỉ, chu kỳ bảo trì giữ như ca gốc.
  function maintenanceCompletionDraft(job, now) {
    const j = sanitizeJob(job);
    return sanitizeJob({
      status: 'done', plannedType: 'baotri',
      plannedNote: j.plannedNote || '',
      date: todayIso(now), time: '',
      customerName: j.customerName, customerPhone: j.customerPhone,
      customerAddress: j.customerAddress, device: j.device,
      work: 'Bảo trì định kỳ', items: [], labor: 0, total: 0,
      warrantyMonths: 0, maintenanceMonths: j.maintenanceMonths,
      note: '', quoteId: ''
    });
  }
  // Sau khi lưu ca hoàn thành bảo trì: ca gốc không nhắc trùng nữa —
  // ca mới đã hẹn bảo trì kế tiếp thì ca gốc tắt lịch, không thì ca gốc
  // dời lịch theo chu kỳ tính từ ngày hoàn thành.
  function applyMaintenanceCompletion(jobs, originalId, completedJob, now) {
    const done = sanitizeJob(completedJob);
    return sortJobs((jobs || []).map(j => {
      if (j.id !== originalId) return j;
      const orig = sanitizeJob(j);
      if (done.maintenanceMonths > 0) {
        orig.maintenanceMonths = 0;
        orig.nextMaintenanceDate = '';
      } else if (orig.maintenanceMonths > 0) {
        orig.nextMaintenanceDate = addMonthsIso(done.date || todayIso(now), orig.maintenanceMonths);
      }
      orig.updatedAt = Date.now();
      return orig;
    }));
  }
  function sanitizeJob(j) {
    j = j || {};
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(j.date || '')) ? String(j.date) : todayIso();
    const months = Math.max(0, parseInt(j.warrantyMonths, 10) || 0);
    const maintMonths = Math.max(0, parseInt(j.maintenanceMonths, 10) || 0);
    // Trạng thái: 'hen' = đã hẹn chờ làm, còn lại = hoàn thành (ca cũ mặc định).
    const status = j.status === 'hen' ? 'hen' : 'done';
    // Giữ ngày bảo trì đã dời lịch (Đã bảo trì) nếu có; không thì tính từ ngày làm.
    // Việc đã hẹn chưa làm nên chưa tính bảo hành/bảo trì (tính khi Hoàn thành).
    const nextMaint = status === 'done' && maintMonths > 0
      ? (/^\d{4}-\d{2}-\d{2}$/.test(String(j.nextMaintenanceDate || ''))
          ? String(j.nextMaintenanceDate) : nextMaintenanceIso(date, maintMonths))
      : '';
    const items = sanitizeJobItems(j.items).length
      ? sanitizeJobItems(j.items) : itemsFromLegacyParts(j.parts);
    return {
      id: String(j.id || ''),
      status,
      plannedType: PLANNED_TYPES[j.plannedType] ? j.plannedType : '',
      plannedNote: String(j.plannedNote || '').trim(),
      date,
      time: sanitizeTime(j.time),
      customerName: String(j.customerName || '').trim(),
      customerPhone: String(j.customerPhone || '').trim(),
      customerAddress: String(j.customerAddress || '').trim(),
      device: String(j.device || '').trim(),
      work: String(j.work || '').trim(),
      items,
      parts: items.length ? partsSummary({ items }) : String(j.parts || '').trim(),
      labor: parseMoney(j.labor),
      total: parseMoney(j.total),
      warrantyMonths: months,
      warrantyEnd: status === 'done' && months > 0 ? warrantyEndIso(date, months) : '',
      maintenanceMonths: maintMonths,
      nextMaintenanceDate: nextMaint,
      note: String(j.note || '').trim(),
      quoteId: String(j.quoteId || ''),
      createdAt: Number(j.createdAt) || 0,
      updatedAt: Number(j.updatedAt) || 0
    };
  }
  function sortJobs(list) {
    return (list || []).map(sanitizeJob).filter(j => j.id)
      .sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1
        : (b.time || '') < (a.time || '') ? -1 : (b.time || '') > (a.time || '') ? 1
        : b.updatedAt - a.updatedAt))
      .slice(0, MAX_JOBS);
  }
  // filter: all | hen (đã hẹn) | active (còn BH) | expired (hết BH)
  function filterJobs(list, query, filter, now) {
    const q = normalizeName(query);
    return sortJobs(list).filter(j => {
      const left = warrantyDaysLeft(j, now);
      if (filter === 'hen' && !isAppointment(j)) return false;
      if (filter === 'active' && !(left != null && left >= 0)) return false;
      if (filter === 'expired' && !(left != null && left < 0)) return false;
      if (!q) return true;
      const hay = normalizeName([j.customerName, j.customerPhone, j.customerAddress,
        j.device, j.work, j.parts, j.note, j.plannedNote, plannedTypeLabel(j.plannedType)].join(' '));
      return q.split(' ').every(t => hay.includes(t));
    });
  }
  function monthStats(list, now) {
    const t = now ? new Date(now) : new Date();
    const prefix = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
    const inMonth = sortJobs(list).filter(j => !isAppointment(j) && j.date.startsWith(prefix));
    return {
      count: inMonth.length,
      revenue: inMonth.reduce((s, j) => s + (j.total || 0), 0),
      labor: inMonth.reduce((s, j) => s + (j.labor || 0), 0)
    };
  }
  function mergeJobs(existing, incoming) {
    const map = new Map();
    sortJobs(existing).forEach(j => map.set(j.id, j));
    sortJobs(incoming).forEach(j => {
      const old = map.get(j.id);
      if (!old || j.updatedAt >= old.updatedAt) map.set(j.id, j);
    });
    return sortJobs(Array.from(map.values()));
  }
  // Prefill công việc từ báo giá đã lưu.
  function jobFromQuote(sq, now) {
    sq = sq || {};
    const items = Array.isArray(sq.items) ? sq.items : [];
    const total = items.reduce((s, it) =>
      s + (parseFloat(it.qty) || 0) * parseMoney(it.price), 0) - parseMoney(sq.discount);
    const laborItem = items.find(it => normalizeName(it.name).includes('cong'));
    const workText = 'Theo báo giá' + ({ rap: ' ráp máy', baotri: ' bảo trì', suachua: ' sửa chữa' }[sq.type] || '') + (sq.note ? ': ' + sq.note : '');
    return sanitizeJob({
      status: 'done',
      plannedType: ({ rap: 'rap', baotri: 'baotri', suachua: 'suachua' }[sq.type] || ''),
      plannedNote: workText,
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(sq.date || '')) ? sq.date : todayIso(now),
      customerName: sq.customer && sq.customer.name,
      customerPhone: sq.customer && sq.customer.phone,
      customerAddress: sq.customer && sq.customer.address,
      device: '',
      work: workText,
      items: items.filter(it => it.name && !normalizeName(it.name).includes('cong'))
        .map(it => ({ name: it.name, unit: it.unit || '',
          qty: parseFloat(it.qty) || 1, price: parseMoney(it.price) })),
      labor: laborItem ? parseMoney(laborItem.price) * (parseFloat(laborItem.qty) || 1) : 0,
      total: Math.max(0, Math.round(total)),
      warrantyMonths: parseInt(sq.warrantyMonths, 10) || 0,
      note: sq.warrantyNote || '',
      quoteId: sq.id || ''
    });
  }

  // Phiếu công việc gửi khách: gom dữ liệu ca + cửa hàng mặc định thành
  // một doc để quote.js dựng PDF/Excel (dùng chung bộ tạo file báo giá).
  function jobExportDoc(job, store) {
    const j = sanitizeJob(job);
    store = store || {};
    const itemsTotal = jobItemsTotal(j.items);
    return {
      title: 'PHIẾU CÔNG VIỆC',
      store: {
        name: String(store.name || '').trim(),
        phone: String(store.phone || '').trim(),
        address: String(store.address || '').trim()
      },
      customer: { name: j.customerName, phone: j.customerPhone, address: j.customerAddress },
      date: j.date,
      time: j.time,
      device: j.device,
      work: j.work || j.plannedNote || '',
      plannedType: plannedTypeLabel(j.plannedType),
      items: j.items,
      itemsTotal,
      labor: j.labor,
      total: j.total > 0 ? j.total : itemsTotal + j.labor,
      warrantyMonths: j.warrantyMonths,
      warrantyEnd: j.warrantyEnd,
      maintenanceMonths: j.maintenanceMonths,
      nextMaintenanceDate: j.nextMaintenanceDate,
      note: j.note,
      thankYou: 'Cảm ơn quý khách đã tin tưởng sử dụng dịch vụ!'
    };
  }

  // ---------- Storage ----------
  function loadJSON(key, fallback) {
    const store = (typeof window !== 'undefined' && window.HvacStorage) ||
      (typeof globalThis !== 'undefined' && globalThis.HvacStorage);
    if (store) return store.loadJSON(key, fallback);
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  // Trả true/false qua storage.js (báo lỗi tiếng Việt khi đầy bộ nhớ);
  // luồng lưu công việc phải kiểm tra và không báo "đã lưu" khi false.
  function saveJSON(key, value) {
    const store = (typeof window !== 'undefined' && window.HvacStorage) ||
      (typeof globalThis !== 'undefined' && globalThis.HvacStorage);
    if (store) return store.saveJSON(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  }
  function savedJobs() { return sortJobs(loadJSON(JOBS_KEY, [])); }
  function dismissMap() { const m = loadJSON(DISMISS_KEY, {}); return (m && typeof m === 'object') ? m : {}; }

  // ---------- UI ----------
  let toastFn = function () {};
  let openJobsFn = null;
  let editingId = null;
  let draft = null;      // form đang điền (giữ khi render lại)
  let searchQ = '';
  let filterMode = 'all';
  // Ngày đang chọn trên lịch 7 ngày (iso), mặc định hôm nay. Bấm ngày
  // chỉ đổi tô màu + dòng tóm tắt, không còn panel Lịch hôm nay
  // (Lily 2026-12-23: "Bỏ tab lịch hôm nay").
  let selectedDay = todayIso();
  let lastRenderDay = null;  // ngày render gần nhất, để tự làm mới khi qua ngày mới
  let remindersExpanded = false;  // thẻ nhắc: mặc định hiện 5, bấm Xem thêm để mở hết
  let historySub = 'jobs';  // tab nhỏ trong Lịch sử: jobs = Ca đã lưu, quotes = Báo giá đã lưu
  let panelOpen = false;    // bảng ghi/sửa ca (panel, không phải form thường trực)
  let panelLocation = 'history';  // panel đang mở ở tab nào: work = Công việc, history = Lịch sử
  let panelSource = 'new';  // new/quote/edit/complete/maint-complete
  let maintSourceId = null;  // ca gốc của nhắc bảo trì đang hoàn thành
  const REMINDER_PAGE = 5;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function blankDraft(status) {
    // Mặc định Không bảo hành: chỉ chọn khi thật sự có bảo hành.
    return sanitizeJob({ date: todayIso(), status: status || 'done', warrantyMonths: 0 });
  }
  function maintenanceBadge(j) {
    const left = maintenanceDaysLeft(j);
    if (left == null) return '';
    if (left < 0) return '<span class="job-badge expired">Bảo trì quá hạn ' + formatDateVi(j.nextMaintenanceDate) + '</span>';
    if (left <= 14) return '<span class="job-badge expiring">Bảo trì ' + formatDateVi(j.nextMaintenanceDate) + '</span>';
    return '<span class="job-badge maint">Bảo trì: ' + formatDateVi(j.nextMaintenanceDate) + '</span>';
  }
  function scheduleTypeLabel(type) {
    return type === 'appointment' ? window.hvacIcon('pin','ui-svg ui-svg-xs') + ' Đã hẹn' : 'Bảo trì';
  }
  function dueLabel(it) {
    const time = it.job && it.job.time ? ' ' + it.job.time : '';
    if (it.type === 'appointment') {
      if (it.daysLeft < 0) return 'quá hẹn ' + (-it.daysLeft) + ' ngày (' + formatDateVi(it.date) + time + ')';
      if (it.daysLeft === 0) return 'hẹn hôm nay' + time + ' (' + formatDateVi(it.date) + ')';
      if (it.daysLeft === 1) return 'hẹn ngày mai' + time + ' (' + formatDateVi(it.date) + ')';
      return 'hẹn còn ' + it.daysLeft + ' ngày (' + formatDateVi(it.date) + time + ')';
    }
    if (it.daysLeft < 0) return 'quá hạn ' + (-it.daysLeft) + ' ngày (' + formatDateVi(it.date) + ')';
    if (it.daysLeft === 0) return 'hôm nay (' + formatDateVi(it.date) + ')';
    if (it.daysLeft === 1) return 'ngày mai (' + formatDateVi(it.date) + ')';
    return 'còn ' + it.daysLeft + ' ngày (' + formatDateVi(it.date) + ')';
  }
  function dismissKey(it) { return dismissKeyOf(it.jobId, it.type); }
  function isDismissed(dismissed, it, today) {
    return isDismissedOn(dismissed, it.jobId, it.type, today);
  }
  function activeReminders(jobs, now) {
    const today = todayIso(now);
    const raw = dismissMap();
    const dismissed = pruneDismissed(raw, today);
    if (Object.keys(dismissed).length !== Object.keys(raw).length) {
      saveJSON(DISMISS_KEY, dismissed);
    }
    return activeRemindersOn(jobs, dismissed, now);
  }
  function warrantyBadge(j) {
    const left = warrantyDaysLeft(j);
    if (left == null) return '<span class="job-badge none">Không BH</span>';
    if (left < 0) return '<span class="job-badge expired">Hết BH ' + formatDateVi(j.warrantyEnd) + '</span>';
    if (left <= 14) return '<span class="job-badge expiring">Còn ' + left + ' ngày BH</span>';
    return '<span class="job-badge active">BH tới ' + formatDateVi(j.warrantyEnd) + '</span>';
  }

  // Địa chỉ bấm mở bản đồ (rỗng thì không hiện).
  function addrMapLine(j) {
    if (!j.customerAddress) return '';
    return '<button type="button" class="job-addr-map" data-address="' + esc(j.customerAddress) +
      '">' + window.hvacIcon('pin') + '<span>' + esc(j.customerAddress) + '</span></button>';
  }

  // Một mục nhắc/lịch: khối full-width, tên + chip + hạn ở dòng đầu,
  // thông tin phụ dòng dưới, nút bấm thành hàng riêng (không bóp cột chữ).
  function scheduleItemHtml(it, actionsHtml) {
    const j = it.job;
    const meta = [j.time || '', plannedTypeLabel(j.plannedType),
      j.plannedNote, j.device, j.customerPhone].filter(Boolean).join(' • ');
    const badgeCls = it.type === 'appointment' ? 'appt' : 'maint';
    return '<div class="job-item"><div class="job-item-head">' +
      '<strong class="job-item-name">' + esc(j.customerName || 'Khách chưa tên') + '</strong>' +
      '<span class="job-badge ' + badgeCls + '">' + scheduleTypeLabel(it.type) + '</span>' +
      '<span class="job-item-due">' + esc(dueLabel(it)) + '</span></div>' +
      (meta ? '<div class="job-item-meta">' + (j.time ? window.hvacIcon('clock','ui-svg ui-svg-xs') + ' ' : '') + esc(meta) + '</div>' : '') +
      addrMapLine(j) +
      '<div class="job-item-actions">' + actionsHtml + '</div></div>';
  }
  function maintDoneBtn(j) {
    return '<button type="button" class="btn btn-primary job-maint-done" data-id="' + esc(j.id) + '">' + window.hvacIcon('check') + ' Đã hoàn thành</button>';
  }
  // Một dòng vật tư đã thay, gọn 2 dòng như Báo giá (dùng chung CSS quote-item).
  function jobItemRowHtml(it) {
    it = it || { name: '', unit: '', qty: 1, price: 0 };
    return '<div class="quote-item job-item-row">' +
      '<div class="quote-item-main">' +
        '<div class="quote-ac-wrap qi-name-wrap">' +
          '<input class="form-control qi-name" value="' + esc(it.name) + '" autocomplete="off" ' +
            'placeholder="Tên vật tư — gõ để tìm, VD: aqua" />' +
          '<div class="quote-ac-list qi-ac" style="display:none"></div>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary qi-clear" title="Xoá trắng dòng" aria-label="Xoá trắng dòng">' + window.hvacIcon('close') + '</button>' +
        '<button type="button" class="btn btn-secondary qi-remove" title="Xoá hẳn dòng này" aria-label="Xoá hẳn dòng này">' + window.hvacIcon('trash') + '</button>' +
      '</div>' +
      '<div class="quote-item-sub">' +
        '<label>ĐVT<input class="form-control qi-unit" value="' + esc(it.unit) + '" /></label>' +
        '<label>Số lượng<input class="form-control qi-qty" type="number" min="0" step="0.1" value="' + esc(it.qty == null ? 1 : it.qty) + '" /></label>' +
        '<label>Đơn giá (đ)<input class="form-control qi-price" inputmode="numeric" value="' +
          (it.price > 0 ? esc(parseMoney(it.price).toLocaleString('vi-VN')) : '') +
          '" placeholder="Đơn giá" /></label>' +
        '<div class="qi-total-wrap"><span>Thành tiền</span><strong class="qi-total">0 đ</strong></div>' +
      '</div></div>';
  }
  function openBtn(j) {
    return '<button type="button" class="btn btn-secondary job-open" data-id="' + esc(j.id) + '">Mở</button>';
  }
  // Tìm đường / Gọi dùng chung cho việc đã hẹn và bảo trì.
  function directionsCallBtns(j) {
    const tel = String(j.customerPhone || '').replace(/[^\d+]/g, '');
    return (j.customerAddress
        ? '<button type="button" class="btn btn-secondary job-directions" data-address="' +
          esc(j.customerAddress) + '">' + window.hvacIcon('navigation') + ' Tìm đường</button>' : '') +
      (tel ? '<a class="btn btn-secondary" href="tel:' + esc(tel) + '">' + window.hvacIcon('phone') + ' Gọi</a>' : '');
  }
  // Nút cho việc đã hẹn: Tìm đường / Gọi / Hẹn lại / Huỷ hẹn / Hoàn thành.
  function appointmentActions(j) {
    return directionsCallBtns(j) +
      '<button type="button" class="btn btn-secondary job-reschedule" data-id="' + esc(j.id) + '">' + window.hvacIcon('calendar') + ' Hẹn lại</button>' +
      '<button type="button" class="btn btn-secondary job-cancel-appt" data-id="' + esc(j.id) + '">' + window.hvacIcon('close') + ' Huỷ hẹn</button>' +
      '<button type="button" class="btn btn-primary job-complete" data-id="' + esc(j.id) + '">' + window.hvacIcon('check') + ' Hoàn thành</button>';
  }
  function scheduleActions(it, withDismiss) {
    const dismissBtn = withDismiss && it.type !== 'appointment'
      ? '<button type="button" class="btn btn-secondary job-dismiss" data-id="' + esc(it.job.id) +
        '" data-type="' + it.type + '">Bỏ qua hôm nay</button>' : '';
    if (it.type === 'appointment') {
      return appointmentActions(it.job) + openBtn(it.job) + dismissBtn;
    }
    // Bảo trì: Tìm đường / Gọi / Đã hoàn thành / Mở / Bỏ qua hôm nay —
    // đồng bộ với thẻ Việc đã hẹn.
    return directionsCallBtns(it.job) +
      (it.type === 'maintenance' ? maintDoneBtn(it.job) : '') + openBtn(it.job) + dismissBtn;
  }

  function renderJobs() {
    const workHost = document.getElementById('tool-jobs');
    const historyHost = document.getElementById('tool-history');
    if (!workHost || !historyHost) return;
    if (!draft) draft = blankDraft();
    const jobs = savedJobs();
    const reminders = activeReminders(jobs);
    const shown = filterJobs(jobs, searchQ, filterMode);
    const quoteApi = (typeof window !== 'undefined' && window.HVAC_QUOTE) || null;
    const savedQuotesCard = quoteApi && quoteApi.savedQuotesCardHtml ? quoteApi.savedQuotesCardHtml() : '';
    const wm = draft.warrantyMonths;
    const mm = draft.maintenanceMonths || 0;
    const days7 = next7Days();
    const byDay = itemsByDay(jobs, null, pruneDismissed(dismissMap(), todayIso()));
    // Ngày đang chọn rơi khỏi cửa sổ 7 ngày (qua ngày mới) thì quay về hôm nay.
    if (!selectedDay || !byDay[selectedDay]) selectedDay = todayIso();
    const warrantyOpts = [[0, 'Không bảo hành'], [3, '3 tháng'], [6, '6 tháng'],
      [12, '12 tháng'], [24, '24 tháng'], [-1, 'Tuỳ chỉnh...']]
      .map(([v, l]) => '<option value="' + v + '"' +
        ((v === wm || (v === -1 && ![0, 3, 6, 12, 24].includes(wm))) ? ' selected' : '') + '>' + l + '</option>').join('');
    const maintOpts = [[0, 'Không bảo trì'], [3, 'Sau 3 tháng'], [6, 'Sau 6 tháng'],
      [9, 'Sau 9 tháng'], [12, 'Sau 12 tháng'], [-1, 'Tuỳ chỉnh...']]
      .map(([v, l]) => '<option value="' + v + '"' +
        ((v === mm || (v === -1 && ![0, 3, 6, 9, 12].includes(mm))) ? ' selected' : '') + '>' + l + '</option>').join('');
    const field = (label, id, value, attrs) =>
      '<div class="form-group"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) + '" autocomplete="off" ' + (attrs || '') + ' /></div>';
    const acField = (label, id, value, attrs) =>
      '<div class="form-group quote-ac-wrap"><label class="form-label">' + label + '</label>' +
      '<input id="' + id + '" class="form-control" value="' + esc(value) + '" autocomplete="off" ' + (attrs || '') + ' />' +
      '<div class="quote-ac-list" id="' + id + 'Ac" style="display:none"></div></div>';

    const calStrip = days7.map(d => {
      const n = countJobsInItems(byDay[d.iso]);
      return '<button type="button" class="job-cal-day' + (d.isToday ? ' today' : '') +
        (selectedDay === d.iso ? ' selected' : '') + '" data-day="' + d.iso + '"' +
        ' aria-pressed="' + (selectedDay === d.iso) + '"' +
        (d.isToday ? ' aria-label="Hôm nay, ngày ' + d.day + '/' + d.month + '"' : '') + '>' +
        '<span class="job-cal-wd">' + d.weekday + '</span>' +
        '<span class="job-cal-num">' + d.day + '</span>' +
        '<span class="job-cal-mon">thg ' + d.month + '</span>' +
        '<span class="job-cal-dot" aria-hidden="true"></span>' +
        (n ? '<span class="job-cal-count">' + n + '</span>' : '') +
        '</button>';
    }).join('');
    const calendar = '<div class="tool-card job-cal-card"><h3 class="tool-heading-icon"><span>Lịch 7 ngày tới ' +
      '<span class="job-cal-range">· ' + calendarRangeLabel(days7) + '</span></span></h3>' +
      '<div class="job-cal-strip">' + calStrip + '</div>' +
      '<div class="job-cal-summary">' + esc(calSummaryText(days7, byDay, selectedDay)) + '</div></div>';

    const apptReminders = reminders.filter(it => it.type === 'appointment');
    const otherReminders = reminders.filter(it => it.type !== 'appointment');
    const shownOther = visibleMaintenanceReminders(otherReminders, remindersExpanded, REMINDER_PAGE);
    const hiddenOther = otherReminders.length - shownOther.length;
    // Việc đã hẹn và Nhắc bảo trì là hai khung riêng (Lily 2026-12-22).
    const banner =
      (apptReminders.length
        ? '<div class="tool-card job-reminder-card job-appt-card">' +
          '<h3 class="tool-heading-icon">' + window.hvacIcon('pin','ui-svg ui-svg-sm') + '<span>Việc đã hẹn (' + apptReminders.length + ')</span></h3>' +
          apptReminders.map(it => scheduleItemHtml(it, scheduleActions(it, true))).join('') +
          '</div>'
        : '') +
      (otherReminders.length
        ? '<div class="tool-card job-reminder-card job-maint-card">' +
          '<h3 class="tool-heading-icon"><span>Nhắc bảo trì (' + otherReminders.length + ')</span></h3>' +
          shownOther.map(it => scheduleItemHtml(it, scheduleActions(it, true))).join('') +
          (hiddenOther > 0 || remindersExpanded
            ? '<button type="button" class="btn btn-secondary job-reminders-toggle">' +
              (remindersExpanded ? 'Thu gọn' : 'Xem thêm ' + hiddenOther + ' nhắc nữa') +
              '</button>' : '') +
          '</div>'
        : '');

    const list = shown.map(j => {
      const appt = isAppointment(j);
      const meta1 = [formatJobDateTime(j), plannedTypeLabel(j.plannedType),
        appt ? j.plannedNote : '', j.device, appt ? '' : j.work].filter(Boolean).join(' • ');
      const meta2 = [j.customerPhone,
        !appt && j.total > 0 ? 'Thu ' + formatVND(j.total) : ''].filter(Boolean).join(' • ');
      const partsLine = !appt && partsSummary(j)
        ? '<div class="job-item-meta">Vật tư: ' + esc(partsSummary(j)) +
          (jobItemsTotal(j.items) > 0 ? ' • ' + formatVND(jobItemsTotal(j.items)) : '') + '</div>' : '';
      return '<div class="job-item"><div class="job-item-head">' +
        '<strong class="job-item-name">' + esc(j.customerName || 'Khách chưa tên') + '</strong>' +
        (appt ? '<span class="job-badge appt">' + window.hvacIcon('pin','ui-svg ui-svg-xs') + ' Đã hẹn</span>'
          : warrantyBadge(j) + (maintenanceBadge(j) || '')) + '</div>' +
        (meta1 ? '<div class="job-item-meta">' + esc(meta1) + '</div>' : '') +
        (meta2 ? '<div class="job-item-meta">' + esc(meta2) + '</div>' : '') + partsLine +
        addrMapLine(j) +
        '<div class="job-item-actions">' + (appt ? appointmentActions(j) : '') + openBtn(j) +
        (appt ? '' :
          '<button type="button" class="btn btn-secondary job-export" data-id="' + esc(j.id) + '" data-ext="pdf">Xuất PDF</button>' +
          '<button type="button" class="btn btn-secondary job-export" data-id="' + esc(j.id) + '" data-ext="xlsx">Xuất Excel</button>') +
        '<button type="button" class="btn btn-secondary job-del" data-id="' + esc(j.id) + '">Xoá</button></div></div>';
    }).join('');

    // Nút Tạo công việc chính: đầu tab Công việc, ngay trên lịch 7 ngày —
    // chỗ đầu tiên nhìn thấy khi vào xem lịch/nhắc việc. Panel ghi ca chỉ
    // bung ra khi bấm nút (không form thường trực, không thẻ thống kê).
    const createBtn = '<button type="button" class="btn btn-primary job-create-btn" id="jCreateWork">+ Tạo công việc</button>';
    // Bảng ghi/sửa ca dùng chung: mở ở tab nơi bấm nút (Công việc hoặc Lịch sử).
    // Hai chế độ: Hẹn việc (chưa biết làm gì, ghi tối thiểu để nhớ) và
    // Ghi ca đã làm (đầy đủ tiền/bảo hành/bảo trì).
    const apptMode = isAppointment(draft);
    const panelTitle = panelSource === 'maint-complete' ? 'Đã hoàn thành bảo trì'
      : panelSource === 'complete' ? 'Hoàn thành việc đã hẹn'
      : editingId ? (apptMode ? 'Sửa việc đã hẹn' : 'Sửa ca đã lưu')
      : (panelSource === 'quote' ? 'Tạo công việc từ báo giá' : 'Tạo công việc');
    const panelHint = panelSource === 'maint-complete'
      ? 'Điền việc đã làm, vật tư, tiền và bảo hành/bảo trì kế tiếp rồi bấm Lưu ca. Lịch nhắc bảo trì cũ sẽ tự tắt/dời, không nhắc trùng.'
      : panelSource === 'complete'
      ? 'Điền việc đã làm, vật tư, tiền và bảo hành/bảo trì tính từ hôm nay rồi bấm Lưu ca.'
      : apptMode
        ? 'Chưa biết sửa gì cũng ghi được: khách, ngày/giờ hẹn và việc dự kiến. Làm xong bấm Hoàn thành để điền chi tiết.'
        : (panelSource === 'quote' ? 'Đã điền sẵn từ báo giá, kiểm tra rồi bấm Lưu ca.'
          : 'Điền thông tin ca đã làm rồi bấm Lưu ca. Khách cũ gõ vài ký tự là tự điền.');
    const modeTabs = '<div class="sub-tabs sub-tabs-2 job-mode-tabs" id="jModeTabs">' +
      [['hen', window.hvacIcon('pin') + ' Hẹn việc'], ['done', window.hvacIcon('check') + ' Ghi ca đã làm']]
        .map(([v, l]) => '<button type="button" class="sub-tab-btn' +
          ((apptMode ? 'hen' : 'done') === v ? ' active' : '') +
          '" data-jmode="' + v + '">' + l + '</button>').join('') + '</div>';
    const plannedChips = '<div class="form-group"><label class="form-label">Loại việc dự kiến</label>' +
      '<div class="job-planned-chips" id="jPlannedChips">' +
      Object.entries(PLANNED_TYPES).map(([v, l]) =>
        '<button type="button" class="job-planned-chip' + (draft.plannedType === v ? ' active' : '') +
        '" data-planned="' + v + '" aria-pressed="' + (draft.plannedType === v) + '">' + l + '</button>').join('') + '</div></div>';
    const commonFields =
      acField('Tên khách', 'jCustName', draft.customerName, 'placeholder="Gõ tên để tìm khách cũ"') +
      acField('SĐT khách', 'jCustPhone', draft.customerPhone, 'inputmode="tel" placeholder="Gõ SĐT để tìm"') +
      // Lily 2026-12-22: giờ trước, ngày tháng sau; ô giờ bấm mở bộ
      // chọn giờ của app (time-picker.js), không dùng đồng hồ hệ thống.
      '<div class="form-row-2 job-form-row">' +
        '<div class="form-group"><label class="form-label">Giờ hẹn <span class="form-label-hint">(trống = cả ngày)</span></label>' +
        '<button type="button" id="jTimeBtn" class="form-control job-time-field' +
          (draft.time ? '' : ' is-empty') + '" aria-label="Chọn giờ hẹn">' +
          window.hvacIcon('clock', 'ui-svg ui-svg-sm') +
          '<span class="job-time-value">' + esc(draft.time || 'Cả ngày') + '</span></button>' +
        '<input id="jTime" type="hidden" value="' + esc(draft.time || '') + '" /></div>' +
        field(apptMode ? 'Ngày hẹn' : 'Ngày làm', 'jDate', draft.date, 'type="date"') +
      '</div>' +
      '<div class="form-group"><label class="form-label">Địa chỉ khách</label>' +
      '<input id="jCustAddress" class="form-control" value="' + esc(draft.customerAddress) +
      '" autocomplete="off" placeholder="Gõ địa chỉ hoặc bấm Định vị" />' +
      (window.HVAC_ADDRESS ? window.HVAC_ADDRESS.buttonsHtml() : '') + '</div>' +
      acField('Thiết bị (loại + hãng/model)', 'jDevice', draft.device, 'placeholder="VD: Máy lạnh Aqua 1HP, gõ aqua để gợi ý"');
    const apptFields = plannedChips +
      '<div class="form-group"><label class="form-label">Việc dự kiến</label>' +
      '<textarea id="jPlannedNote" class="form-control" rows="2" ' +
      'placeholder="VD: Bảo trì máy lạnh, tới kiểm tra mới biết sửa gì">' + esc(draft.plannedNote) + '</textarea></div>' +
      field('Ghi chú', 'jNote', draft.note, 'placeholder="VD: khách chỉ rảnh buổi sáng"');
    const doneFields =
      '<div class="form-group"><label class="form-label">Lỗi / việc đã làm</label>' +
      '<textarea id="jWork" class="form-control" rows="2" placeholder="VD: Không lạnh, vệ sinh + nạp gas R32">' + esc(draft.work) + '</textarea></div>' +
      '<div class="form-group"><label class="form-label">Vật tư đã thay</label>' +
      '<div id="jItems">' +
        (draft.items && draft.items.length ? draft.items : [{}, {}]).map(jobItemRowHtml).join('') +
      '</div>' +
      '<button type="button" class="btn btn-secondary" id="jAddItem">+ Thêm dòng</button>' +
      '<div class="job-items-total" id="jItemsTotal"></div></div>' +
      '<div class="form-row-2 job-form-row">' +
        field('Tiền công (đ)', 'jLabor', draft.labor > 0 ? draft.labor.toLocaleString('vi-VN') : '', 'inputmode="numeric" placeholder="Nhập tiền công"') +
        field('Tổng thu (đ)', 'jTotal', draft.total > 0 ? draft.total.toLocaleString('vi-VN') : '', 'inputmode="numeric" placeholder="Nhập tổng thu"') +
      '</div>' +
      '<div class="job-total-hint">Tổng thu tự gợi ý = vật tư + tiền công, sửa đè được.</div>' +
      '<div class="form-row-2 job-form-row">' +
        '<div class="form-group"><label class="form-label">Bảo hành</label>' +
        '<select id="jWarranty" class="form-control">' + warrantyOpts + '</select></div>' +
        '<div class="form-group"><label class="form-label">Bảo trì</label>' +
        '<select id="jMaintenance" class="form-control">' + maintOpts + '</select></div>' +
      '</div>' +
      '<div class="form-row-2 job-form-row">' +
        '<div class="form-group" id="jWarrantyCustomWrap" style="display:' +
          ([0, 3, 6, 12, 24].includes(wm) ? 'none' : 'block') + '">' +
        '<label class="form-label">Số tháng bảo hành</label>' +
        '<input id="jWarrantyCustom" class="form-control" type="number" min="0" value="' + wm + '" /></div>' +
        '<div class="form-group" id="jMaintenanceCustomWrap" style="display:' +
          ([0, 3, 6, 9, 12].includes(mm) ? 'none' : 'block') + '">' +
        '<label class="form-label">Số tháng bảo trì</label>' +
        '<input id="jMaintenanceCustom" class="form-control" type="number" min="0" value="' + mm + '" /></div>' +
      '</div>' +
      '<div class="job-warranty-end" id="jWarrantyEnd"></div>' +
      field('Ghi chú', 'jNote', draft.note, 'placeholder="VD: hẹn kiểm tra lại sau 1 tuần"');
    // Form đang mở mà render lại (đổi ngày lịch, bỏ qua, chuyển chế độ…)
    // thì không bung animation mở form nữa — motion.js thấy
    // data-motion-expanded sẽ bỏ qua, tránh lag/chồng chữ mỗi lần render.
    const formCardWasOpen = !!document.getElementById('jFormCard');
    const editPanel = !panelOpen ? '' :
      '<div class="tool-card" id="jFormCard"' +
        (formCardWasOpen ? ' data-motion-expanded="1"' : '') +
        '><h3 class="tool-heading-icon"><span>' +
        panelTitle + '</span></h3>' +
      '<div class="quote-hint">' + panelHint + '</div>' +
      modeTabs + commonFields + (apptMode ? apptFields : doneFields) +
      '<div class="quote-btn-row">' +
        '<button type="button" class="btn btn-primary" id="jSave">' +
          (apptMode ? (editingId ? 'Lưu thay đổi' : 'Lưu hẹn') : (editingId ? 'Lưu thay đổi' : 'Lưu ca')) + '</button>' +
        '<button type="button" class="btn btn-secondary" id="jCancel">Huỷ</button>' +
      '</div>' +
      (apptMode ? '' :
        '<div class="quote-btn-row">' +
          '<button type="button" class="btn btn-secondary" id="jExportPdf">Xuất PDF gửi khách</button>' +
          '<button type="button" class="btn btn-secondary" id="jExportXlsx">Xuất Excel gửi khách</button>' +
        '</div>') +
      '</div>';
    // Tab Công việc: nút Tạo công việc + panel (khi mở tại đây) + lịch + nhắc.
    workHost.innerHTML = createBtn + (panelLocation === 'work' ? editPanel : '') + calendar + banner;
    // Tab Lịch sử: bảng sửa ca (khi mở tại đây) + 2 tab nhỏ Ca đã lưu / Báo giá đã lưu.
    const subTabs = '<div class="sub-tabs sub-tabs-2" id="historySubTabs" style="margin-bottom:12px;">' +
      [['jobs', 'Ca đã lưu'], ['quotes', 'Báo giá đã lưu']]
        .map(([v, l]) => '<button type="button" class="sub-tab-btn' + (historySub === v ? ' active' : '') +
          '" data-hsub="' + v + '">' + l + '</button>').join('') + '</div>';
    const jobsCard =
      '<div class="tool-card"><div class="jobs-card-head">' +
      '<h3 class="tool-heading-icon"><span>Ca đã lưu (' + jobs.length + ')</span></h3>' +
      '<button type="button" class="btn btn-primary job-create-btn-small" id="jCreateHistory">+ Tạo công việc</button></div>' +
      '<div class="form-group"><input id="jSearch" class="form-control" value="' + esc(searchQ) +
        '" placeholder="Tìm khách, SĐT, máy, việc đã làm (không cần dấu)" autocomplete="off" /></div>' +
      '<div class="sub-tabs sub-tabs-4" id="jFilterTabs" style="margin-bottom:12px;">' +
        [['all', 'Tất cả'], ['hen', 'Đã hẹn'], ['active', 'Còn BH'], ['expired', 'Hết BH']]
          .map(([v, l]) => '<button type="button" class="sub-tab-btn' + (filterMode === v ? ' active' : '') +
            '" data-jfilter="' + v + '">' + l + '</button>').join('') +
      '</div>' +
      (list || '<div class="quote-empty">' + (jobs.length ? 'Không có ca nào khớp tìm kiếm/lọc.' :
        'Chưa có ca nào. Bấm + Tạo công việc ở trên, hoặc tạo từ một báo giá đã lưu ở tab nhỏ bên cạnh.') + '</div>') +
      '</div>';
    historyHost.innerHTML = (panelLocation === 'history' ? editPanel : '') + subTabs +
      (historySub === 'quotes' ? savedQuotesCard : jobsCard);
    bindJobEvents();
    if (quoteApi && quoteApi.bindSavedQuotesEvents) {
      quoteApi.bindSavedQuotesEvents(historyHost, () => {
        collectDraft();
        renderJobsPreservingScroll();
      });
    }
    updateWarrantyEndLabel();
    updateJobTotals();
    updateJobsBadge();
    lastRenderDay = todayIso();
  }

  function renderJobsPreservingScroll() {
    const y = window.scrollY;
    renderJobs();
    window.scrollTo(0, y);
    // Khôi phục lại sau khi layout/animation ổn định để trang không nhảy.
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(() => window.scrollTo(0, y));
    }
    setTimeout(() => window.scrollTo(0, y), 60);
  }

  function collectDraft() {
    if (!document.getElementById('jCustName')) return draft || blankDraft();
    const prev = draft || blankDraft();
    const has = id => !!document.getElementById(id);
    const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    // Trường không hiện ở chế độ hiện tại thì giữ giá trị cũ (chuyển
    // Hẹn việc <-> Ghi ca đã làm không mất dữ liệu đã điền).
    const wSel = parseInt(val('jWarranty'), 10);
    const months = has('jWarranty')
      ? (wSel === -1 ? (parseInt(val('jWarrantyCustom'), 10) || 0) : (wSel || 0))
      : prev.warrantyMonths;
    const mSel = parseInt(val('jMaintenance'), 10);
    const maintMonths = has('jMaintenance')
      ? (mSel === -1 ? (parseInt(val('jMaintenanceCustom'), 10) || 0) : (mSel || 0))
      : prev.maintenanceMonths;
    const date = val('jDate') || todayIso();
    // Ngày làm/số tháng bảo trì không đổi thì giữ ngày đã dời lịch (Đã bảo trì).
    const keepMaint = prev.date === date && prev.maintenanceMonths === maintMonths
      ? prev.nextMaintenanceDate : '';
    draft = sanitizeJob({
      id: editingId || '',
      status: prev.status,
      plannedType: prev.plannedType,
      plannedNote: has('jPlannedNote') ? val('jPlannedNote') : prev.plannedNote,
      date,
      time: sanitizeTime(val('jTime')),
      customerName: val('jCustName'),
      customerPhone: val('jCustPhone'),
      customerAddress: val('jCustAddress'),
      device: val('jDevice'),
      work: has('jWork') ? val('jWork') : prev.work,
      items: document.getElementById('jItems')
        ? Array.from(document.querySelectorAll('#jItems .job-item-row')).map(row => ({
            name: row.querySelector('.qi-name').value.trim(),
            unit: row.querySelector('.qi-unit').value.trim(),
            qty: parseFloat(row.querySelector('.qi-qty').value) || 0,
            price: parseMoney(row.querySelector('.qi-price').value)
          }))
        : prev.items,
      labor: has('jLabor') ? parseMoney(val('jLabor')) : prev.labor,
      total: has('jTotal') ? parseMoney(val('jTotal')) : prev.total,
      warrantyMonths: months,
      maintenanceMonths: maintMonths,
      nextMaintenanceDate: keepMaint,
      note: val('jNote'),
      quoteId: prev.quoteId
    });
    return draft;
  }

  function updateWarrantyEndLabel() {
    const el = document.getElementById('jWarrantyEnd');
    if (!el) return;
    const d = collectDraft();
    const parts = [d.warrantyMonths > 0
      ? 'Bảo hành tới ngày ' + formatDateVi(d.warrantyEnd) + ' (' + d.warrantyMonths + ' tháng)'
      : 'Không bảo hành'];
    parts.push(d.maintenanceMonths > 0
      ? 'bảo trì ngày ' + formatDateVi(d.nextMaintenanceDate) + ' (' + d.maintenanceMonths + ' tháng, đã lưu lên lịch nhắc)'
      : 'không hẹn bảo trì');
    el.textContent = parts.join(' • ') + '.';
  }

  // Đồng bộ số việc đến hạn lên badge icon app (Android qua bridge,
  // chỉ provider/broadcast của launcher, không đăng thông báo chung;
  // PWA bỏ qua). 0 = xoá badge.
  function syncAppBadge(n) {
    const bridge = typeof window !== 'undefined' && window.AndroidBridge;
    if (bridge && typeof bridge.setAppBadgeCount === 'function') {
      try { bridge.setAppBadgeCount(n); } catch (e) {}
    }
  }

  // Đẩy danh sách hẹn sắp tới xuống native để đặt báo thức nhắc trước
  // 1 giờ. Gọi từ updateJobsBadge nên tự chạy khi mở app và sau mỗi
  // lần render (lưu/sửa/xoá/hoàn thành hẹn đều render lại).
  function syncAppointmentReminders() {
    const bridge = typeof window !== 'undefined' && window.AndroidBridge;
    if (bridge && typeof bridge.scheduleAppointmentReminders === 'function') {
      try {
        bridge.scheduleAppointmentReminders(
          JSON.stringify(appointmentReminders(savedJobs())));
      } catch (e) {}
    }
  }

  // Qua ngày mới mà app vẫn mở (qua đêm/resume không qua visibilitychange):
  // render lại để mục Bỏ qua hôm qua trở lại thẻ nhắc.
  // Gọi từ updateJobsBadge (chuông/tab) nhưng hoãn 1 nhịp để không đệ quy
  // renderJobs -> updateJobsBadge.
  let dayRefreshQueued = false;
  function refreshIfDayChanged() {
    if (!lastRenderDay || lastRenderDay === todayIso() || dayRefreshQueued) return false;
    dayRefreshQueued = true;
    setTimeout(() => {
      dayRefreshQueued = false;
      if (!selectedDay || selectedDay < todayIso()) selectedDay = todayIso();
      renderJobsPreservingScroll();
      maybeNotifyWork('open');
    }, 0);
    return true;
  }

  function updateJobsBadge() {
    refreshIfDayChanged();
    syncAppointmentReminders();
    const n = badgeCount(activeReminders(savedJobs()));
    ['jobsTabBadge', 'headerWorkBadge'].forEach(id => {
      const badge = document.getElementById(id);
      if (!badge) return;
      badge.textContent = n > 0 ? String(n) : '';
      badge.style.display = n > 0 ? '' : 'none';
    });
    syncAppBadge(n);
    return n;
  }

  const NOTIF_KEY = 'hvac_jobs_notif_v1';
  // Đẩy thông báo công việc lên điện thoại: native qua bridge, PWA qua
  // Notification API (chỉ khi đã được cấp quyền). Chống lặp: cùng một tập
  // việc trong cùng ngày chỉ thông báo một lần.
  function maybeNotifyWork(reason) {
    const reminders = notificationItems(activeReminders(savedJobs()));
    const summary = notificationSummary(reminders);
    if (!summary) return false;
    const key = notificationDedupeKey(reminders);
    if (loadJSON(NOTIF_KEY, '') === key) return false;
    let posted = false;
    const bridge = typeof window !== 'undefined' && window.AndroidBridge;
    if (bridge && typeof bridge.postWorkNotificationWithCount === 'function') {
      posted = !!bridge.postWorkNotificationWithCount(summary.title, summary.body, summary.count);
    } else if (bridge && typeof bridge.postWorkNotification === 'function') {
      posted = !!bridge.postWorkNotification(summary.title, summary.body);
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try { new Notification(summary.title, { body: summary.body }); posted = true; } catch (e) {}
    }
    if (posted) saveJSON(NOTIF_KEY, key);
    return posted;
  }

  // Cập nhật thành tiền từng dòng + tổng vật tư; Tổng thu tự gợi ý
  // = vật tư + tiền công trừ khi người dùng đã sửa đè khác gợi ý.
  function updateJobTotals() {
    const rows = document.querySelectorAll('#jItems .job-item-row');
    let itemsTotal = 0;
    rows.forEach(row => {
      const qty = parseFloat(row.querySelector('.qi-qty').value) || 0;
      const price = parseMoney(row.querySelector('.qi-price').value);
      const total = Math.round(qty * price);
      itemsTotal += total;
      row.querySelector('.qi-total').textContent = formatVND(total);
    });
    const totalEl = document.getElementById('jItemsTotal');
    if (totalEl) totalEl.textContent = 'Tổng vật tư: ' + formatVND(itemsTotal);
    const laborEl = document.getElementById('jLabor');
    const grandEl = document.getElementById('jTotal');
    if (grandEl && grandEl.dataset.auto !== '0') {
      const suggested = itemsTotal + parseMoney(laborEl ? laborEl.value : 0);
      grandEl.value = suggested > 0 ? suggested.toLocaleString('vi-VN') : '';
    }
  }
  function bindJobItemRow(row) {
    const quote = (typeof window !== 'undefined' && window.HVAC_QUOTE) || null;
    const nameInp = row.querySelector('.qi-name');
    const priceInp = row.querySelector('.qi-price');
    const box = row.querySelector('.qi-ac');
    row.querySelectorAll('input').forEach(inp =>
      inp.addEventListener('input', updateJobTotals));
    nameInp.addEventListener('input', () => {
      const q = nameInp.value.trim();
      if (!q || !quote || !quote.searchCatalog) { box.style.display = 'none'; return; }
      const matches = quote.searchCatalog(loadJSON(CATALOG_KEY, []), q, 10);
      if (!matches.length) { box.style.display = 'none'; return; }
      box.innerHTML = matches.map((it, i) =>
        '<button type="button" class="quote-ac-item" data-i="' + i + '"><strong>' + esc(it.name) + '</strong>' +
        '<span>' + esc([it.unit, it.price > 0 ? formatVND(it.price) : '',
          it.seed ? 'gợi ý' : 'đã nhớ'].filter(Boolean).join(' • ')) + '</span></button>').join('');
      box.style.display = 'block';
      box.querySelectorAll('.quote-ac-item').forEach(btn =>
        btn.addEventListener('pointerdown', e => {
          e.preventDefault();
          const it = matches[Number(btn.dataset.i)];
          if (!it) return;
          nameInp.value = it.name;
          if (it.unit) row.querySelector('.qi-unit').value = it.unit;
          if (it.price > 0 && parseMoney(priceInp.value) === 0) {
            priceInp.value = it.price.toLocaleString('vi-VN');
          }
          box.style.display = 'none';
          updateJobTotals();
        }));
    });
    nameInp.addEventListener('blur', () => setTimeout(() => { box.style.display = 'none'; }, 200));
    priceInp.addEventListener('blur', () => {
      const pr = parseMoney(priceInp.value);
      priceInp.value = pr ? pr.toLocaleString('vi-VN') : '';
      updateJobTotals();
    });
    row.querySelector('.qi-clear').addEventListener('click', () => {
      nameInp.value = '';
      row.querySelector('.qi-unit').value = '';
      row.querySelector('.qi-qty').value = '';
      priceInp.value = '';
      box.style.display = 'none';
      updateJobTotals();
      nameInp.focus({ preventScroll: true });
    });
    row.querySelector('.qi-remove').addEventListener('click', () => {
      row.remove();
      updateJobTotals();
    });
  }
  function bindAutocomplete(inputId, getMatches, onPick) {
    const input = document.getElementById(inputId);
    const list = document.getElementById(inputId + 'Ac');
    if (!input || !list) return;
    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (!q) { list.style.display = 'none'; return; }
      const matches = getMatches(q);
      if (!matches.length) { list.style.display = 'none'; return; }
      list.innerHTML = matches.map((m, i) =>
        '<button type="button" class="quote-ac-item" data-i="' + i + '"><strong>' + esc(m.title) + '</strong>' +
        (m.sub ? '<span>' + esc(m.sub) + '</span>' : '') + '</button>').join('');
      list.style.display = 'block';
      list.querySelectorAll('.quote-ac-item').forEach(btn =>
        btn.addEventListener('click', () => {
          list.style.display = 'none';
          onPick(matches[Number(btn.dataset.i)].data);
        }));
    });
    input.addEventListener('blur', () => setTimeout(() => { list.style.display = 'none'; }, 200));
  }

  // Mở panel ghi ca mới trống ở tab được chỉ định (work/history).
  function openCreatePanel(location) {
    if (panelOpen && panelLocation === location && !editingId && panelSource === 'new') {
      const card = document.getElementById('jFormCard');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;  // đang điền dở ở chính tab này: giữ nguyên, chỉ cuộn tới
    }
    editingId = null;
    maintSourceId = null;
    panelOpen = true;
    panelLocation = location;
    panelSource = 'new';
    if (location === 'history') historySub = 'jobs';
    draft = blankDraft('hen');  // mặc định Hẹn việc: ghi nhanh để nhớ
    renderJobs();
    const card = document.getElementById('jFormCard');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const name = document.getElementById('jCustName');
    if (name) name.focus();
  }

  // Hộp thoại Hẹn lại: giờ trước, ngày tháng sau (như form tạo việc);
  // ô giờ mở bộ chọn giờ của app, ô ngày dùng lịch của máy.
  function openReschedule(job) {
    if (typeof document === 'undefined' || !document.body) return;
    let time = sanitizeTime(job.time);
    const overlay = document.createElement('div');
    overlay.className = 'app-time-overlay job-reschedule-overlay';
    overlay.innerHTML =
      '<div class="app-time-box job-reschedule-box" role="dialog" aria-modal="true" aria-label="Hẹn lại">' +
        '<div class="app-time-title">Hẹn lại</div>' +
        '<div class="job-reschedule-who">' + esc(job.customerName || 'Khách chưa tên') +
          ' — hẹn cũ ' + esc(formatDateVi(job.date)) + (time ? ' ' + time : '') + '</div>' +
        '<div class="form-row-2 job-form-row job-reschedule-row">' +
          '<div class="form-group"><label class="form-label">Giờ hẹn <span class="form-label-hint">(trống = cả ngày)</span></label>' +
          '<button type="button" class="form-control job-time-field job-reschedule-time' +
            (time ? '' : ' is-empty') + '" aria-label="Chọn giờ hẹn lại">' +
            window.hvacIcon('clock', 'ui-svg ui-svg-sm') +
            '<span class="job-time-value">' + esc(time || 'Cả ngày') + '</span></button></div>' +
          '<div class="form-group"><label class="form-label">Ngày hẹn</label>' +
          '<input type="date" class="form-control job-reschedule-date" value="' + esc(job.date) + '" /></div>' +
        '</div>' +
        '<div class="app-time-actions">' +
          '<button type="button" class="btn btn-secondary job-reschedule-cancel">Huỷ</button>' +
          '<button type="button" class="btn btn-primary job-reschedule-save">Lưu hẹn lại</button>' +
        '</div>' +
      '</div>';
    const close = () => {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
    };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    };
    overlay.querySelector('.job-reschedule-time').addEventListener('click', () => {
      const pick = window.appTimePicker ? window.appTimePicker(time) : Promise.resolve(null);
      pick.then(v => {
        if (v === null || v === undefined) return;
        time = sanitizeTime(v);
        const btn = overlay.querySelector('.job-reschedule-time');
        btn.querySelector('.job-time-value').textContent = time || 'Cả ngày';
        btn.classList.toggle('is-empty', !time);
      });
    });
    overlay.querySelector('.job-reschedule-cancel').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    overlay.querySelector('.job-reschedule-save').addEventListener('click', () => {
      const date = overlay.querySelector('.job-reschedule-date').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        toastFn('Chọn ngày hẹn lại nhé');
        return;
      }
      const jobs = savedJobs().map(j =>
        j.id === job.id ? rescheduleAppointment(j, date, time) : j);
      if (!saveJSON(JOBS_KEY, sortJobs(jobs))) return; // giữ hộp thoại + ngày đang chọn
      // Hẹn lại thì bỏ dấu Bỏ qua hôm nay của hẹn này để nhắc theo lịch mới.
      const m = dismissMap();
      delete m[dismissKeyOf(job.id, 'appointment')];
      saveJSON(DISMISS_KEY, m);
      close();
      renderJobsPreservingScroll();
      toastFn('Đã hẹn lại ' + (job.customerName || 'khách') + ' — ' +
        formatDateVi(date) + (time ? ' ' + time : ' (cả ngày)'));
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
  }

  function bindJobEvents() {
    const timeBtn = document.getElementById('jTimeBtn');
    if (timeBtn) timeBtn.addEventListener('click', () => {
      const hidden = document.getElementById('jTime');
      const pick = window.appTimePicker
        ? window.appTimePicker(hidden ? hidden.value : '')
        : Promise.resolve(null);
      pick.then(v => {
        if (v === null || v === undefined) return;  // Huỷ: giữ nguyên
        if (hidden) hidden.value = sanitizeTime(v);
        const label = timeBtn.querySelector('.job-time-value');
        if (label) label.textContent = hidden && hidden.value ? hidden.value : 'Cả ngày';
        timeBtn.classList.toggle('is-empty', !(hidden && hidden.value));
      });
    });
    document.querySelectorAll('#jItems .job-item-row').forEach(bindJobItemRow);
    const addItem = document.getElementById('jAddItem');
    if (addItem) addItem.addEventListener('click', () => {
      const host = document.getElementById('jItems');
      const wrap = document.createElement('div');
      wrap.innerHTML = jobItemRowHtml({});
      const row = wrap.firstElementChild;
      host.appendChild(row);
      bindJobItemRow(row);
      updateJobTotals();
      row.querySelector('.qi-name').focus({ preventScroll: true });
    });
    const laborEl = document.getElementById('jLabor');
    if (laborEl) laborEl.addEventListener('input', updateJobTotals);
    const grandEl = document.getElementById('jTotal');
    if (grandEl) {
      grandEl.dataset.auto = (!draft.total ||
        draft.total === suggestedJobTotal(draft.items, draft.labor)) ? '1' : '0';
      grandEl.addEventListener('input', () => {
        const items = Array.from(document.querySelectorAll('#jItems .job-item-row')).map(row => ({
          name: row.querySelector('.qi-name').value,
          qty: parseFloat(row.querySelector('.qi-qty').value) || 0,
          price: parseMoney(row.querySelector('.qi-price').value)
        }));
        grandEl.dataset.auto =
          parseMoney(grandEl.value) === suggestedJobTotal(items, laborEl ? laborEl.value : 0)
            ? '1' : '0';
      });
      grandEl.addEventListener('blur', () => {
        const v = parseMoney(grandEl.value);
        grandEl.value = v ? v.toLocaleString('vi-VN') : '';
      });
    }
    if (laborEl) laborEl.addEventListener('blur', () => {
      const v = parseMoney(laborEl.value);
      laborEl.value = v ? v.toLocaleString('vi-VN') : '';
      updateJobTotals();
    });
    const createWork = document.getElementById('jCreateWork');
    if (createWork) createWork.addEventListener('click', () => openCreatePanel('work'));
    const createHistory = document.getElementById('jCreateHistory');
    if (createHistory) createHistory.addEventListener('click', () => openCreatePanel('history'));
    // Chuyển Hẹn việc <-> Ghi ca đã làm: giữ dữ liệu đã điền.
    document.querySelectorAll('#jModeTabs .sub-tab-btn').forEach(btn =>
      btn.addEventListener('click', () => {
        collectDraft();
        draft.status = btn.dataset.jmode === 'hen' ? 'hen' : 'done';
        draft = sanitizeJob(draft);
        renderJobsPreservingScroll();
      }));
    // Chip Loại việc: chỉ đổi trạng thái tại chỗ, KHÔNG render lại.
    // Trước đây mỗi lần bấm chip là dựng lại toàn bộ tab Công việc +
    // Lịch sử (innerHTML, gắn lại mọi handler, custom-select/motion
    // observer quét DOM, animation bung form chạy lại) nên bấm rất lag
    // và chữ chồng/ghost như video Lily gửi 2026-12-22. draft.plannedType
    // được collectDraft() giữ từ prev nên lưu ca vẫn đúng loại đã chọn.
    document.querySelectorAll('.job-planned-chip').forEach(btn =>
      btn.addEventListener('click', () => {
        if (!draft) draft = blankDraft();
        draft.plannedType = draft.plannedType === btn.dataset.planned ? '' : btn.dataset.planned;
        document.querySelectorAll('.job-planned-chip').forEach(chip => {
          const on = chip.dataset.planned === draft.plannedType;
          chip.classList.toggle('active', on);
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }));
    document.querySelectorAll('.job-directions').forEach(btn =>
      btn.addEventListener('click', () => {
        if (window.HVAC_ADDRESS) window.HVAC_ADDRESS.openDirections(btn.dataset.address, toastFn);
      }));
    // Hoàn thành việc đã hẹn: mở form đầy đủ, ngày làm = hôm nay để
    // bảo hành/bảo trì tính từ ngày hoàn thành.
    document.querySelectorAll('.job-complete').forEach(btn =>
      btn.addEventListener('click', () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        if (!job) return;
        editingId = job.id;
        maintSourceId = null;
        panelOpen = true;
        panelSource = 'complete';
        panelLocation = btn.closest('#tool-jobs') ? 'work' : 'history';
        if (panelLocation === 'history') historySub = 'jobs';
        draft = sanitizeJob(Object.assign({}, job, {
          status: 'done',
          date: todayIso(),
          work: job.work || job.plannedNote || '',
          warrantyMonths: job.warrantyMonths || 0,
          nextMaintenanceDate: ''
        }));
        renderJobs();
        const card = document.getElementById('jFormCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
    // Huỷ hẹn: khách bỏ, không dùng dịch vụ nữa -> hỏi xác nhận rồi xoá
    // hẹn hẳn (không vào lịch sử ca, không nhắc nữa; render lại sẽ đồng
    // bộ huỷ báo thức nhắc trước 1 giờ).
    document.querySelectorAll('.job-cancel-appt').forEach(btn =>
      btn.addEventListener('click', async () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        if (!job) return;
        collectDraft();
        if (!await appConfirm('Huỷ hẹn của ' + (job.customerName || 'khách này') +
          '? Hẹn sẽ bị xoá hẳn và không nhắc nữa.', { danger: true })) return;
        if (!saveJSON(JOBS_KEY, savedJobs().filter(j => j.id !== job.id))) return;
        const m = dismissMap();
        delete m[dismissKeyOf(job.id, 'appointment')];
        saveJSON(DISMISS_KEY, m);
        if (editingId === job.id) { editingId = null; panelOpen = false; draft = blankDraft(); }
        renderJobsPreservingScroll();
        toastFn('Đã huỷ hẹn ' + (job.customerName || 'khách'));
      }));
    document.querySelectorAll('.job-reschedule').forEach(btn =>
      btn.addEventListener('click', () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        if (job) openReschedule(job);
      }));
    if (window.HVAC_ADDRESS) window.HVAC_ADDRESS.bind('jCustAddress', toastFn, () => collectDraft());
    const quote = (typeof window !== 'undefined' && window.HVAC_QUOTE) || null;
    const custMatches = q => {
      const customers = loadJSON(CUSTOMER_KEY, []);
      const found = quote && quote.searchCustomers
        ? quote.searchCustomers(customers, q, 8)
        : customers.filter(c => normalizeName([c.name, c.phone].join(' ')).includes(normalizeName(q))).slice(0, 8);
      return found.map(c => ({ title: c.name || 'Khách chưa tên', sub: [c.phone, c.address].filter(Boolean).join(' • '), data: c }));
    };
    const fillCustomer = c => {
      if (c.name) document.getElementById('jCustName').value = c.name;
      if (c.phone) document.getElementById('jCustPhone').value = c.phone;
      if (c.address) document.getElementById('jCustAddress').value = c.address;
      collectDraft();
    };
    bindAutocomplete('jCustName', custMatches, fillCustomer);
    bindAutocomplete('jCustPhone', custMatches, fillCustomer);
    bindAutocomplete('jDevice', q => {
      if (!quote || !quote.searchCatalog) return [];
      return quote.searchCatalog(loadJSON(CATALOG_KEY, []), q, 8)
        .map(it => ({ title: it.name, sub: it.unit || '', data: it }));
    }, it => { document.getElementById('jDevice').value = it.name; collectDraft(); });

    ['jDate', 'jWarranty', 'jWarrantyCustom', 'jMaintenance', 'jMaintenanceCustom'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => {
        if (id === 'jWarranty') {
          const wrap = document.getElementById('jWarrantyCustomWrap');
          if (wrap) wrap.style.display = el.value === '-1' ? 'block' : 'none';
        }
        if (id === 'jMaintenance') {
          const wrap = document.getElementById('jMaintenanceCustomWrap');
          if (wrap) wrap.style.display = el.value === '-1' ? 'block' : 'none';
        }
        updateWarrantyEndLabel();
      });
    });

    document.querySelectorAll('.job-cal-day').forEach(btn =>
      btn.addEventListener('click', () => {
        collectDraft();
        // Bấm ngày chỉ đổi tô màu + dòng tóm tắt (không còn panel).
        selectedDay = btn.dataset.day;
        renderJobsPreservingScroll();
      }));
    document.querySelectorAll('.job-reminders-toggle').forEach(btn =>
      btn.addEventListener('click', () => {
        collectDraft();
        remindersExpanded = !remindersExpanded;
        renderJobsPreservingScroll();
      }));
    document.querySelectorAll('.job-maint-done').forEach(btn =>
      btn.addEventListener('click', () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        if (!job) return;
        editingId = null;
        maintSourceId = job.id;
        panelOpen = true;
        panelSource = 'maint-complete';
        panelLocation = btn.closest('#tool-jobs') ? 'work' : 'history';
        if (panelLocation === 'history') historySub = 'jobs';
        draft = maintenanceCompletionDraft(job);
        renderJobs();
        const card = document.getElementById('jFormCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
    // Xuất phiếu công việc PDF/Excel gửi khách (dùng chung bộ tạo file
    // của báo giá, cửa hàng lấy hồ sơ mặc định trong Cài đặt).
    const exportJob = (job, ext) => {
      const d = sanitizeJob(job);
      if (!d.customerName && !d.customerPhone) {
        toastFn('Điền tên hoặc SĐT khách trước khi xuất phiếu nhé');
        return;
      }
      if (!quote || !quote.exportJobReceipt) {
        toastFn('Chưa xuất được file, thử lại sau nhé');
        return;
      }
      const store = quote.defaultStoreProfile ? quote.defaultStoreProfile() : null;
      quote.exportJobReceipt(jobExportDoc(d, store), ext);
    };
    const exportPdfBtn = document.getElementById('jExportPdf');
    if (exportPdfBtn) exportPdfBtn.addEventListener('click', () => exportJob(collectDraft(), 'pdf'));
    const exportXlsxBtn = document.getElementById('jExportXlsx');
    if (exportXlsxBtn) exportXlsxBtn.addEventListener('click', () => exportJob(collectDraft(), 'xlsx'));
    document.querySelectorAll('.job-export').forEach(btn =>
      btn.addEventListener('click', () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        if (job) exportJob(job, btn.dataset.ext);
      }));
    const saveBtn = document.getElementById('jSave');
    if (saveBtn) saveBtn.addEventListener('click', () => {
      const d = collectDraft();
      if (!d.customerName && !d.customerPhone && !d.work && !d.device && !d.plannedNote) {
        toastFn(isAppointment(d)
          ? 'Điền ít nhất tên/SĐT khách hoặc việc dự kiến nhé'
          : 'Điền ít nhất tên/SĐT khách hoặc việc đã làm nhé');
        return;
      }
      const now = Date.now();
      let jobs = savedJobs();
      if (editingId) {
        const old = jobs.find(j => j.id === editingId);
        d.id = editingId;
        d.createdAt = old ? old.createdAt : now;
        d.updatedAt = now;
        jobs = jobs.map(j => (j.id === editingId ? sanitizeJob(d) : j));
      } else {
        d.id = 'job_' + now + '_' + jobs.length;
        d.createdAt = now;
        d.updatedAt = now;
        jobs = [sanitizeJob(d)].concat(jobs);
      }
      if (panelSource === 'maint-complete' && maintSourceId) {
        jobs = applyMaintenanceCompletion(jobs, maintSourceId, d);
      }
      if (!saveJSON(JOBS_KEY, sortJobs(jobs))) {
        // Chưa lưu được (đầy bộ nhớ…): giữ nguyên panel + dữ liệu đang
        // nhập để thử lại, không báo "đã lưu". Toast lỗi đã hiện.
        draft = d;
        return;
      }
      let sideOk = true;
      // Vật tư đã thay được nhớ vào danh mục chung với báo giá (kèm giá).
      if (quote && quote.rememberCatalogItems && d.items && d.items.length) {
        sideOk = saveJSON(CATALOG_KEY, quote.rememberCatalogItems(loadJSON(CATALOG_KEY, []), d.items, now)) && sideOk;
      }
      // Nhớ khách vào danh sách chung với báo giá.
      if (quote && quote.upsertCustomer && (d.customerName || d.customerPhone)) {
        sideOk = saveJSON(CUSTOMER_KEY, quote.upsertCustomer(loadJSON(CUSTOMER_KEY, []), {
          name: d.customerName, phone: d.customerPhone, address: d.customerAddress, note: ''
        }, now)) && sideOk;
      }
      editingId = null;
      maintSourceId = null;
      panelOpen = false;
      panelSource = 'new';
      draft = blankDraft();
      renderJobsPreservingScroll();
      toastFn(!sideOk
        ? 'Đã lưu ca, nhưng chưa nhớ được khách/vật tư vì bộ nhớ máy có vấn đề'
        : isAppointment(d)
          ? 'Đã lưu hẹn — xem ở Công cụ > Công việc / Lịch sử'
          : 'Đã lưu ca — xem ở Công cụ > Lịch sử');
      if (jobReminders([sanitizeJob(d)]).length) maybeNotifyWork('save');
    });
    const cancelBtn = document.getElementById('jCancel');
    if (cancelBtn) cancelBtn.addEventListener('click', () => {
      editingId = null;
      maintSourceId = null;
      panelOpen = false;
      panelSource = 'new';
      draft = blankDraft();
      renderJobsPreservingScroll();
    });
    document.querySelectorAll('#historySubTabs .sub-tab-btn').forEach(btn =>
      btn.addEventListener('click', () => {
        collectDraft();
        historySub = btn.dataset.hsub;
        renderJobsPreservingScroll();
      }));

    const search = document.getElementById('jSearch');
    if (search) search.addEventListener('input', () => {
      collectDraft();
      searchQ = search.value;
      const pos = search.selectionStart;
      renderJobsPreservingScroll();
      const s2 = document.getElementById('jSearch');
      s2.focus();
      try { s2.setSelectionRange(pos, pos); } catch (e) {}
    });
    document.querySelectorAll('#jFilterTabs .sub-tab-btn').forEach(btn =>
      btn.addEventListener('click', () => {
        collectDraft();
        filterMode = btn.dataset.jfilter;
        renderJobsPreservingScroll();
      }));

    document.querySelectorAll('.job-open').forEach(btn =>
      btn.addEventListener('click', () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        if (!job) return;
        editingId = job.id;
        maintSourceId = null;
        panelOpen = true;
        panelSource = 'edit';
        panelLocation = btn.closest('#tool-jobs') ? 'work' : 'history';
        if (panelLocation === 'history') historySub = 'jobs';
        draft = sanitizeJob(job);
        renderJobs();
        const card = document.getElementById('jFormCard');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
    document.querySelectorAll('.job-del').forEach(btn =>
      btn.addEventListener('click', async () => {
        const job = savedJobs().find(j => j.id === btn.dataset.id);
        collectDraft();
        if (!await appConfirm('Xoá ca của ' + ((job && job.customerName) || 'khách này') + '?',
          { danger: true })) return;
        if (!saveJSON(JOBS_KEY, savedJobs().filter(j => j.id !== btn.dataset.id))) return;
        if (editingId === btn.dataset.id) { editingId = null; panelOpen = false; draft = blankDraft(); }
        renderJobsPreservingScroll();
        toastFn('Đã xoá ca');
      }));
    document.querySelectorAll('.job-dismiss').forEach(btn =>
      btn.addEventListener('click', () => {
        collectDraft();
        const m = dismissMap();
        if (btn.dataset.type === 'appointment') return;
        m[btn.dataset.id + ':' + (btn.dataset.type || 'maintenance')] = todayIso();
        saveJSON(DISMISS_KEY, m);
        renderJobsPreservingScroll();
      }));
  }

  // Tạo công việc từ báo giá đã lưu (gọi từ quote.js): mở bảng điền sẵn ở tab Lịch sử.
  function prefillFromQuote(sq) {
    editingId = null;
    maintSourceId = null;
    panelOpen = true;
    panelLocation = 'history';
    panelSource = 'quote';
    historySub = 'jobs';
    draft = jobFromQuote(sq);
    renderJobs();
    if (openJobsFn) openJobsFn();
    toastFn('Đã điền từ báo giá — chọn Hẹn việc hoặc Ghi ca đã làm rồi bấm Lưu');
  }

  let addrDelegationBound = false;
  let dayWatchBound = false;
  function initJobsTool(opts) {
    if (opts && opts.showToast) toastFn = opts.showToast;
    if (opts && opts.openJobs) openJobsFn = opts.openJobs;
    // Địa chỉ trong thẻ nhắc/lịch/ca đã lưu: gắn một lần bằng delegation
    // trên document để không mất handler mỗi lần render lại danh sách.
    // Bấm là mở Google Maps chỉ đường tới nhà khách (ưu tiên toạ độ).
    if (!addrDelegationBound && typeof document !== 'undefined') {
      addrDelegationBound = true;
      document.addEventListener('click', e => {
        const btn = e.target && e.target.closest ? e.target.closest('.job-addr-map') : null;
        if (!btn) return;
        if (window.HVAC_ADDRESS) window.HVAC_ADDRESS.openDirections(btn.dataset.address, toastFn);
      });
    }
    renderJobs();
    setTimeout(() => maybeNotifyWork('open'), 800);
    // App để mở qua đêm: sang ngày mới tự render lại + nhắc lại các mục
    // đã Bỏ qua hôm qua (chuông, thẻ nhắc, thông báo), không cần mở lại app.
    if (!dayWatchBound && typeof document !== 'undefined') {
      dayWatchBound = true;
      const checkDay = () => { refreshIfDayChanged(); };
      setInterval(checkDay, 60000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkDay();
      });
      window.addEventListener('focus', checkDay);
      window.addEventListener('pageshow', checkDay);
    }
    return badgeCount(activeReminders(savedJobs()));
  }

  function getBackupData() { return { jobs: savedJobs() }; }
  function applyBackupData(data, mode) {
    if (!data || !Array.isArray(data.jobs)) return false;
    if (!saveJSON(JOBS_KEY, mode === 'replace' ? sortJobs(data.jobs) : mergeJobs(savedJobs(), data.jobs))) {
      return false; // app.js sẽ quay lui các phần khác, không khôi phục một phần
    }
    editingId = null;
    panelOpen = false;
    panelSource = 'new';
    selectedDay = todayIso();
    draft = blankDraft();
    renderJobs();
    return true;
  }

  return {
    JOBS_KEY, DISMISS_KEY, MAX_JOBS,
    normalizeName, parseMoney, formatVND, todayIso, addMonthsIso, warrantyEndIso, warrantyDaysLeft,
    nextMaintenanceIso, maintenanceDaysLeft, next7Days, calendarRangeLabel, countJobsInItems,
    calSummaryText, scheduleItemsForJob, itemsByDay,
    jobReminders, rollMaintenance, PLANNED_TYPES, plannedTypeLabel, isAppointment,
    sanitizeJobItems, jobItemsTotal, suggestedJobTotal, partsSummary, itemsFromLegacyParts,
    maintenanceCompletionDraft, applyMaintenanceCompletion, jobExportDoc,
    badgeCount, notificationItems,
    sanitizeJob, sortJobs, filterJobs, monthStats, mergeJobs, jobFromQuote,
    sanitizeTime, formatJobDateTime, notificationSummary, notificationDedupeKey,
    appointmentReminders, APPT_REMIND_BEFORE_MS, syncAppointmentReminders,
    rescheduleAppointment, dismissKeyOf, isDismissedOn, pruneDismissed, activeRemindersOn,
    visibleMaintenanceReminders,
    initJobsTool, prefillFromQuote, openCreateWork: () => openCreatePanel('work'), getBackupData, applyBackupData, updateJobsBadge, maybeNotifyWork,
    refresh: renderJobsPreservingScroll
  };
});
