/**
 * Dữ liệu kỹ thuật cho công cụ phụ trợ thợ Điện lạnh:
 * 1. Bảng áp suất - nhiệt độ bão hòa (PT Chart) cho R22, R32, R410A, R134a, R407C (PSIG)
 * 2. Bảng điện trở cảm biến nhiệt độ NTC (-15°C đến 50°C, 2kΩ → 200kΩ)
 * 3. Bảng trị số đầu dò Điều hòa theo từng hãng (kΩ @ 25°C)
 * 4. Bảng trị số đầu dò Tủ lạnh theo từng hãng (kΩ @ 25°C & 0°C / -10°C)
 * 5. Hệ số tính chọn công suất lạnh theo loại không gian
 */
window.HVAC_REFRIGERANTS = {
  R32: {
    name: 'R32 (HFC)',
    color: '#38BDF8',
    safety: 'A2L (Cháy nhẹ - cần hút chân không kỹ)',
    chargeMode: 'Nạp lỏng hoặc hơi (đơn chất)',
    suctionNormal: '115 – 145 PSI (0.8 – 1.0 MPa)',
    dischargeNormal: '380 – 480 PSI (2.6 – 3.3 MPa)',
    staticNormal: '230 – 260 PSI (@30°C)',
    superheat: '5 – 8 °C',
    subcooling: '4 – 7 °C',
    oil: 'POE / PVE (FW68S)',
    pt: {
      '-20': 44.3, '-15': 56.1, '-10': 69.8, '-5': 85.4,
      '0': 103.2, '2': 111.0, '4': 119.1, '5': 123.3, '6': 127.6, '7': 132.0,
      '8': 136.5, '10': 145.9, '12': 155.7, '15': 171.3, '20': 199.7,
      '25': 231.5, '30': 266.9, '35': 306.1, '40': 349.6, '45': 397.6, '50': 450.5, '55': 508.8
    }
  },
  R410A: {
    name: 'R410A (HFC)',
    color: '#F472B6',
    safety: 'A1 (Không cháy, áp suất cao)',
    chargeMode: 'BẮT BUỘC nạp thể lỏng (úp bình)',
    suctionNormal: '110 – 140 PSI (0.75 – 0.96 MPa)',
    dischargeNormal: '360 – 460 PSI (2.5 – 3.2 MPa)',
    staticNormal: '220 – 255 PSI (@30°C)',
    superheat: '5 – 8 °C',
    subcooling: '5 – 8 °C',
    oil: 'POE (Polyol Ester)',
    pt: {
      '-20': 43.3, '-15': 54.9, '-10': 68.3, '-5': 83.6,
      '0': 101.0, '2': 108.6, '4': 116.6, '5': 120.7, '6': 124.9, '7': 129.2,
      '8': 133.6, '10': 142.8, '12': 152.4, '15': 167.7, '20': 195.5,
      '25': 226.7, '30': 261.3, '35': 299.6, '40': 342.0, '45': 388.8, '50': 440.4, '55': 497.4
    }
  },
  R22: {
    name: 'R22 (HCFC)',
    color: '#22C55E',
    safety: 'A1 (Không cháy - đang lộ trình thay thế)',
    chargeMode: 'Nạp hơi hoặc lỏng (đơn chất)',
    suctionNormal: '65 – 80 PSI (0.45 – 0.55 MPa)',
    dischargeNormal: '220 – 280 PSI (1.5 – 1.9 MPa)',
    staticNormal: '140 – 160 PSI (@30°C)',
    superheat: '6 – 10 °C',
    subcooling: '5 – 8 °C',
    oil: 'Mineral Oil (Dầu khoáng MO)',
    pt: {
      '-20': 20.9, '-15': 28.1, '-10': 36.6, '-5': 46.5,
      '0': 57.7, '2': 62.6, '4': 67.8, '5': 70.5, '6': 73.2, '7': 76.0,
      '8': 78.9, '10': 84.8, '12': 91.0, '15': 100.8, '20': 118.6,
      '25': 138.6, '30': 160.7, '35': 185.2, '40': 212.2, '45': 241.9, '50': 274.4, '55': 309.9
    }
  },
  R134a: {
    name: 'R134a (Chiller / Tủ lạnh)',
    color: '#60A5FA',
    safety: 'A1 (Không cháy - Chiller ly tâm/trục vít)',
    chargeMode: 'Nạp lỏng hoặc hơi',
    suctionNormal: '30 – 45 PSI (Chiller: 35–42 PSI)',
    dischargeNormal: '130 – 185 PSI (0.9 – 1.3 MPa)',
    staticNormal: '95 – 115 PSI (@30°C)',
    superheat: '4 – 7 °C',
    subcooling: '4 – 7 °C',
    oil: 'POE (Polyol Ester)',
    pt: {
      '-20': 4.6, '-15': 9.1, '-10': 14.5, '-5': 20.7,
      '0': 27.9, '2': 31.1, '4': 34.4, '5': 36.2, '6': 38.0, '7': 39.8,
      '8': 41.7, '10': 45.6, '12': 49.8, '15': 56.3, '20': 68.3,
      '25': 81.9, '30': 97.2, '35': 114.2, '40': 133.1, '45': 154.0, '50': 177.1, '55': 202.5
    }
  },
  R407C: {
    name: 'R407C (Thay thế R22)',
    color: '#C084FC',
    safety: 'A1 (Hỗn hợp Zeotropic trượt nhiệt ~5°C)',
    chargeMode: 'BẮT BUỘC nạp thể lỏng (úp bình)',
    suctionNormal: '62 – 78 PSI (áp bão hòa sương)',
    dischargeNormal: '230 – 295 PSI (1.6 – 2.0 MPa)',
    staticNormal: '150 – 175 PSI (@30°C)',
    superheat: '6 – 9 °C',
    subcooling: '5 – 8 °C',
    oil: 'POE (Polyol Ester)',
    pt: {
      '-20': 17.5, '-15': 24.4, '-10': 32.7, '-5': 42.3,
      '0': 53.5, '2': 58.4, '4': 63.6, '5': 66.3, '6': 69.1, '7': 71.9,
      '8': 74.8, '10': 80.9, '12': 87.3, '15': 97.4, '20': 116.0,
      '25': 136.8, '30': 160.2, '35': 186.1, '40': 214.9, '45': 246.7, '50': 281.8, '55': 320.4
    }
  }
};

