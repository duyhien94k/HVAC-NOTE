/**
 * Danh sách các hãng Điện lạnh & Gia dụng (Máy lạnh HVAC, Máy giặt, Tủ lạnh)
 * Kèm hướng dẫn nhanh cách gọi mã lỗi & đọc đèn nháy trên bo mạch / remote
 */
window.HVAC_BRANDS = [
  {
    id: 'daikin',
    name: 'Daikin',
    color: '#0097E0',
    category: 'Máy lạnh Dân dụng • SkyAir • VRV',
    devices: ['ac'],
    systems: ['residential', 'commercial', 'vrv'],
    checkMethod: 'Hướng remote vào dàn lạnh, nhấn giữ nút CANCEL 5 giây đến khi màn hình hiện "00". Nhấn nhả từng lần nút CANCEL để dò mã; tiếng bíp dài liên tục là mã lỗi đang xảy ra. Với bo dàn nóng Inverter, đếm số lần nháy đèn LED xanh (HAP) để xác định tình trạng chạy/lỗi.'
  },
  {
    id: 'panasonic',
    name: 'Panasonic',
    color: '#005BAC',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: nhấn giữ nút CHECK 5 giây rồi bấm TIMER ▲/▼, tiếng bíp dài 4 giây là mã lỗi (hoặc đếm nháy đèn TIMER). Máy giặt: hiển thị mã U/H trực tiếp (U11, U12, H01...). Tủ lạnh Inverter: đếm số lần nháy đèn LED đỏ trên bo công suất hoặc kiểm tra mã Hxx trên màn hình.'
  },
  {
    id: 'mitsubishi',
    name: 'Mitsubishi Electric',
    color: '#D91E2A',
    category: 'Máy lạnh Dân dụng • Mr.Slim • City Multi',
    devices: ['ac', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'inverter_fridge'],
    checkMethod: 'Máy lạnh Mitsubishi Electric: đếm tổ hợp số lần nháy đèn RUN và TIMER (mỗi chu kỳ lặp lại sau 2–3 giây). Dòng Mr.Slim / City Multi: xem mã 4 số trên remote dây PAR. Tủ lạnh Mitsubishi: kiểm tra đèn nháy trên bảng điều khiển cánh cửa hoặc bo Inverter.'
  },
  {
    id: 'lg',
    name: 'LG',
    color: '#A50034',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh không màn hình: đếm nhịp nháy LED (nháy chậm = hàng chục, nháy nhanh = hàng đơn vị). Máy giặt: hiển thị trực tiếp IE, OE, UE, dE, LE... Tủ lạnh Inverter: xem mã Er xx trên màn hình cánh tủ hoặc đếm số lần nháy đèn LED đỏ trên bo mạch chính/Inverter.'
  },
  {
    id: 'samsung',
    name: 'Samsung',
    color: '#1428A0',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh không màn hình: quan sát tổ hợp 3 đèn Operation, Timer, Turbo nhấp nháy. Máy giặt: hiển thị trực tiếp 4E/4C, 5E/5C, UE, dE, 3E. Tủ lạnh Inverter: đếm số lần nháy đèn LED đỏ trên bo Inverter dàn nóng (1–10 lần) hoặc xem mã trên màn hình cửa.'
  },
  {
    id: 'toshiba',
    name: 'Toshiba',
    color: '#E60012',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: bấm nút CHECK rồi TIMER ▲/▼ tìm tiếng bíp dài 10 giây, hoặc đếm nháy đèn Operation/Timer/Pre-defrost. Máy giặt: hiển thị E1–E9, E7-x, Eb. Tủ lạnh: nhấn giữ phím kiểm tra hoặc đọc mã H1C–H7C / đèn nháy bo.'
  },
  {
    id: 'electrolux',
    name: 'Electrolux',
    color: '#011E41',
    category: 'Máy giặt • Tủ lạnh',
    devices: ['washer', 'fridge'],
    systems: ['front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy giặt có màn hình: nhấn giữ đồng thời nút Start/Pause và nút bên cạnh (thường Extra Rinse/Delay) 3–5 giây để gọi mã Exx. Máy không màn hình: đếm số lần đèn Start/Pause nháy ĐỎ (hàng chục) và nháy XANH/VÀNG (hàng đơn vị).'
  },
  {
    id: 'hitachi',
    name: 'Hitachi',
    color: '#C8102E',
    category: 'Máy lạnh • Tủ lạnh Inverter • Máy giặt',
    devices: ['ac', 'fridge', 'washer'],
    systems: ['residential', 'inverter_fridge', 'mono_fridge', 'front_load', 'top_load'],
    checkMethod: 'Máy lạnh: xem mã số 01–39, EE, b1–b5 trên màn hình/remote hoặc đếm nhịp nháy LED mặt lạnh. Tủ lạnh Hitachi Inverter nổi tiếng với mã đèn nháy: đếm số lần nháy đèn hình chiếc khóa (Key/Lock) hoặc LED đỏ LD301 trên bo mạch (chu kỳ nháy cách nhau 2–3 giây), hoặc đọc mã F0-xx / F1-xx / F3-xx trên màn hình cảm ứng.'
  },
  {
    id: 'aqua',
    name: 'Aqua / Sanyo',
    color: '#0095D9',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: hiển thị mã E1/E2/E4/E7/F1 hoặc đếm nhịp nháy đèn Power/Timer. Máy giặt: hiển thị E1, E2, E4, FC. Tủ lạnh Inverter: đếm số lần nháy LED trên bo Inverter hoặc mã E0/E1/F1/F3.'
  },
  {
    id: 'sharp',
    name: 'Sharp',
    color: '#D7000F',
    category: 'Máy lạnh • Tủ lạnh • Máy giặt',
    devices: ['ac', 'fridge', 'washer'],
    systems: ['residential', 'inverter_fridge', 'top_load', 'front_load'],
    checkMethod: 'Máy lạnh không màn hình: đếm số lần nháy đèn vàng Timer (1, 2, 3, 5, 14 lần; nghỉ 3 giây giữa các chu kỳ). Tủ lạnh: đọc U04/E01 hoặc đếm nhịp nháy đèn. Máy giặt: hiển thị E1, E2, E3, E12, C2.'
  },
  {
    id: 'reetech',
    name: 'Reetech',
    color: '#006837',
    category: 'Máy lạnh Dân dụng • Thương mại',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Dòng RTV-B/RTV-DM hiển thị trực tiếp E0–E6, P0–P4, F0–F6 trên LED mặt lạnh. Dòng RT-BM/BN đọc theo đèn nháy Timer/Defrost/Operation.'
  },
  {
    id: 'nagakawa',
    name: 'Nagakawa',
    color: '#0071BC',
    category: 'Máy lạnh Treo tường • Âm trần • Tủ đứng',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị trực tiếp mã E0–E8, F6–F8, EL, ED, EC, H1–H9, P4 trên LED dàn lạnh hoặc mặt nạ Cassette. Dòng không màn hình đếm nhịp nháy đèn báo.'
  },
  {
    id: 'aux',
    name: 'AUX',
    color: '#0052A5',
    category: 'Máy lạnh Treo tường • Cassette',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị trực tiếp mã E1–E6, EC, EE, F1–F9 trên màn hình LED dàn lạnh. Ngắt CB 3 phút bật lại để kiểm tra lỗi tái phát.'
  },
  {
    id: 'hisense',
    name: 'Hisense',
    color: '#00A8A8',
    category: 'Máy lạnh Dân dụng • Multi',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị trực tiếp E1–E7, EA, EC, EE trên màn hình LED. Dòng không màn hình đếm số lần nháy đèn Power/Timer.'
  },
  {
    id: 'gree',
    name: 'Gree',
    color: '#0072CE',
    category: 'Máy lạnh Dân dụng • GMV VRF',
    devices: ['ac'],
    systems: ['residential', 'commercial', 'vrv'],
    checkMethod: 'Hiển thị trực tiếp mã E1–E8, F0–F9, H1–H6 trên mặt lạnh. Dòng không màn hình: đếm số lần nháy của 3 đèn Run (nháy Xanh), Cooling (nháy Vàng/Cam), Heating (nháy Đỏ) theo chu kỳ 3 giây.'
  },
  {
    id: 'midea',
    name: 'Midea',
    color: '#00A0E9',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh không màn hình: quan sát đèn Operation & Timer nháy luân phiên/đồng thời (E1–E7, EC, P0–P4). Máy giặt hiển thị E10, E20, E30, E60 trực tiếp.'
  },
  {
    id: 'casper',
    name: 'Casper',
    color: '#F58220',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh & Máy giặt Casper hiển thị trực tiếp mã lỗi (E1–E5, F0, EL01, E10, E21, E30) trên màn hình LED. Dòng không LED: đếm số lần nháy đèn Power/Timer trên mặt nạ.'
  },
  {
    id: 'beko',
    name: 'Beko',
    color: '#007DC5',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'front_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: hiển thị trực tiếp E0–E5, EC, EL01, P0–P4 trên LED dàn lạnh. Máy giặt Beko hiển thị mã H1–H7, H11 hoặc E01–E18 trong chế độ Test (nhấn giữ Start/Pause khi vặn núm sang Cotton). Tủ lạnh hiển thị E0–E4 hoặc dấu chấm than đỏ.'
  },
  {
    id: 'carrier',
    name: 'Carrier',
    color: '#004A98',
    category: 'Máy lạnh • Chiller 30XA/30XW',
    devices: ['ac'],
    systems: ['residential', 'commercial', 'chiller'],
    checkMethod: 'Dân dụng: hiển thị trực tiếp E1–E9, EC, P0–P4 hoặc đếm nháy đèn Run/Timer. Chiller 30XA/30XW: nhấn nút Alarm (chuông) trên Pro-Dialog+ / Touch Pilot.'
  },
  {
    id: 'trane',
    name: 'Trane',
    color: '#E31837',
    category: 'Chiller RTAC/RTHD/CVHF • Rooftop',
    devices: ['ac'],
    systems: ['commercial', 'chiller'],
    checkMethod: 'Xem trực tiếp trên màn hình Tracer CH530 / Symbio 800 trong mục "Active Diagnostics" hoặc "Historic Diagnostics".'
  },
  {
    id: 'york',
    name: 'York',
    color: '#00549F',
    category: 'Chiller YVAA/YK/YMC2 • AHU',
    devices: ['ac'],
    systems: ['commercial', 'chiller'],
    checkMethod: 'Xem trên bảng điều khiển OptiView Control Center (History / Faults) hoặc MicroComputer Control Center.'
  },
  {
    id: 'fujitsu',
    name: 'Fujitsu / General',
    color: '#E60012',
    category: 'Máy lạnh Treo tường • Multi • Airstage',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Đếm số lần nháy đèn Operation (hàng chục) và đèn Timer (hàng đơn vị), hoặc đọc mã 2 ký tự (11–99, A1–A5) trên remote dây.'
  },
  {
    id: 'mhi',
    name: 'Mitsubishi Heavy',
    color: '#D91E2A',
    category: 'Máy lạnh SRK/SCM • HyperInverter',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị mã E1–E63 trên điều khiển có dây hoặc đếm nhịp nháy đèn RUN và TIMER trên mặt lạnh (dân dụng SRK/SCM).'
  },
  {
    id: 'bosch',
    name: 'Bosch',
    color: '#EA0016',
    category: 'Máy lạnh Climate 3000i–8000i',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị trực tiếp mã ELxx, EHxx, ECxx, PCxx trên màn hình LED dàn lạnh (dòng Climate 3000i/5000i/6000i/8000i).'
  },
  {
    id: 'haier',
    name: 'Haier',
    color: '#005AAB',
    category: 'Máy lạnh Dân dụng • Inverter',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị trực tiếp mã E1–E7, F1–F9 trên LED mặt lạnh hoặc đếm số lần nháy đèn LED dàn lạnh / dàn nóng.'
  },
  {
    id: 'whirlpool',
    name: 'Whirlpool',
    color: '#EEB111',
    category: 'Máy lạnh SPIW • 6th Sense',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị trực tiếp mã E0–E6, EC, F1–F8, P0–P4 trên màn hình LED mặt lạnh hoặc kiểm tra đèn báo chế độ trên bo mạch.'
  }
];

window.DEVICE_TYPES = {
  ac: { label: 'Điều Hoà', icon: '❄️', color: '#0EA5E9' },
  washer: { label: 'Máy giặt', icon: '🫧', color: '#8B5CF6' },
  fridge: { label: 'Tủ lạnh', icon: '🧊', color: '#10B981' }
};

window.HVAC_SYSTEM_TYPES = {
  residential: { label: 'Treo tường / Dân dụng', color: '#38BDF8', device: 'ac' },
  commercial: { label: 'Âm trần / Cassette', color: '#A78BFA', device: 'ac' },
  tu_dung: { label: 'Tủ đứng', color: '#06B6D4', device: 'ac' },
  vrv: { label: 'VRV / VRF', color: '#F59E0B', device: 'ac' },
  chiller: { label: 'Chiller', color: '#10B981', device: 'ac' },
  front_load: { label: 'Cửa ngang', color: '#8B5CF6', device: 'washer' },
  top_load: { label: 'Cửa trên', color: '#EC4899', device: 'washer' },
  inverter_fridge: { label: 'Inverter / SBS', color: '#10B981', device: 'fridge' },
  mono_fridge: { label: 'Tủ thường / Mono', color: '#22D3EE', device: 'fridge' }
};

window.HVAC_SEVERITY = {
  critical: { label: 'Nghiêm trọng', color: '#EF4444', bg: 'rgba(239,68,68,0.16)' },
  warning: { label: 'Cảnh báo', color: '#F59E0B', bg: 'rgba(245,158,11,0.16)' },
  info: { label: 'Thông tin', color: '#38BDF8', bg: 'rgba(56,189,248,0.16)' }
};
