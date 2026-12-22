/**
 * Dữ liệu kỹ thuật cho công cụ phụ trợ thợ Điện lạnh:
 * 1. Bảng áp suất - nhiệt độ bão hòa (PT Chart) cho 24 môi chất lạnh chuẩn CoolProp 7.2.0 / NIST (PSIG, CC BY 4.0 hvacptcharts.com)
 *    - Điều hoà / Chiller: R32, R410A, R22, R454B, R407C, R513A, R1234ze, R123
 *    - Tủ lạnh / Ô tô: R600a, R134a, R290, R1234yf, R12
 *    - Kho lạnh / CN / Retrofit: R404A, R507A, R448A, R449A, R407F, R452A, R417A, R422D, R438A, R502, R717
 *    - Lưu ý: Với gas hỗn hợp (zeotropic), `pt` là áp bão hòa sương (Dew - tính Superheat), `ptBubble` là áp sôi (Bubble - tính Subcooling).
 * 2. Bảng điện trở cảm biến nhiệt độ NTC (-15°C đến 50°C, 2kΩ → 50kΩ)
 * 3. Bảng trị số đầu dò Điều hòa theo từng hãng (kΩ @ 25°C)
 * 4. Bảng trị số đầu dò Tủ lạnh theo từng hãng (kΩ @ 25°C & 0°C / -10°C)
 * 5. Hệ số tính chọn công suất lạnh theo loại không gian
 */