// Bảng điện trở cảm biến nhiệt độ NTC (kΩ) - chuẩn B=3950 phổ biến (từ -15°C cho tủ lạnh đến 50°C cho điều hòa)
window.HVAC_NTC_TABLE = [
  {"temp": -15, "r2k": 14.6, "r5k": 36.5, "r10k": 73, "r15k": 109.5, "r20k": 146, "r50k": 365},
  {"temp": -10, "r2k": 11.1, "r5k": 27.7, "r10k": 55.3, "r15k": 83, "r20k": 110.7, "r50k": 276.7},
  {"temp": -5, "r2k": 8.5, "r5k": 21.2, "r10k": 42.3, "r15k": 63.5, "r20k": 84.7, "r50k": 211.7},
  {"temp": 0, "r2k": 6.5, "r5k": 16.3, "r10k": 32.7, "r15k": 49, "r20k": 65.3, "r50k": 163.3},
  {"temp": 5, "r2k": 5.1, "r5k": 12.7, "r10k": 25.4, "r15k": 38.1, "r20k": 50.8, "r50k": 127},
  {"temp": 10, "r2k": 4, "r5k": 10, "r10k": 19.9, "r15k": 29.9, "r20k": 39.8, "r50k": 99.5},
  {"temp": 15, "r2k": 3.1, "r5k": 7.9, "r10k": 15.7, "r15k": 23.6, "r20k": 31.4, "r50k": 78.6},
  {"temp": 20, "r2k": 2.5, "r5k": 6.2, "r10k": 12.5, "r15k": 18.7, "r20k": 25, "r50k": 62.5},
  {"temp": 25, "r2k": 2, "r5k": 5, "r10k": 10, "r15k": 15, "r20k": 20, "r50k": 50},
  {"temp": 30, "r2k": 1.6, "r5k": 4, "r10k": 8.1, "r15k": 12.1, "r20k": 16.1, "r50k": 40.3},
  {"temp": 35, "r2k": 1.3, "r5k": 3.3, "r10k": 6.5, "r15k": 9.8, "r20k": 13.1, "r50k": 32.7},
  {"temp": 40, "r2k": 1.1, "r5k": 2.7, "r10k": 5.3, "r15k": 8, "r20k": 10.7, "r50k": 26.6},
  {"temp": 45, "r2k": 0.9, "r5k": 2.2, "r10k": 4.4, "r15k": 6.6, "r20k": 8.7, "r50k": 21.8},
  {"temp": 50, "r2k": 0.7, "r5k": 1.8, "r10k": 3.6, "r15k": 5.4, "r20k": 7.2, "r50k": 18}
];

