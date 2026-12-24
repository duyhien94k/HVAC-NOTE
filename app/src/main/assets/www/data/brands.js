/**
 * Danh sách các hãng Điện lạnh & Gia dụng (Máy lạnh HVAC, Máy giặt, Tủ lạnh)
 * Kèm hướng dẫn nhanh cách gọi mã lỗi & đọc đèn nháy trên board / remote
 */
window.HVAC_BRANDS = [
  {
    id: 'daikin',
    name: 'Daikin',
    color: '#0097E0',
    category: 'Máy lạnh Dân dụng • SkyAir • VRV',
    devices: ['ac'],
    systems: ['residential', 'commercial', 'vrv'],
    checkMethod: 'Hướng remote vào dàn lạnh, nhấn giữ nút CANCEL 5 giây đến khi màn hình hiện "00". Nhấn nhả từng lần nút CANCEL để dò mã; tiếng bíp dài liên tục là mã lỗi đang xảy ra. Với board dàn nóng Inverter, đếm số lần nháy đèn LED xanh (HAP) để xác định tình trạng chạy/lỗi.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh (Gọi mã bằng Remote)',
        color: '#3B76B8',
        steps: [
          'Hướng remote về phía dàn lạnh, nhấn giữ nút CANCEL khoảng 5 giây đến khi màn hình hiện "00".',
          'Nhấn nhả từng lần nút CANCEL để dò qua từng mã lỗi.',
          'Khi dàn lạnh phát tiếng bíp dài liên tục, mã hiển thị trên màn hình là lỗi đang xảy ra.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Board dàn nóng Inverter',
        color: '#D4871C',
        steps: [
          'Quan sát và đếm số lần nháy đèn LED xanh (HAP) trên board dàn nóng để xác định tình trạng chạy hoặc mã lỗi.'
        ]
      }
    ]
  },
  {
    id: 'panasonic',
    name: 'Panasonic',
    color: '#005BAC',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: nhấn giữ nút CHECK 5 giây rồi bấm TIMER ▲/▼, tiếng bíp dài 4 giây là mã lỗi (hoặc đếm nháy đèn TIMER). Máy giặt: hiển thị mã U/H trực tiếp (U11, U12, H01...). Tủ lạnh Inverter: đếm số lần nháy đèn LED đỏ trên board công suất hoặc kiểm tra mã Hxx trên màn hình.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Nhấn giữ nút CHECK trên remote khoảng 5 giây đến khi màn hình hiện "--".',
          'Bấm TIMER ▲ / ▼ để dò mã; khi nghe tiếng bíp dài 4 giây là mã lỗi đang xảy ra.',
          'Dòng không gọi qua remote: đếm nhịp nháy đèn TIMER trên mặt lạnh.'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị mã lỗi nhóm U / H trực tiếp trên màn hình (VD: U11, U12, H01...).'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh Inverter',
        color: '#2E8B57',
        steps: [
          'Đếm số lần nháy đèn LED đỏ trên board công suất Inverter.',
          'Hoặc đọc trực tiếp mã Hxx trên màn hình hiển thị (nếu có).'
        ]
      }
    ]
  },
  {
    id: 'mitsubishi',
    name: 'Mitsubishi Electric',
    color: '#D91E2A',
    category: 'Máy lạnh Dân dụng • Mr.Slim • City Multi',
    devices: ['ac', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'inverter_fridge'],
    checkMethod: 'Máy lạnh Mitsubishi Electric: đếm tổ hợp số lần nháy đèn RUN và TIMER (mỗi chu kỳ lặp lại sau 2–3 giây). Dòng Mr.Slim / City Multi: xem mã 4 số trên remote dây PAR. Tủ lạnh Mitsubishi: kiểm tra đèn nháy trên bảng điều khiển cánh cửa hoặc board Inverter.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh treo tường',
        color: '#3B76B8',
        steps: [
          'Đếm tổ hợp số lần nháy đèn RUN và đèn TIMER trên mặt lạnh.',
          'Mỗi chu kỳ báo lỗi lặp lại sau khoảng 2–3 giây.'
        ]
      },
      {
        icon: 'factory',
        title: 'Dòng Mr.Slim / City Multi',
        color: '#546E7A',
        steps: [
          'Xem trực tiếp mã lỗi 4 ký tự trên remote dây PAR.'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh Mitsubishi',
        color: '#2E8B57',
        steps: [
          'Kiểm tra nhịp đèn nháy trên bảng điều khiển cánh cửa hoặc trên board Inverter.'
        ]
      }
    ]
  },
  {
    id: 'lg',
    name: 'LG',
    color: '#A50034',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh không màn hình: đếm nhịp nháy LED (nháy chậm = hàng chục, nháy nhanh = hàng đơn vị). Máy giặt: hiển thị trực tiếp IE, OE, UE, dE, LE... Tủ lạnh Inverter: xem mã Er xx trên màn hình cánh tủ hoặc đếm số lần nháy đèn LED đỏ trên board chính/Inverter.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Dòng có màn hình: đọc trực tiếp mã CHxx trên mặt lạnh.',
          'Dòng không màn hình: đếm nhịp nháy LED (nháy chậm = hàng chục, nháy nhanh = hàng đơn vị).'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị trực tiếp mã lỗi trên màn hình: IE, OE, UE, dE, LE...'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh Inverter',
        color: '#2E8B57',
        steps: [
          'Đọc mã Er xx trên màn hình cánh tủ.',
          'Hoặc đếm số lần nháy đèn LED đỏ trên board chính / board Inverter.'
        ]
      }
    ]
  },
  {
    id: 'samsung',
    name: 'Samsung',
    color: '#1428A0',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh không màn hình: quan sát tổ hợp 3 đèn Operation, Timer, Turbo nhấp nháy. Máy giặt: hiển thị trực tiếp 4E/4C, 5E/5C, UE, dE, 3E. Tủ lạnh Inverter: đếm số lần nháy đèn LED đỏ trên board Inverter dàn nóng (1–10 lần) hoặc xem mã trên màn hình cửa.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Dòng có LED: đọc trực tiếp mã E1xx / C1xx trên dàn lạnh.',
          'Dòng không màn hình: quan sát tổ hợp 3 đèn Operation, Timer, Turbo nhấp nháy.'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị trực tiếp trên màn hình: 4E/4C, 5E/5C, UE, dE, 3E...'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh Inverter',
        color: '#2E8B57',
        steps: [
          'Đếm số lần nháy đèn LED đỏ trên board Inverter dàn nóng (1–10 lần).',
          'Hoặc kiểm tra mã hiển thị trực tiếp trên màn hình cánh cửa.'
        ]
      }
    ]
  },
  {
    id: 'toshiba',
    name: 'Toshiba',
    color: '#E60012',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: bấm nút CHECK rồi TIMER ▲/▼ tìm tiếng bíp dài 10 giây, hoặc đếm nháy đèn Operation/Timer/Pre-defrost. Máy giặt: hiển thị E1–E9, E7-x, Eb. Tủ lạnh: nhấn giữ phím kiểm tra hoặc đọc mã H1C–H7C / đèn nháy board.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Bấm nút CHECK (lỗ nhỏ trên remote) rồi bấm TIMER ▲ / ▼ để dò mã — tiếng bíp dài 10 giây là mã lỗi.',
          'Hoặc đếm nhịp nháy tổ hợp đèn Operation / Timer / Pre-defrost.'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị trực tiếp mã lỗi: E1–E9, E7-x, Eb.'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh',
        color: '#2E8B57',
        steps: [
          'Nhấn giữ phím kiểm tra để đọc mã H1C–H7C hoặc quan sát đèn nháy trên board.'
        ]
      }
    ]
  },
  {
    id: 'electrolux',
    name: 'Electrolux',
    color: '#011E41',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy giặt có màn hình: nhấn giữ đồng thời nút Start/Pause và nút bên cạnh (thường Extra Rinse/Delay) 3–5 giây để gọi mã Exx. Máy không màn hình: đếm số lần đèn Start/Pause nháy ĐỎ (hàng chục) và nháy XANH/VÀNG (hàng đơn vị).',
    checkSections: [
      {
        icon: 'washer',
        title: 'Máy giặt có màn hình',
        color: '#C95B2B',
        steps: [
          'Nhấn giữ đồng thời nút Start/Pause và nút bên cạnh (thường Extra Rinse hoặc Delay) trong 3–5 giây.',
          'Màn hình sẽ hiển thị mã lỗi nhóm Exx.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Máy giặt không màn hình',
        color: '#D4871C',
        steps: [
          'Đếm số lần đèn Start/Pause nháy ĐỎ = hàng chục.',
          'Đếm số lần nháy XANH / VÀNG = hàng đơn vị.'
        ]
      },
      {
        icon: 'wrench',
        title: 'Dòng board EWX11 / EWX13 / EWX14 (Diagnostic)',
        color: '#546E7A',
        steps: [
          'Trong chế độ Diagnostic, xoay bộ chọn chương trình đến vị trí 11 để đọc 3 mã lỗi gần nhất.',
          'Nhấn giữ đồng thời Start/Pause và phím gần nhất để xóa lỗi cuối trong bộ nhớ.',
          'Lưu ý hiển thị LED 7 đoạn: ký tự "b" hiển thị thành "H" (VD: EB1 → EH1, E6B → E6H, EDB → EDH).'
        ]
      }
    ]
  },
  {
    id: 'hitachi',
    name: 'Hitachi',
    color: '#C8102E',
    category: 'Máy lạnh • Tủ lạnh Inverter • Máy giặt',
    devices: ['ac', 'fridge', 'washer'],
    systems: ['residential', 'inverter_fridge', 'mono_fridge', 'front_load', 'top_load'],
    checkMethod: 'Máy lạnh: xem mã số 01–39, EE, b1–b5 trên màn hình/remote hoặc đếm nhịp nháy LED mặt lạnh. Tủ lạnh Hitachi Inverter nổi tiếng với mã đèn nháy: đếm số lần nháy đèn hình chiếc khóa (Key/Lock) hoặc LED đỏ LD301 trên board (chu kỳ nháy cách nhau 2–3 giây), hoặc đọc mã F0-xx / F1-xx / F3-xx trên màn hình cảm ứng.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Xem mã số 01–39, EE, b1–b5 trên màn hình / remote.',
          'Hoặc đếm nhịp nháy đèn LED trên mặt lạnh.'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh Inverter',
        color: '#2E8B57',
        steps: [
          'Đếm số lần nháy đèn hình chiếc khóa (Key/Lock) hoặc đèn LED đỏ LD301 trên board (chu kỳ lặp lại cách nhau 2–3 giây).',
          'Dòng màn hình cảm ứng: đọc trực tiếp mã F0-xx / F1-xx / F3-xx.'
        ]
      }
    ]
  },
  {
    id: 'aqua',
    name: 'Aqua / Sanyo',
    color: '#0095D9',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: hiển thị mã E1/E2/E4/E7/F1 hoặc đếm nhịp nháy đèn Power/Timer. Máy giặt: hiển thị E1, E2, E4, FC. Tủ lạnh Inverter: đếm số lần nháy LED trên board Inverter hoặc mã E0/E1/F1/F3.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E1, E2, E4, E7, F1 trên mặt lạnh.',
          'Dòng không màn hình: đếm nhịp nháy đèn Power / Timer.'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị trực tiếp trên màn hình: E1, E2, E4, FC.'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh Inverter',
        color: '#2E8B57',
        steps: [
          'Đếm số lần nháy LED trên board Inverter hoặc đọc mã E0, E1, F1, F3.'
        ]
      }
    ]
  },
  {
    id: 'sharp',
    name: 'Sharp',
    color: '#D7000F',
    category: 'Máy lạnh • Tủ lạnh • Máy giặt',
    devices: ['ac', 'fridge', 'washer'],
    systems: ['residential', 'inverter_fridge', 'top_load', 'front_load'],
    checkMethod: 'Máy lạnh không màn hình: đếm số lần nháy đèn vàng Timer (1, 2, 3, 5, 14 lần; nghỉ 3 giây giữa các chu kỳ). Tủ lạnh: đọc U04/E01 hoặc đếm nhịp nháy đèn. Máy giặt: hiển thị E1, E2, E3, E12, C2.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Dòng không màn hình: đếm số lần nháy đèn vàng Timer (1, 2, 3, 5, 14 lần; nghỉ 3 giây giữa các chu kỳ).'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị trực tiếp trên màn hình: E1, E2, E3, E12, C2.'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh',
        color: '#2E8B57',
        steps: [
          'Đọc mã U04 / E01 trên màn hình hoặc đếm nhịp nháy đèn báo.'
        ]
      }
    ]
  },
  {
    id: 'reetech',
    name: 'Reetech',
    color: '#006837',
    category: 'Máy lạnh Dân dụng • Thương mại',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Dòng RTV-B/RTV-DM hiển thị trực tiếp E0–E6, P0–P4, F0–F6 trên LED mặt lạnh. Dòng RT-BM/BN đọc theo đèn nháy Timer/Defrost/Operation.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Dòng RTV-B / RTV-DM',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E0–E6, P0–P4, F0–F6 trên màn hình LED mặt lạnh.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dòng RT-BM / BN',
        color: '#D4871C',
        steps: [
          'Đọc theo nhịp đèn nháy Timer / Defrost / Operation trên dàn lạnh.'
        ]
      }
    ]
  },
  {
    id: 'nagakawa',
    name: 'Nagakawa',
    color: '#0071BC',
    category: 'Máy lạnh Treo tường • Âm trần • Tủ đứng',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị trực tiếp mã E0–E8, F6–F8, EL, ED, EC, H1–H9, P4 trên LED dàn lạnh hoặc mặt nạ Cassette. Dòng không màn hình đếm nhịp nháy đèn báo.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Dòng có màn hình / Cassette',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E0–E8, F6–F8, EL, ED, EC, H1–H9, P4 trên LED dàn lạnh hoặc mặt nạ Cassette.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dòng không màn hình',
        color: '#D4871C',
        steps: [
          'Đếm nhịp nháy đèn báo trên mặt lạnh để đối chiếu bảng mã.'
        ]
      }
    ]
  },
  {
    id: 'aux',
    name: 'AUX',
    color: '#0052A5',
    category: 'Máy lạnh Treo tường • Cassette',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị trực tiếp mã E1–E6, EC, EE, F1–F9 trên màn hình LED dàn lạnh. Ngắt CB 3 phút bật lại để kiểm tra lỗi tái phát.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E1–E6, EC, EE, F1–F9 trên màn hình LED dàn lạnh.',
          'Ngắt CB khoảng 3 phút rồi bật lại để xác nhận lỗi có tái phát hay không.'
        ]
      }
    ]
  },
  {
    id: 'hisense',
    name: 'Hisense',
    color: '#00A8A8',
    category: 'Máy lạnh Dân dụng • Multi',
    devices: ['ac'],
    systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị trực tiếp E1–E7, EA, EC, EE trên màn hình LED. Dòng không màn hình đếm số lần nháy đèn Power/Timer.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Dòng có màn hình',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E1–E7, EA, EC, EE trên màn hình LED mặt lạnh.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dòng không màn hình',
        color: '#D4871C',
        steps: [
          'Đếm số lần nháy đèn Power / Timer trên dàn lạnh.'
        ]
      }
    ]
  },
  {
    id: 'gree',
    name: 'Gree',
    color: '#0072CE',
    category: 'Máy lạnh Dân dụng • GMV VRF',
    devices: ['ac'],
    systems: ['residential', 'commercial', 'vrv'],
    checkMethod: 'Hiển thị trực tiếp mã E1–E8, F0–F9, H1–H6 trên mặt lạnh. Dòng không màn hình: đếm số lần nháy của 3 đèn Run (nháy Xanh), Cooling (nháy Vàng/Cam), Heating (nháy Đỏ) theo chu kỳ 3 giây.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Dòng có màn hình',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E1–E8, F0–F9, H1–H6 trên mặt lạnh.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dòng không màn hình',
        color: '#D4871C',
        steps: [
          'Đếm số lần nháy theo chu kỳ 3 giây của 3 đèn: Run (Xanh), Cooling (Vàng/Cam) và Heating (Đỏ).'
        ]
      }
    ]
  },
  {
    id: 'midea',
    name: 'Midea',
    color: '#00A0E9',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'vrv', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh không màn hình: quan sát đèn Operation & Timer nháy luân phiên/đồng thời (E1–E7, EC, P0–P4). Máy giặt hiển thị E10, E20, E30, E60 trực tiếp.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Dòng có LED: đọc trực tiếp mã E1–E7, EC, P0–P4.',
          'Dòng không màn hình: quan sát đèn Operation & Timer nháy luân phiên hoặc đồng thời.'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị trực tiếp trên màn hình: E10, E20, E30, E60.'
        ]
      }
    ]
  },
  {
    id: 'casper',
    name: 'Casper',
    color: '#F58220',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'commercial', 'front_load', 'top_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh & Máy giặt Casper hiển thị trực tiếp mã lỗi (E1–E5, F0, EL01, E10, E21, E30) trên màn hình LED. Dòng không LED: đếm số lần nháy đèn Power/Timer trên mặt nạ.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh & Máy giặt có LED',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã lỗi (E1–E5, F0, EL01, E10, E21, E30) trên màn hình LED.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dòng không màn hình LED',
        color: '#D4871C',
        steps: [
          'Đếm số lần nháy đèn Power / Timer trên mặt nạ dàn lạnh.'
        ]
      }
    ]
  },
  {
    id: 'beko',
    name: 'Beko',
    color: '#007DC5',
    category: 'Máy lạnh • Máy giặt • Tủ lạnh',
    devices: ['ac', 'washer', 'fridge'],
    systems: ['residential', 'front_load', 'inverter_fridge'],
    checkMethod: 'Máy lạnh: hiển thị trực tiếp E0–E5, EC, EL01, P0–P4 trên LED dàn lạnh. Máy giặt Beko hiển thị mã H1–H7, H11 hoặc E01–E18 trong chế độ Test (nhấn giữ Start/Pause khi vặn núm sang Cotton). Tủ lạnh hiển thị E0–E4 hoặc dấu chấm than đỏ.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E0–E5, EC, EL01, P0–P4 trên LED dàn lạnh.'
        ]
      },
      {
        icon: 'washer',
        title: 'Máy giặt',
        color: '#C95B2B',
        steps: [
          'Hiển thị mã H1–H7, H11 hoặc E01–E18 trong chế độ Test.',
          'Cách vào Test: nhấn giữ nút Start/Pause đồng thời vặn núm chọn chương trình sang Cotton.'
        ]
      },
      {
        icon: 'fridge',
        title: 'Tủ lạnh',
        color: '#2E8B57',
        steps: [
          'Hiển thị trực tiếp mã E0–E4 hoặc biểu tượng dấu chấm than đỏ.'
        ]
      }
    ]
  },
  {
    id: 'carrier',
    name: 'Carrier',
    color: '#004A98',
    category: 'Máy lạnh • Chiller 30XA/30XW',
    devices: ['ac'],
    systems: ['residential', 'commercial', 'chiller'],
    checkMethod: 'Dân dụng: hiển thị trực tiếp E1–E9, EC, P0–P4 hoặc đếm nháy đèn Run/Timer. Chiller 30XA/30XW: nhấn nút Alarm (chuông) trên Pro-Dialog+ / Touch Pilot.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh dân dụng',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E1–E9, EC, P0–P4 trên mặt lạnh.',
          'Dòng không LED: đếm nhịp nháy đèn Run / Timer.'
        ]
      },
      {
        icon: 'factory',
        title: 'Chiller 30XA / 30XW',
        color: '#546E7A',
        steps: [
          'Nhấn nút Alarm (biểu tượng chuông) trên bộ điều khiển Pro-Dialog+ hoặc Touch Pilot.'
        ]
      }
    ]
  },
  {
    id: 'trane',
    name: 'Trane',
    color: '#E31837',
    category: 'Chiller RTAC/RTHD/CVHF • Rooftop',
    devices: ['ac'],
    systems: ['commercial', 'chiller'],
    checkMethod: 'Xem trực tiếp trên màn hình Tracer CH530 / Symbio 800 trong mục "Active Diagnostics" hoặc "Historic Diagnostics".',
    checkSections: [
      {
        icon: 'factory',
        title: 'Chiller / Rooftop',
        color: '#546E7A',
        steps: [
          'Xem trực tiếp trên màn hình điều khiển Tracer CH530 hoặc Symbio 800.',
          'Vào mục "Active Diagnostics" (lỗi hiện tại) hoặc "Historic Diagnostics" (lịch sử lỗi).'
        ]
      }
    ]
  },
  {
    id: 'york',
    name: 'York',
    color: '#00549F',
    category: 'Chiller YVAA/YK/YMC2 • AHU',
    devices: ['ac'],
    systems: ['commercial', 'chiller'],
    checkMethod: 'Xem trên bảng điều khiển OptiView Control Center (History / Faults) hoặc MicroComputer Control Center.',
    checkSections: [
      {
        icon: 'factory',
        title: 'Chiller / AHU',
        color: '#546E7A',
        steps: [
          'Xem trên bảng điều khiển OptiView Control Center → mục History / Faults.',
          'Hoặc kiểm tra trực tiếp trên MicroComputer Control Center.'
        ]
      }
    ]
  },
  {
    id: 'fujitsu',
    name: 'Fujitsu / General',
    color: '#E60012',
    category: 'Máy lạnh Treo tường • Multi • Airstage',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Đếm số lần nháy đèn Operation (hàng chục) và đèn Timer (hàng đơn vị), hoặc đọc mã 2 ký tự (11–99, A1–A5) trên remote dây.',
    checkSections: [
      {
        icon: 'lightbulb',
        title: 'Đọc đèn nháy mặt lạnh',
        color: '#D4871C',
        steps: [
          'Đếm số lần nháy đèn Operation = hàng chục.',
          'Đếm số lần nháy đèn Timer = hàng đơn vị.'
        ]
      },
      {
        icon: 'snowflake',
        title: 'Remote dây',
        color: '#3B76B8',
        steps: [
          'Đọc trực tiếp mã lỗi 2 ký tự (11–99, A1–A5) trên màn hình remote dây.'
        ]
      }
    ]
  },
  {
    id: 'mhi',
    name: 'Mitsubishi Heavy',
    color: '#D91E2A',
    category: 'Máy lạnh SRK/SCM • HyperInverter',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị mã E1–E63 trên điều khiển có dây hoặc đếm nhịp nháy đèn RUN và TIMER trên mặt lạnh (dân dụng SRK/SCM).',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Điều khiển có dây',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã lỗi E1–E63 trên màn hình điều khiển có dây.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dân dụng SRK / SCM',
        color: '#D4871C',
        steps: [
          'Đếm nhịp nháy đèn RUN và đèn TIMER trên mặt lạnh.'
        ]
      }
    ]
  },
  {
    id: 'bosch',
    name: 'Bosch',
    color: '#EA0016',
    category: 'Máy lạnh Climate 3000i–8000i',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị trực tiếp mã ELxx, EHxx, ECxx, PCxx trên màn hình LED dàn lạnh (dòng Climate 3000i/5000i/6000i/8000i).',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh Climate 3000i–8000i',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã ELxx, EHxx, ECxx, PCxx trên màn hình LED dàn lạnh.'
        ]
      }
    ]
  },
  {
    id: 'haier',
    name: 'Haier',
    color: '#005AAB',
    category: 'Máy lạnh Dân dụng • Inverter',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị trực tiếp mã E1–E7, F1–F9 trên LED mặt lạnh hoặc đếm số lần nháy đèn LED dàn lạnh / dàn nóng.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Dòng có màn hình',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E1–E7, F1–F9 trên màn hình LED mặt lạnh.'
        ]
      },
      {
        icon: 'lightbulb',
        title: 'Dòng không màn hình',
        color: '#D4871C',
        steps: [
          'Đếm số lần nháy đèn LED trên dàn lạnh hoặc board dàn nóng.'
        ]
      }
    ]
  },
  {
    id: 'whirlpool',
    name: 'Whirlpool',
    color: '#EEB111',
    category: 'Máy lạnh SPIW • 6th Sense',
    devices: ['ac'],
    systems: ['residential'],
    checkMethod: 'Hiển thị trực tiếp mã E0–E6, EC, F1–F8, P0–P4 trên màn hình LED mặt lạnh hoặc kiểm tra đèn báo chế độ trên board.',
    checkSections: [
      {
        icon: 'snowflake',
        title: 'Máy lạnh',
        color: '#3B76B8',
        steps: [
          'Hiển thị trực tiếp mã E0–E6, EC, F1–F8, P0–P4 trên màn hình LED mặt lạnh.',
          'Dòng không LED: kiểm tra đèn báo chế độ nhấp nháy trên board.'
        ]
      }
    ]
  },
  {
    id: 'funiki', name: 'Funiki', color: '#E63312',
    category: 'Máy lạnh • Máy giặt',
    devices: ['ac', 'washer'], systems: ['residential', 'commercial', 'top_load'],
    checkMethod: 'Máy lạnh hiển thị trực tiếp mã E/F trên LED mặt lạnh; dòng âm trần/tủ đứng FC/FH hiện mã 3 ký tự E01–E09, FF. Đối chiếu series trên nhãn máy vì cùng mã khác nghĩa giữa treo tường và FC/FH.',
    checkSections: [{ icon: 'snowflake', title: 'Máy lạnh', color: '#3B76B8', steps: ['Đọc mã E/F trên màn hình LED dàn lạnh.', 'Kiểm tra series (treo tường hay FC/FH âm trần/tủ đứng) trước khi kết luận.'] }]
  },
  {
    id: 'tcl', name: 'TCL', color: '#E60012',
    category: 'Máy lạnh • Máy giặt',
    devices: ['ac', 'washer'], systems: ['residential', 'front_load'],
    checkMethod: 'Máy lạnh Inverter hiển thị mã E/P trên LED mặt lạnh. Máy giặt cửa ngang hiển thị mã E1–E10, EP trên màn hình.',
    checkSections: [
      { icon: 'snowflake', title: 'Máy lạnh Inverter', color: '#3B76B8', steps: ['Đọc mã E0–E9, EA, EU, EF và mã bảo vệ P0–P9 trên LED.'] },
      { icon: 'washer', title: 'Máy giặt cửa ngang', color: '#C95B2B', steps: ['Đọc mã E1–E10, EP trên màn hình máy giặt.'] }
    ]
  },
  {
    id: 'comfee', name: 'Comfee', color: '#009444',
    category: 'Máy lạnh Inverter nền Midea',
    devices: ['ac'], systems: ['residential'],
    checkMethod: 'Hiển thị mã E/F/P trên LED mặt lạnh. Dòng Inverter nền Midea; máy cơ có thể khác mã, đối chiếu model trên nhãn.',
    checkSections: [{ icon: 'snowflake', title: 'Máy lạnh', color: '#3B76B8', steps: ['Đọc mã E0–E6, EC, F1/F2/F5, P0–P4 trên LED.', 'Đối chiếu model Inverter hay máy cơ trước khi kết luận.'] }]
  },
  {
    id: 'sumikura', name: 'Sumikura', color: '#0057A8',
    category: 'Máy lạnh SK Sumikura',
    devices: ['ac'], systems: ['residential'],
    checkMethod: 'Đèn mặt lạnh chớp liên tục và/hoặc hiện mã F/P/E theo dòng máy; bảng mã khác nhau theo series, đối chiếu nhãn máy.',
    checkSections: [{ icon: 'snowflake', title: 'Máy lạnh', color: '#3B76B8', steps: ['Đọc mã F1–F4, P2/P3, E3–E9 trên LED nếu có.', 'Đối chiếu series SK trên nhãn máy.'] }]
  },
  {
    id: 'kangaroo', name: 'Kangaroo', color: '#F26522',
    category: 'Máy giặt • Tủ đông / Tủ mát',
    devices: ['washer', 'fridge'], systems: ['top_load', 'tu_dong'],
    checkMethod: 'Máy giặt cửa trên hiện mã E/U trên màn hình. Tủ đông/tủ mát điện tử hiện mã E/F/H; mã thay đổi theo model, đối chiếu nhãn máy.',
    checkSections: [
      { icon: 'washer', title: 'Máy giặt cửa trên', color: '#C95B2B', steps: ['Đọc mã E1, E2, U3, U4, EA/EC trên màn hình.'] },
      { icon: 'fridge', title: 'Tủ đông / tủ mát', color: '#2E8B57', steps: ['Đọc mã E1–E3, F1, F2, H1 trên bảng điều khiển.'] }
    ]
  },
  {
    id: 'hikawa', name: 'Hikawa', color: '#00A651',
    category: 'Máy lạnh Treo tường • Âm trần',
    devices: ['ac'], systems: ['residential', 'commercial'],
    checkMethod: 'Hiển thị mã E/F/P trên LED mặt lạnh, kèm mã hệ EH/EL/EC/PC theo đời máy; đối chiếu series trên nhãn máy.',
    checkSections: [{ icon: 'snowflake', title: 'Máy lạnh', color: '#3B76B8', steps: ['Đọc mã E/F/P trên LED dàn lạnh.', 'Đối chiếu đời máy/series trước khi kết luận.'] }]
  },
  {
    id: 'asanzo', name: 'ASANZO', color: '#008ED2',
    category: 'Máy lạnh Treo tường',
    devices: ['ac'], systems: ['residential'],
    checkMethod: 'Hiển thị mã F/E/P trên LED mặt lạnh; đối chiếu model trên nhãn máy.',
    checkSections: [{ icon: 'snowflake', title: 'Máy lạnh', color: '#3B76B8', steps: ['Đọc mã F0–FA, E0–E5, P4–P8 trên LED.'] }]
  },
  {
    id: 'akito', name: 'Akito', color: '#E31E24',
    category: 'Máy lạnh Treo tường • Tủ đứng',
    devices: ['ac'], systems: ['residential', 'tu_dung'],
    checkMethod: 'Hiển thị mã E/P/F trên LED mặt lạnh; đối chiếu model trên nhãn máy.',
    checkSections: [{ icon: 'snowflake', title: 'Máy lạnh', color: '#3B76B8', steps: ['Đọc mã E/P/F trên LED dàn lạnh.'] }]
  }
];