window.HVAC_REFRIGERANTS = {
  R32: {
    name: "R32 (HFC)",
    category: "ac",
    color: "#38BDF8",
    safety: "A2L (Cháy nhẹ - hút chân không kỹ)",
    gwp: "675",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng hoặc hơi (đơn chất)",
    suctionNormal: "115 – 145 PSI (0.8 – 1.0 MPa)",
    dischargeNormal: "380 – 480 PSI (2.6 – 3.3 MPa)",
    staticNormal: "250 – 275 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE / PVE (FW68S)",
    pt: {
      "-20": 44.2, "-15": 56.1, "-10": 69.8, "-5": 85.5,
      "0": 103.2, "2": 111, "4": 119.1, "5": 123.3,
      "6": 127.6, "7": 132, "8": 136.5, "10": 145.8,
      "12": 155.6, "15": 171.1, "20": 199.2, "25": 230.4,
      "30": 264.9, "35": 302.9, "40": 344.8, "45": 390.7,
      "50": 440.9, "55": 495.8
    }
  },
  R410A: {
    name: "R410A (HFC)",
    category: "ac",
    color: "#F472B6",
    safety: "A1 (Không cháy, áp suất cao)",
    gwp: "2088",
    glide: "~0.1 °C",
    isBlend: false,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "110 – 140 PSI (0.75 – 0.96 MPa)",
    dischargeNormal: "360 – 460 PSI (2.5 – 3.2 MPa)",
    staticNormal: "245 – 265 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "5 – 8 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 43.4, "-15": 55.2, "-10": 68.6, "-5": 84,
      "0": 101.4, "2": 109, "4": 117, "5": 121.1,
      "6": 125.3, "7": 129.6, "8": 134, "10": 143.2,
      "12": 152.7, "15": 167.8, "20": 195.3, "25": 225.7,
      "30": 259.3, "35": 296.4, "40": 337.1, "45": 381.8,
      "50": 430.7, "55": 484.1
    }
  },
  R22: {
    name: "R22 (HCFC)",
    category: "ac",
    color: "#22C55E",
    safety: "A1 (Không cháy - đang lộ trình thay thế)",
    gwp: "1810",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp hơi hoặc lỏng (đơn chất)",
    suctionNormal: "65 – 80 PSI (0.45 – 0.55 MPa)",
    dischargeNormal: "220 – 280 PSI (1.5 – 1.9 MPa)",
    staticNormal: "145 – 165 PSI (@30°C)",
    superheat: "6 – 10 °C",
    subcooling: "5 – 8 °C",
    oil: "Mineral Oil (Dầu khoáng MO)",
    pt: {
      "-20": 20.9, "-15": 28.3, "-10": 36.8, "-5": 46.5,
      "0": 57.5, "2": 62.3, "4": 67.4, "5": 70,
      "6": 72.7, "7": 75.5, "8": 78.2, "10": 84.1,
      "12": 90.1, "15": 99.8, "20": 117.3, "25": 136.7,
      "30": 158.2, "35": 181.8, "40": 207.7, "45": 236.1,
      "50": 267.1, "55": 300.8
    }
  },
  R454B: {
    name: "R454B (HFC/HFO - thay R410A)",
    category: "ac",
    color: "#0EA5E9",
    safety: "A2L (Cháy nhẹ - GWP thấp)",
    gwp: "466",
    glide: "~1.5 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "102 – 130 PSI (0.70 – 0.90 MPa)",
    dischargeNormal: "335 – 425 PSI (2.3 – 2.9 MPa)",
    staticNormal: "225 – 245 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 38.1, "-15": 48.8, "-10": 61.1, "-5": 75.2,
      "0": 91.1, "2": 98, "4": 105.3, "5": 109.1,
      "6": 113, "7": 116.9, "8": 120.9, "10": 129.3,
      "12": 138.1, "15": 151.9, "20": 177.2, "25": 205.2,
      "30": 236.2, "35": 270.4, "40": 308, "45": 349.4,
      "50": 394.8, "55": 444.5
    },
    ptBubble: {
      "-20": 40.5, "-15": 51.7, "-10": 64.4, "-5": 79,
      "0": 95.5, "2": 102.7, "4": 110.2, "5": 114.1,
      "6": 118.2, "7": 122.2, "8": 126.4, "10": 135,
      "12": 144.1, "15": 158.4, "20": 184.4, "25": 213.1,
      "30": 244.9, "35": 279.9, "40": 318.3, "45": 360.3,
      "50": 406.2, "55": 456.3
    }
  },
  R407C: {
    name: "R407C (Thay thế R22)",
    category: "ac",
    color: "#C084FC",
    safety: "A1 (Hỗn hợp Zeotropic trượt nhiệt ~5°C)",
    gwp: "1774",
    glide: "~5–7 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "60 – 78 PSI (áp bão hòa sương)",
    dischargeNormal: "225 – 290 PSI (1.55 – 2.0 MPa)",
    staticNormal: "150 – 180 PSI (@30°C)",
    superheat: "6 – 9 °C",
    subcooling: "5 – 8 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 16.4, "-15": 23.5, "-10": 31.7, "-5": 41.2,
      "0": 52.1, "2": 56.9, "4": 62, "5": 64.6,
      "6": 67.3, "7": 70.1, "8": 72.9, "10": 78.8,
      "12": 85, "15": 94.9, "20": 113, "25": 133.2,
      "30": 155.9, "35": 181, "40": 208.9, "45": 239.6,
      "50": 273.6, "55": 311
    },
    ptBubble: {
      "-20": 25.9, "-15": 34.3, "-10": 44, "-5": 55.1,
      "0": 67.7, "2": 73.2, "4": 78.9, "5": 81.9,
      "6": 85, "7": 88.1, "8": 91.3, "10": 97.9,
      "12": 104.8, "15": 115.8, "20": 135.8, "25": 157.9,
      "30": 182.4, "35": 209.4, "40": 239, "45": 271.4,
      "50": 306.7, "55": 345.2
    }
  },
  R513A: {
    name: "R513A (Thay thế R134a)",
    category: "ac",
    color: "#06B6D4",
    safety: "A1 (Không cháy - Chiller/Tủ mát)",
    gwp: "631",
    glide: "~0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng (hỗn hợp cận đẳng phí)",
    suctionNormal: "36 – 48 PSI (Chiller: 38–46 PSI)",
    dischargeNormal: "145 – 195 PSI (1.0 – 1.35 MPa)",
    staticNormal: "98 – 108 PSI (@30°C)",
    superheat: "4 – 7 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 7.3, "-15": 12.2, "-10": 18, "-5": 24.6,
      "0": 32.2, "2": 35.5, "4": 39, "5": 40.8,
      "6": 42.7, "7": 44.7, "8": 46.6, "10": 50.7,
      "12": 54.9, "15": 61.8, "20": 74.3, "25": 88.2,
      "30": 103.8, "35": 121, "40": 140.1, "45": 161,
      "50": 184.1, "55": 209.4
    }
  },
  R1234ze: {
    name: "R1234ze(E) (HFO - Chiller)",
    category: "ac",
    color: "#2DD4BF",
    safety: "A2L (Cháy nhẹ - GWP cực thấp)",
    gwp: "7",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng hoặc hơi (đơn chất)",
    suctionNormal: "20 – 30 PSI (Chiller: 22–28 PSI)",
    dischargeNormal: "95 – 135 PSI (0.65 – 0.93 MPa)",
    staticNormal: "65 – 73 PSI (@30°C)",
    superheat: "4 – 7 °C",
    subcooling: "4 – 6 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": -0.6, "-15": 2.7, "-10": 6.7, "-5": 11.3,
      "0": 16.7, "2": 19.1, "4": 21.6, "5": 22.9,
      "6": 24.3, "7": 25.7, "8": 27.1, "10": 30,
      "12": 33.1, "15": 38.1, "20": 47.3, "25": 57.6,
      "30": 69.2, "35": 82.1, "40": 96.5, "45": 112.4,
      "50": 129.9, "55": 149.3
    }
  },
  R123: {
    name: "R123 (Chiller ly tâm áp thấp)",
    category: "ac",
    color: "#94A3B8",
    safety: "B1 (Không cháy, độc tính cao hơn - thông gió kỹ)",
    gwp: "77",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng (chỉ dùng Chiller ly tâm)",
    suctionNormal: "17 – 12 inHg chân không (-8.5 đến -6 PSI)",
    dischargeNormal: "8 – 16 PSI (0.05 – 0.11 MPa)",
    staticNormal: "0.5 – 2.0 PSI (@30°C)",
    superheat: "1 – 3 °C",
    subcooling: "2 – 5 °C",
    oil: "Mineral Oil (MO) / AB",
    pt: {
      "-20": -13, "-15": -12.4, "-10": -11.7, "-5": -11,
      "0": -10, "2": -9.5, "4": -9, "5": -8.8,
      "6": -8.5, "7": -8.2, "8": -7.9, "10": -7.4,
      "12": -6.7, "15": -5.7, "20": -3.7, "25": -1.4,
      "30": 1.2, "35": 4.2, "40": 7.7, "45": 11.7,
      "50": 16.1, "55": 21.1
    }
  },
  R600a: {
    name: "R600a (Isobutane - Tủ lạnh)",
    category: "fridge",
    color: "#10B981",
    safety: "A3 (RẤT DỄ CHÁY - cấm hàn khi còn gas)",
    gwp: "3",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng/hơi đúng định lượng (cân điện tử)",
    suctionNormal: "0.5 – 3 PSI (hoặc -5 đến -1 inHg chân không)",
    dischargeNormal: "60 – 95 PSI (0.41 – 0.65 MPa)",
    staticNormal: "40 – 48 PSI (@30°C)",
    superheat: "5 – 10 °C",
    subcooling: "3 – 6 °C",
    oil: "MO / AB / POE chuyên dụng",
    pt: {
      "-20": -4.2, "-15": -1.8, "-10": 1, "-5": 4.3,
      "0": 8.1, "2": 9.7, "4": 11.5, "5": 12.4,
      "6": 13.3, "7": 14.3, "8": 15.2, "10": 17.3,
      "12": 19.5, "15": 22.9, "20": 29.1, "25": 36.2,
      "30": 44, "35": 52.7, "40": 62.3, "45": 73,
      "50": 84.6, "55": 97.4
    }
  },
  R134a: {
    name: "R134a (Tủ lạnh / Ô tô / Chiller)",
    category: "fridge",
    color: "#60A5FA",
    safety: "A1 (Không cháy - phổ biến tủ lạnh/ô tô)",
    gwp: "1430",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng hoặc hơi (đơn chất)",
    suctionNormal: "2 – 10 PSI (tủ lạnh) / 30 – 42 PSI (ô tô)",
    dischargeNormal: "130 – 195 PSI (0.9 – 1.35 MPa)",
    staticNormal: "90 – 105 PSI (@30°C)",
    superheat: "4 – 7 °C",
    subcooling: "4 – 7 °C",
    oil: "POE / PAG (ô tô)",
    pt: {
      "-20": 4.6, "-15": 9.1, "-10": 14.4, "-5": 20.6,
      "0": 27.8, "2": 30.9, "4": 34.3, "5": 36,
      "6": 37.8, "7": 39.7, "8": 41.5, "10": 45.4,
      "12": 49.6, "15": 56.1, "20": 68.2, "25": 81.8,
      "30": 97, "35": 113.9, "40": 132.7, "45": 153.5,
      "50": 176.5, "55": 201.6
    }
  },
  R290: {
    name: "R290 (Propane - Tủ mát/ĐH/Heat Pump)",
    category: "fridge",
    color: "#F59E0B",
    safety: "A3 (RẤT DỄ CHÁY - tuân thủ an toàn PCCC)",
    gwp: "3",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng/hơi (đơn chất, đúng gram)",
    suctionNormal: "58 – 74 PSI (ĐH) / 25 – 38 PSI (tủ đông)",
    dischargeNormal: "195 – 255 PSI (1.35 – 1.76 MPa)",
    staticNormal: "135 – 148 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE / MO / PAG",
    pt: {
      "-20": 20.8, "-15": 27.6, "-10": 35.4, "-5": 44.2,
      "0": 54.1, "2": 58.4, "4": 62.9, "5": 65.2,
      "6": 67.6, "7": 70, "8": 72.6, "10": 77.6,
      "12": 83, "15": 91.4, "20": 106.6, "25": 123.4,
      "30": 141.8, "35": 161.9, "40": 183.9, "45": 207.8,
      "50": 233.8, "55": 261.9
    }
  },
  R1234yf: {
    name: "R1234yf (HFO - Điều hòa ô tô mới)",
    category: "fridge",
    color: "#34D399",
    safety: "A2L (Cháy nhẹ - thay R134a trên ô tô)",
    gwp: "4",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng hoặc hơi (đơn chất)",
    suctionNormal: "32 – 46 PSI (ô tô: 34–44 PSI)",
    dischargeNormal: "140 – 205 PSI (0.96 – 1.4 MPa)",
    staticNormal: "94 – 104 PSI (@30°C)",
    superheat: "4 – 7 °C",
    subcooling: "4 – 6 °C",
    oil: "PAG chuyên dụng / POE",
    pt: {
      "-20": 7.2, "-15": 12, "-10": 17.5, "-5": 23.8,
      "0": 31.1, "2": 34.3, "4": 37.7, "5": 39.4,
      "6": 41.2, "7": 43, "8": 44.9, "10": 48.8,
      "12": 52.8, "15": 59.3, "20": 71.1, "25": 84.3,
      "30": 98.9, "35": 115.1, "40": 133, "45": 152.7,
      "50": 174.2, "55": 197.7
    }
  },
  R12: {
    name: "R12 (CFC - Tủ lạnh/Ô tô đời cũ)",
    category: "fridge",
    color: "#A1A1AA",
    safety: "A1 (Không cháy - đã cấm sản xuất)",
    gwp: "10900",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Tham chiếu / Retrofit sang R134a hoặc R437A",
    suctionNormal: "2 – 8 PSI (tủ lạnh) / 28 – 38 PSI (ô tô)",
    dischargeNormal: "120 – 175 PSI (0.83 – 1.2 MPa)",
    staticNormal: "88 – 98 PSI (@30°C)",
    superheat: "5 – 9 °C",
    subcooling: "4 – 7 °C",
    oil: "Mineral Oil (Dầu khoáng MO)",
    pt: {
      "-20": 7.2, "-15": 11.7, "-10": 17, "-5": 23.1,
      "0": 30, "2": 33, "4": 36.2, "5": 37.8,
      "6": 39.5, "7": 41.2, "8": 43, "10": 46.6,
      "12": 50.5, "15": 56.5, "20": 67.5, "25": 79.7,
      "30": 93.2, "35": 108, "40": 124.4, "45": 142.2,
      "50": 161.8, "55": 183
    }
  },
  R404A: {
    name: "R404A (Kho lạnh / Tủ đông)",
    category: "cold",
    color: "#FB923C",
    safety: "A1 (Không cháy - GWP cao)",
    gwp: "3922",
    glide: "~0.7 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "25 – 42 PSI (đông) / 70 – 90 PSI (mát)",
    dischargeNormal: "245 – 325 PSI (1.7 – 2.25 MPa)",
    staticNormal: "185 – 200 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 28.8, "-15": 37.7, "-10": 47.8, "-5": 59.3,
      "0": 72.4, "2": 78.1, "4": 84, "5": 87.1,
      "6": 90.2, "7": 93.5, "8": 96.8, "10": 103.6,
      "12": 110.8, "15": 122.1, "20": 142.6, "25": 165.3,
      "30": 190.4, "35": 218.1, "40": 248.5, "45": 281.8,
      "50": 318.3, "55": 358.1
    },
    ptBubble: {
      "-20": 29.8, "-15": 38.8, "-10": 49, "-5": 60.6,
      "0": 73.8, "2": 79.6, "4": 85.5, "5": 88.6,
      "6": 91.8, "7": 95.1, "8": 98.4, "10": 105.3,
      "12": 112.5, "15": 123.8, "20": 144.4, "25": 167.3,
      "30": 192.5, "35": 220.2, "40": 250.6, "45": 284,
      "50": 320.4, "55": 360.2
    }
  },
  R507A: {
    name: "R507A (Kho lạnh / Cấp đông)",
    category: "cold",
    color: "#F97316",
    safety: "A1 (Không cháy - thay thế R404A)",
    gwp: "3985",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp thể lỏng (đẳng phí, trượt nhiệt 0°C)",
    suctionNormal: "28 – 45 PSI (đông) / 75 – 95 PSI (mát)",
    dischargeNormal: "255 – 335 PSI (1.75 – 2.3 MPa)",
    staticNormal: "192 – 205 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 30.9, "-15": 40.1, "-10": 50.5, "-5": 62.4,
      "0": 75.9, "2": 81.7, "4": 87.8, "5": 91,
      "6": 94.2, "7": 97.6, "8": 101, "10": 108,
      "12": 115.4, "15": 127, "20": 148, "25": 171.3,
      "30": 197.1, "35": 225.4, "40": 256.5, "45": 290.5,
      "50": 327.8, "55": 368.5
    }
  },
  R448A: {
    name: "R448A (Solstice N40 - thay R404A)",
    category: "cold",
    color: "#818CF8",
    safety: "A1 (Không cháy - GWP thấp hơn R404A)",
    gwp: "1387",
    glide: "~6 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "20 – 38 PSI (đông) / 58 – 78 PSI (mát)",
    dischargeNormal: "220 – 295 PSI (1.5 – 2.0 MPa)",
    staticNormal: "165 – 200 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 20.9, "-15": 28.7, "-10": 37.8, "-5": 48.1,
      "0": 60.1, "2": 65.4, "4": 70.8, "5": 73.7,
      "6": 76.6, "7": 79.6, "8": 82.7, "10": 89,
      "12": 95.8, "15": 106.4, "20": 125.7, "25": 147.3,
      "30": 171.5, "35": 198.2, "40": 228, "45": 260.6,
      "50": 296.4, "55": 335.9
    },
    ptBubble: {
      "-20": 30.3, "-15": 39.5, "-10": 50, "-5": 61.9,
      "0": 75.5, "2": 81.5, "4": 87.6, "5": 90.8,
      "6": 94.1, "7": 97.4, "8": 100.8, "10": 107.9,
      "12": 115.4, "15": 127.2, "20": 148.4, "25": 172.1,
      "30": 198.1, "35": 226.7, "40": 258, "45": 292.3,
      "50": 329.3, "55": 370.1
    }
  },
  R449A: {
    name: "R449A (Opteon XP40 - thay R404A)",
    category: "cold",
    color: "#A78BFA",
    safety: "A1 (Không cháy - thay R404A/R507A)",
    gwp: "1397",
    glide: "~6 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "20 – 38 PSI (đông) / 58 – 78 PSI (mát)",
    dischargeNormal: "220 – 295 PSI (1.5 – 2.0 MPa)",
    staticNormal: "165 – 198 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 20.9, "-15": 28.6, "-10": 37.6, "-5": 47.9,
      "0": 59.8, "2": 64.9, "4": 70.4, "5": 73.2,
      "6": 76.2, "7": 79.1, "8": 82.2, "10": 88.5,
      "12": 95.1, "15": 105.6, "20": 124.9, "25": 146.4,
      "30": 170.3, "35": 196.8, "40": 226.1, "45": 258.5,
      "50": 294.1, "55": 333.2
    },
    ptBubble: {
      "-20": 29.5, "-15": 38.5, "-10": 48.9, "-5": 60.7,
      "0": 74, "2": 79.9, "4": 86, "5": 89.1,
      "6": 92.3, "7": 95.7, "8": 99.1, "10": 106.1,
      "12": 113.4, "15": 125, "20": 146, "25": 169.3,
      "30": 194.9, "35": 223.2, "40": 254.1, "45": 287.9,
      "50": 324.7, "55": 364.7
    }
  },
  R407F: {
    name: "R407F (Kho lạnh / Siêu thị)",
    category: "cold",
    color: "#E879F9",
    safety: "A1 (Không cháy - hiệu suất cao)",
    gwp: "1825",
    glide: "~6 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "20 – 38 PSI (đông) / 60 – 80 PSI (mát)",
    dischargeNormal: "235 – 315 PSI (1.6 – 2.2 MPa)",
    staticNormal: "170 – 205 PSI (@30°C)",
    superheat: "6 – 9 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 21, "-15": 28.9, "-10": 38.2, "-5": 48.8,
      "0": 61, "2": 66.4, "4": 72, "5": 75,
      "6": 78, "7": 81.1, "8": 84.2, "10": 90.8,
      "12": 97.7, "15": 108.7, "20": 128.7, "25": 151.2,
      "30": 176.2, "35": 203.9, "40": 234.7, "45": 268.6,
      "50": 306, "55": 347.2
    },
    ptBubble: {
      "-20": 30.6, "-15": 39.8, "-10": 50.5, "-5": 62.7,
      "0": 76.5, "2": 82.6, "4": 88.9, "5": 92.2,
      "6": 95.5, "7": 98.9, "8": 102.5, "10": 109.7,
      "12": 117.3, "15": 129.4, "20": 151.2, "25": 175.5,
      "30": 202.2, "35": 231.7, "40": 264, "45": 299.3,
      "50": 337.9, "55": 379.9
    }
  },
  R452A: {
    name: "R452A (Xe lạnh / Kho lạnh)",
    category: "cold",
    color: "#FB7185",
    safety: "A1 (Không cháy - nhiệt đẩy thấp)",
    gwp: "2140",
    glide: "~4 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "24 – 40 PSI (đông) / 65 – 85 PSI (mát)",
    dischargeNormal: "235 – 310 PSI (1.6 – 2.15 MPa)",
    staticNormal: "178 – 200 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "POE (Polyol Ester)",
    pt: {
      "-20": 25.3, "-15": 33.7, "-10": 43.3, "-5": 54.4,
      "0": 66.9, "2": 72.5, "4": 78.2, "5": 81.2,
      "6": 84.3, "7": 87.4, "8": 90.6, "10": 97.2,
      "12": 104.2, "15": 115.2, "20": 135.4, "25": 157.7,
      "30": 182.6, "35": 210.1, "40": 240.4, "45": 273.8,
      "50": 310.5, "55": 350.9
    },
    ptBubble: {
      "-20": 31.8, "-15": 41.2, "-10": 51.9, "-5": 64.1,
      "0": 77.9, "2": 83.9, "4": 90.3, "5": 93.5,
      "6": 96.8, "7": 100.2, "8": 103.7, "10": 110.9,
      "12": 118.4, "15": 130.3, "20": 151.8, "25": 175.6,
      "30": 201.9, "35": 230.7, "40": 262.2, "45": 296.5,
      "50": 333.9, "55": 374.6
    }
  },
  R417A: {
    name: "R417A (Drop-in thay R22 giữ MO)",
    category: "cold",
    color: "#4ADE80",
    safety: "A1 (Không cháy - không cần thay dầu MO)",
    gwp: "2346",
    glide: "~4 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "50 – 66 PSI (ĐH) / 14 – 28 PSI (kho mát)",
    dischargeNormal: "195 – 250 PSI (1.35 – 1.72 MPa)",
    staticNormal: "130 – 155 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "MO / AB / POE",
    pt: {
      "-20": 12.8, "-15": 19.1, "-10": 26.3, "-5": 34.7,
      "0": 44.3, "2": 48.5, "4": 53, "5": 55.3,
      "6": 57.6, "7": 60.1, "8": 62.6, "10": 67.8,
      "12": 73.2, "15": 81.8, "20": 97.7, "25": 115.4,
      "30": 135.1, "35": 156.9, "40": 181.1, "45": 207.8,
      "50": 237.1, "55": 269.3
    },
    ptBubble: {
      "-20": 18.4, "-15": 25.3, "-10": 33.3, "-5": 42.5,
      "0": 52.9, "2": 57.5, "4": 62.3, "5": 64.7,
      "6": 67.3, "7": 69.9, "8": 72.5, "10": 78,
      "12": 83.8, "15": 93, "20": 109.6, "25": 128.1,
      "30": 148.5, "35": 171.1, "40": 196, "45": 223.2,
      "50": 253, "55": 285.5
    }
  },
  R422D: {
    name: "R422D (Drop-in thay R22)",
    category: "cold",
    color: "#2DD4BF",
    safety: "A1 (Không cháy - Chiller DX / Kho lạnh)",
    gwp: "2729",
    glide: "~4.5 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "60 – 76 PSI (ĐH) / 18 – 34 PSI (kho mát)",
    dischargeNormal: "215 – 280 PSI (1.48 – 1.93 MPa)",
    staticNormal: "155 – 175 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "MO / AB / POE",
    pt: {
      "-20": 18.6, "-15": 25.9, "-10": 34.4, "-5": 44.1,
      "0": 55.3, "2": 60.2, "4": 65.3, "5": 68,
      "6": 70.7, "7": 73.6, "8": 76.4, "10": 82.4,
      "12": 88.6, "15": 98.5, "20": 116.6, "25": 136.8,
      "30": 159.2, "35": 183.9, "40": 211.3, "45": 241.4,
      "50": 274.5, "55": 310.7
    },
    ptBubble: {
      "-20": 24.8, "-15": 32.8, "-10": 42.1, "-5": 52.6,
      "0": 64.6, "2": 69.7, "4": 75.2, "5": 78,
      "6": 80.9, "7": 83.9, "8": 86.9, "10": 93.2,
      "12": 99.7, "15": 110.1, "20": 128.9, "25": 149.7,
      "30": 172.7, "35": 198, "40": 225.8, "45": 256.3,
      "50": 289.5, "55": 325.7
    }
  },
  R438A: {
    name: "R438A (MO99 - Drop-in thay R22)",
    category: "cold",
    color: "#38BDF8",
    safety: "A1 (Không cháy - đa dụng thay R22)",
    gwp: "2265",
    glide: "~5 °C",
    isBlend: true,
    chargeMode: "BẮT BUỘC nạp thể lỏng (úp bình)",
    suctionNormal: "56 – 72 PSI (ĐH) / 16 – 30 PSI (kho mát)",
    dischargeNormal: "205 – 270 PSI (1.4 – 1.86 MPa)",
    staticNormal: "145 – 172 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "MO / AB / POE",
    pt: {
      "-20": 15.6, "-15": 22.3, "-10": 30.3, "-5": 39.4,
      "0": 49.9, "2": 54.5, "4": 59.4, "5": 61.9,
      "6": 64.5, "7": 67.1, "8": 69.8, "10": 75.5,
      "12": 81.5, "15": 90.9, "20": 108.2, "25": 127.5,
      "30": 149, "35": 172.8, "40": 199.4, "45": 228.6,
      "50": 260.8, "55": 296.2
    },
    ptBubble: {
      "-20": 23.5, "-15": 31.4, "-10": 40.4, "-5": 50.9,
      "0": 62.7, "2": 67.9, "4": 73.3, "5": 76.1,
      "6": 78.9, "7": 81.8, "8": 84.8, "10": 91.1,
      "12": 97.6, "15": 107.9, "20": 126.5, "25": 147.4,
      "30": 170.3, "35": 195.6, "40": 223.1, "45": 253.6,
      "50": 286.5, "55": 322.6
    }
  },
  R502: {
    name: "R502 (CFC - Cấp đông sâu đời cũ)",
    category: "cold",
    color: "#9CA3AF",
    safety: "A1 (Không cháy - đã cấm sản xuất)",
    gwp: "4657",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Tham chiếu / Retrofit sang R404A hoặc R449A",
    suctionNormal: "22 – 38 PSI (đông)",
    dischargeNormal: "225 – 295 PSI (1.55 – 2.0 MPa)",
    staticNormal: "165 – 180 PSI (@30°C)",
    superheat: "5 – 8 °C",
    subcooling: "4 – 7 °C",
    oil: "MO / AB (dầu khoáng)",
    pt: {
      "-20": 26.3, "-15": 34.4, "-10": 43.7, "-5": 54.2,
      "0": 66.1, "2": 71.3, "4": 76.7, "5": 79.5,
      "6": 82.4, "7": 85.3, "8": 88.3, "10": 94.4,
      "12": 100.9, "15": 111.1, "20": 129.6, "25": 150,
      "30": 172.4, "35": 197.1, "40": 224.1, "45": 253.6,
      "50": 285.7, "55": 320.6
    }
  },
  R717: {
    name: "R717 (NH₃ Amoniac - Công nghiệp)",
    category: "cold",
    color: "#FACC15",
    safety: "B2L (ĐỘC & cháy nhẹ - chỉ thợ chuyên nghiệp)",
    gwp: "0",
    glide: "0 °C",
    isBlend: false,
    chargeMode: "Nạp lỏng/hơi (đơn chất - cấm dùng đồng)",
    suctionNormal: "12 – 35 PSI (kho lạnh / máy đá)",
    dischargeNormal: "175 – 255 PSI (1.2 – 1.76 MPa)",
    staticNormal: "148 – 160 PSI (@30°C)",
    superheat: "4 – 8 °C",
    subcooling: "3 – 6 °C",
    oil: "Mineral / PAO chuyên dụng NH₃",
    pt: {
      "-20": 12.9, "-15": 19.5, "-10": 27.5, "-5": 36.7,
      "0": 47.6, "2": 52.3, "4": 57.4, "5": 60.1,
      "6": 62.8, "7": 65.6, "8": 68.5, "10": 74.5,
      "12": 80.8, "15": 90.9, "20": 109.6, "25": 130.7,
      "30": 154.5, "35": 181.1, "40": 210.8, "45": 243.7,
      "50": 280.2, "55": 320.3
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
  {"brand": "Panasonic", "discharge": "28–45 kΩ", "suction": "4.7 kΩ", "outdoor": "10 kΩ", "indoorCoil": "14 kΩ", "room": "14 kΩ", "note": ""},
  {"brand": "Daikin R32", "discharge": "22 kΩ", "suction": "22 kΩ", "outdoor": "22 kΩ", "indoorCoil": "7.5 kΩ", "room": "7.5 kΩ", "note": ""},
  {"brand": "Daikin R410", "discharge": "14 kΩ", "suction": "14 kΩ", "outdoor": "14 kΩ", "indoorCoil": "14 kΩ", "room": "14 kΩ", "note": ""},
  {"brand": "LG", "discharge": "200–230 kΩ", "suction": "7 kΩ", "outdoor": "10 kΩ", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Samsung", "discharge": "200 kΩ", "suction": "—", "outdoor": "—", "indoorCoil": "8.5 kΩ", "room": "8.5 kΩ", "note": ""},
  {"brand": "Sumikura", "discharge": "200 kΩ", "suction": "—", "outdoor": "—", "indoorCoil": "15 kΩ", "room": "15 kΩ", "note": ""},
  {"brand": "Toshiba", "discharge": "33–40 kΩ", "suction": "7.5 kΩ", "outdoor": "7.5 kΩ", "indoorCoil": "7.5 kΩ", "room": "7.5 kΩ", "note": ""},
  {"brand": "Sharp", "discharge": "28–45 kΩ", "suction": "4.7 kΩ", "outdoor": "4.7 kΩ", "indoorCoil": "10 kΩ", "room": "7.5 kΩ", "note": ""},
  {"brand": "TCL", "discharge": "—", "suction": "—", "outdoor": "—", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Midea (Media)", "discharge": "—", "suction": "—", "outdoor": "—", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Gree", "discharge": "—", "suction": "—", "outdoor": "—", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Galanz", "discharge": "—", "suction": "—", "outdoor": "—", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Funiki (Fukini)", "discharge": "28–45 kΩ", "suction": "7.5 kΩ", "outdoor": "7.5 kΩ", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Fujitsu", "discharge": "28–45 kΩ", "suction": "7.5 kΩ", "outdoor": "7.5 kΩ", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Mitsubishi", "discharge": "28–45 kΩ", "suction": "7.5 kΩ", "outdoor": "7.5 kΩ", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Nagakawa A1226 – A188", "discharge": "—", "suction": "—", "outdoor": "—", "indoorCoil": "9 kΩ", "room": "9 kΩ", "note": ""},
  {"brand": "Nagakawa NS-C132", "discharge": "—", "suction": "—", "outdoor": "—", "indoorCoil": "4.7 kΩ", "room": "4.7 kΩ", "note": ""},
  {"brand": "Hitachi", "discharge": "28–45 kΩ", "suction": "4.7 kΩ", "outdoor": "4.7 kΩ", "indoorCoil": "7.5 kΩ", "room": "7.5 kΩ", "note": ""}
];

// Ghi chú tham khảo nhanh cảm biến NTC điều hòa theo hãng (hiển thị dưới bảng)
window.AC_SENSOR_NOTES = [
  {"brand": "Daikin", "note": "Inverter ống đẩy 200kΩ; dân dụng/VRV dàn 20kΩ"},
  {"brand": "Panasonic", "note": "Đời Mono cũ có thể 15kΩ/20kΩ; ống đẩy 50kΩ"},
  {"brand": "LG", "note": "Phòng 10kΩ, ống đồng 5kΩ, ống đẩy Inverter thường 200kΩ"},
  {"brand": "Samsung", "note": "Đa phần dàn lạnh & ngoài trời 10kΩ; ống đẩy 200kΩ"},
  {"brand": "Mitsubishi Heavy", "note": "Dòng Heavy dân dụng hay dùng 5kΩ hoặc 10kΩ tùy đời"},
  {"brand": "Mitsubishi Electric", "note": "Mr.Slim / Dân dụng TH1/TH2 10kΩ @ 25°C"},
  {"brand": "Toshiba", "note": "TA / TC / TCJ chuẩn 10kΩ @ 25°C; TD ống đẩy 50kΩ"},
  {"brand": "Gree", "note": "Gree dân dụng rất hay dùng 15kΩ (phòng) & 20kΩ (đầu đồng)"},
  {"brand": "Midea", "note": "T1/T2/T3/T4 chuẩn 10kΩ @ 25°C; T5 ống đẩy 50kΩ"},
  {"brand": "Casper", "note": "Đời Mono hay dùng 5kΩ; Inverter/board Midea dùng 10kΩ"},
  {"brand": "Aqua / Sanyo", "note": "Đo đối chiếu trực tiếp hoặc tra theo điện áp phân áp 2.5V"},
  {"brand": "Reetech / Nagakawa", "note": "Dòng OEM Midea/Gree phổ biến 10kΩ hoặc 15–20kΩ"},
  {"brand": "Sharp / AUX / Hisense", "note": "Sharp/AUX/Hisense phổ biến 5kΩ hoặc 10kΩ @ 25°C"}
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