// Bảng trị số đầu dò (cảm biến NTC @ 25°C) của ĐIỀU HÒA theo từng hãng
window.AC_SENSOR_SPECS = [
  {"brand": "Daikin", "room": "20 kΩ", "indoorCoil": "20 kΩ", "outdoor": "20 kΩ", "discharge": "200 kΩ", "note": "Inverter ống đẩy 200kΩ; dân dụng/VRV dàn 20kΩ"},
  {"brand": "Panasonic", "room": "15 kΩ", "indoorCoil": "20 kΩ", "outdoor": "15–20 kΩ", "discharge": "50 kΩ", "note": "Đời Mono cũ có thể 15kΩ/20kΩ; ống đẩy 50kΩ"},
  {"brand": "LG", "room": "10 kΩ", "indoorCoil": "5 kΩ", "outdoor": "10 kΩ", "discharge": "200 kΩ (hoặc 50k)", "note": "Phòng 10kΩ, ống đồng 5kΩ, ống đẩy Inverter thường 200kΩ"},
  {"brand": "Samsung", "room": "10 kΩ", "indoorCoil": "10 kΩ", "outdoor": "10 kΩ", "discharge": "200 kΩ (hoặc 100k)", "note": "Đa phần dàn lạnh & ngoài trời 10kΩ; ống đẩy 200kΩ"},
  {"brand": "Mitsubishi Heavy", "room": "5–10 kΩ", "indoorCoil": "5–10 kΩ", "outdoor": "5–10 kΩ", "discharge": "50 kΩ", "note": "Dòng Heavy dân dụng hay dùng 5kΩ hoặc 10kΩ tùy đời"},
  {"brand": "Mitsubishi Electric", "room": "10 kΩ", "indoorCoil": "10 kΩ", "outdoor": "10 kΩ", "discharge": "100–200 kΩ", "note": "Mr.Slim / Dân dụng TH1/TH2 10kΩ @ 25°C"},
  {"brand": "Toshiba", "room": "10 kΩ", "indoorCoil": "10 kΩ", "outdoor": "10 kΩ", "discharge": "50 kΩ", "note": "TA / TC / TCJ chuẩn 10kΩ @ 25°C; TD ống đẩy 50kΩ"},
  {"brand": "Gree", "room": "15 kΩ", "indoorCoil": "20 kΩ", "outdoor": "15 kΩ", "discharge": "50 kΩ", "note": "Gree dân dụng rất hay dùng 15kΩ (phòng) & 20kΩ (đầu đồng)"},
  {"brand": "Midea", "room": "10 kΩ", "indoorCoil": "10 kΩ", "outdoor": "10 kΩ", "discharge": "50 kΩ", "note": "T1/T2/T3/T4 chuẩn 10kΩ @ 25°C; T5 ống đẩy 50kΩ"},
  {"brand": "Casper", "room": "5 / 10 kΩ", "indoorCoil": "5 / 10 kΩ", "outdoor": "10 kΩ", "discharge": "50 kΩ", "note": "Đời Mono hay dùng 5kΩ; Inverter/bo Midea dùng 10kΩ"},
  {"brand": "Aqua / Sanyo", "room": "10 kΩ (hoặc 5k)", "indoorCoil": "10 kΩ (hoặc 5k)", "outdoor": "10 kΩ", "discharge": "50 kΩ", "note": "Đo đối chiếu trực tiếp hoặc tra theo điện áp phân áp 2.5V"},
  {"brand": "Reetech / Nagakawa", "room": "5 / 10 kΩ", "indoorCoil": "5 / 10 kΩ", "outdoor": "10 kΩ", "discharge": "50 kΩ", "note": "Dòng OEM Midea/Gree phổ biến 10kΩ hoặc 15–20kΩ"},
  {"brand": "Sharp / AUX / Hisense", "room": "5 / 10 kΩ", "indoorCoil": "5 / 10 kΩ", "outdoor": "10 kΩ", "discharge": "50 kΩ", "note": "Sharp/AUX/Hisense phổ biến 5kΩ hoặc 10kΩ @ 25°C"}
];