window.DEVICE_TYPES = {
  ac: { label: 'Điều Hoà', icon: 'snowflake', color: '#3B76B8' },
  washer: { label: 'Máy giặt', icon: 'washer', color: '#C95B2B' },
  fridge: { label: 'Tủ lạnh', icon: 'fridge', color: '#2E8B57' }
};

window.HVAC_SYSTEM_TYPES = {
  residential: { label: 'Treo tường / Dân dụng', color: '#38BDF8', device: 'ac' },
  commercial: { label: 'Âm trần / Cassette', color: '#A78BFA', device: 'ac' },
  tu_dung: { label: 'Tủ đứng', color: '#546E7A', device: 'ac' },
  vrv: { label: 'VRV / VRF', color: '#F59E0B', device: 'ac' },
  chiller: { label: 'Chiller', color: '#2E8B57', device: 'ac' },
  front_load: { label: 'Cửa ngang', color: '#C95B2B', device: 'washer' },
  top_load: { label: 'Cửa trên', color: '#EC4899', device: 'washer' },
  inverter_fridge: { label: 'Inverter / SBS', color: '#2E8B57', device: 'fridge' },
  mono_fridge: { label: 'Tủ thường / Mono', color: '#22D3EE', device: 'fridge' },
  tu_dong: { label: 'Tủ đông / Tủ mát', color: '#2DD4BF', device: 'fridge' }
};

window.HVAC_SEVERITY = {
  critical: { label: 'Nghiêm trọng', color: '#DC3F3F', bg: 'rgba(220,63,63,0.14)' },
  warning: { label: 'Cảnh báo', color: '#D98A1F', bg: 'rgba(217,138,31,0.14)' },
  info: { label: 'Thông tin', color: '#4A7FC1', bg: 'rgba(74,127,193,0.14)' }
};