// Bảng trị số đầu dò (cảm biến NTC @ 25°C và @ 0°C) của TỦ LẠNH theo từng hãng
window.FRIDGE_SENSOR_SPECS = [
  {"brand": "Hitachi Inverter", "freezer": "2 – 2.5 kΩ (@25°C)", "fridge": "2 – 2.5 kΩ (@25°C)", "defrost": "2 – 2.5 kΩ (@25°C)", "atZero": "~6.5 – 8 kΩ (@0°C)", "note": "Hitachi rất đặc trưng dùng NTC ~2kΩ–2.5kΩ @ 25°C (ở -10°C lên ~11–13kΩ)"},
  {"brand": "Panasonic Inverter", "freezer": "2 – 2.7 kΩ (hoặc 5k)", "fridge": "2 – 2.7 kΩ (hoặc 5k)", "defrost": "2 – 2.7 kΩ", "atZero": "~6.5 – 9 kΩ (@0°C)", "note": "Đời Thái/Nhật phổ biến ~2kΩ–2.7kΩ @ 25°C; một số đời mới dùng 5kΩ/10kΩ"},
  {"brand": "LG Inverter", "freezer": "10 kΩ (@25°C)", "fridge": "2 – 2.5 kΩ (hoặc 10k)", "defrost": "10 kΩ (@25°C)", "atZero": "~30–33 kΩ (loại 10k)", "note": "Cảm biến ngăn đá/xả đá LG hay dùng 10kΩ (ngăn mát nhiều đời dùng 2.2kΩ–2.5kΩ)"},
  {"brand": "Samsung Inverter", "freezer": "5 kΩ (@25°C)", "fridge": "5 kΩ (@25°C)", "defrost": "5 kΩ (@25°C)", "atZero": "~13 – 16 kΩ (@0°C)", "note": "Chuẩn Samsung gần như đồng bộ 5kΩ @ 25°C (ở -10°C đạt ~25–28kΩ)"},
  {"brand": "Toshiba Inverter", "freezer": "2 – 2.5 kΩ (hoặc 5k)", "fridge": "2 – 2.5 kΩ (hoặc 5k)", "defrost": "2 – 2.5 kΩ", "atZero": "~6.5 – 8 kΩ (@0°C)", "note": "Đời tủ Nhật/Thái hay dùng 2kΩ @ 25°C; đời liên doanh dùng 5kΩ"},
  {"brand": "Sharp Inverter", "freezer": "2 – 2.5 kΩ (hoặc 5k)", "fridge": "2 – 2.5 kΩ (hoặc 5k)", "defrost": "2 – 2.5 kΩ", "atZero": "~6.5 – 8 kΩ (@0°C)", "note": "Tủ lạnh Sharp phổ biến 2kΩ hoặc 5kΩ @ 25°C"},
  {"brand": "Aqua / Sanyo", "freezer": "2 – 5 kΩ (@25°C)", "fridge": "2 – 5 kΩ (@25°C)", "defrost": "2 – 5 kΩ", "atZero": "~6.5 – 16 kΩ (@0°C)", "note": "Đời Sanyo cũ 2kΩ; Aqua Inverter đời mới hay dùng 2kΩ hoặc 5kΩ"},
  {"brand": "Electrolux", "freezer": "5 – 10 kΩ (@25°C)", "fridge": "5 – 10 kΩ (@25°C)", "defrost": "5 – 10 kΩ", "atZero": "~16 – 32 kΩ (@0°C)", "note": "Tủ lạnh Electrolux phổ biến 5kΩ hoặc 10kΩ @ 25°C"},
  {"brand": "Mitsubishi", "freezer": "5 – 10 kΩ (@25°C)", "fridge": "5 – 10 kΩ (@25°C)", "defrost": "5 – 10 kΩ", "atZero": "~16 – 32 kΩ (@0°C)", "note": "Nhiều đời nội địa dùng 5kΩ hoặc 10kΩ @ 25°C"}
];

// Hệ số tính công suất làm lạnh theo loại phòng (BTU/m³)
window.HVAC_ROOM_FACTORS = [
  { id: 'bedroom', label: 'Phòng ngủ gia đình (kín, ít nắng)', btuPerM3: 200 },
  { id: 'living',  label: 'Phòng khách / Nhà phố (có kính/cửa)', btuPerM3: 230 },
  { id: 'office',  label: 'Văn phòng làm việc (nhiều máy tính)', btuPerM3: 250 },
  { id: 'cafe',    label: 'Quán cafe / Nhà hàng (đông người, mở cửa)', btuPerM3: 320 },
  { id: 'factory', label: 'Nhà xưởng / Phòng nắng hướng Tây', btuPerM3: 380 }
];
