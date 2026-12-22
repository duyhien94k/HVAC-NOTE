/**
 * Dữ liệu mã remote điều hòa đa năng (Universal AC Remote Codes)
 * Tự động sinh từ cây thư mục data_excel/remote/ bởi scripts/excel_sync.py
 */
window.HVAC_REMOTE_MODELS = [
  {
    "id": "chunghop_k1028e",
    "name": "Chunghop K-1028E / K-1088E / K-2080E",
    "shortName": "Chunghop (K-1028E / K-1088E)",
    "digits": "3 chữ số (000–999)",
    "modelsIncluded": "K-1028E, K-1088E, K-2080E, K-628E, K-608E, K-1000E",
    "manualGuide": [
      "Cấp nguồn cho điều hòa và hướng remote về phía mắt nhận dàn lạnh.",
      "Nhấn giữ nút SET khoảng 3 giây cho đến khi mã 3 chữ số ở góc màn hình nhấp nháy.",
      "Bấm phím nhiệt độ ▲ / ▼ để chọn đến mã của hãng (ví dụ Daikin: 740). Khi đúng mã, dàn lạnh kêu \"Bíp\".",
      "Nhấn nút OK để lưu mã và kiểm tra các phím bật/tắt, nhiệt độ, chế độ."
    ],
    "autoSearchGuide": [
      "Hướng remote về mắt nhận điều hòa đang cấp điện.",
      "Nhấn giữ nút SET khoảng 6 giây cho đến khi mã 3 chữ số bắt đầu tự động nhảy liên tục từ 000 → 999.",
      "Khi máy lạnh phát tiếng \"Bíp\" hoặc tự bật lên, bấm ngay nút OK (hoặc phím bất kỳ) để khóa mã.",
      "Kiểm tra lại các phím chức năng; nếu chưa khớp đủ nút thì lặp lại để dò tiếp."
    ]
  },
  {
    "id": "qunda_kt9018e",
    "name": "Qunda KT-9018E / KT-E08 / KT-518",
    "shortName": "Qunda (KT-9018E / KT-E08 / KT-518)",
    "digits": "4 chữ số (0001–4000 / 6000)",
    "modelsIncluded": "KT-9018E (4000-in-1), KT-E08 (6000-in-1), KT-518 (1028-in-1)",
    "manualGuide": [
      "Hướng remote về mắt nhận tín hiệu trên dàn lạnh.",
      "Nhấn nút SELECT (hoặc SET) để mã 4 chữ số trên màn hình nhấp nháy.",
      "Nhập trực tiếp 4 chữ số theo bảng mã (trên KT-9018E, các phím Mode=1, Swing=2, Dir=3, Fan=4... đóng vai trò bàn phím số) rồi bấm ENTER/OK.",
      "Thử bấm POWER và chỉnh nhiệt độ; nếu máy chưa nhận, thử mã kế tiếp trong dải."
    ],
    "autoSearchGuide": [
      "Hướng remote trực tiếp vào mắt thần điều hòa.",
      "Nhấn giữ nút SELECT khoảng 5 giây rồi thả tay; dãy mã trên màn hình sẽ tự động tăng dần.",
      "Ngay khi máy lạnh kêu \"Bíp\" hoặc bật nguồn, bấm ENTER (hoặc bất kỳ phím nào) để dừng và lưu mã.",
      "Kiểm tra đầy đủ chế độ Cool/Dry/Fan trước khi bàn giao."
    ]
  },
  {
    "id": "huayu_rml1107",
    "name": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
    "shortName": "Huayu / KT-1000 / KT-4000",
    "digits": "3 chữ số (000–999)",
    "modelsIncluded": "Huayu K-1028E, RM-L1107, RM-L1028, KT-1000, KT-4000",
    "manualGuide": [
      "Bật nguồn điều hòa và hướng remote vào dàn lạnh.",
      "Nhấn giữ nút SET khoảng 3 giây đến khi mã số trên LCD nhấp nháy.",
      "Dùng phím TEMP ▲ / ▼ để chuyển tới mã của hãng, khi máy kêu \"Bíp\" thì nhấn OK/ENTER để lưu.",
      "Kiểm tra các nút chức năng; nếu thiếu nút (hướng gió, quạt), thử mã tiếp theo trong dải."
    ],
    "autoSearchGuide": [
      "Hướng remote vào mắt nhận điều hòa.",
      "Nhấn giữ SET khoảng 6 giây cho đến khi số trên màn hình tự động đếm tăng dần (001 → 999).",
      "Khi máy lạnh bật hoặc phát tiếng \"Bíp\", nhấn ngay OK hoặc POWER để dừng quét và lưu mã."
    ]
  }
];

window.HVAC_REMOTE_BRANDS = [
  {
    "brand": "Daikin",
    "aliases": "daikin inverter skyair vrv",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "740 – 759 (bản khác: 751 – 774)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0171 – 0183"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "740 – 759, 751 – 774"
      }
    ],
    "tip": "Thử ưu tiên 740, 741, 742 hoặc 751 cho các dòng Daikin Inverter đời mới."
  },
  {
    "brand": "Panasonic",
    "aliases": "panasonic national inverter",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "660 – 689 (bản khác: 690 – 705)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0138 – 0154"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "660 – 689, 690 – 705"
      }
    ],
    "tip": "Dùng chung mã với National nội địa; thử 660, 661, 670 hoặc 690 nếu máy đời cũ."
  },
  {
    "brand": "Mitsubishi Electric",
    "aliases": "mitsubishi electric mr slim city multi",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "551 – 599 (bản khác: 589 – 635)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0046 – 0095"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "551 – 599, 589 – 635"
      }
    ],
    "tip": "Một số dòng Mitsubishi Electric nhận tốt mã đầu dải 551–565; nếu thiếu nút đảo gió, thử tiếp đến 599."
  },
  {
    "brand": "Mitsubishi Heavy",
    "aliases": "mitsubishi heavy industries mhi srk scm",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "551 – 599 (bản khác: 589 – 635)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0046 – 0095"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "551 – 599, 589 – 635"
      }
    ],
    "tip": "Các máy SRK/SCM thường nhận mã trong nửa sau dải 570–599 hoặc 600–635."
  },
  {
    "brand": "LG",
    "aliases": "lg goldstar dualcool",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "600 – 609 (bản khác: 636 – 645)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0197 – 0201, 0466 – 0469"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "600 – 609, 636 – 645"
      }
    ],
    "tip": "LG Dual Inverter và Goldstar dùng chung dải; thử 600, 601 trước."
  },
  {
    "brand": "Samsung",
    "aliases": "samsung windfree digital inverter",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "610 – 629 (bản khác: 646 – 665)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0188 – 0196, 0503"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "610 – 629, 646 – 665"
      }
    ],
    "tip": "Một số dòng Samsung đời mới cần dò tự động nếu không nhận ở 610–629."
  },
  {
    "brand": "Toshiba",
    "aliases": "toshiba ras inverter",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "630 – 639 (bản khác: 666 – 675, 950 – 951)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0107 – 0117, 0493 – 0499"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "630 – 639, 666 – 675, 950 – 951"
      }
    ],
    "tip": "Máy Toshiba nội địa Nhật hay nằm ở 666–675 hoặc 950–951."
  },
  {
    "brand": "Gree",
    "aliases": "gree fairy cozy gmv",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "000, 020 – 039 (bản khác: 000 – 019)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0309 – 0316"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "000 – 019, 020 – 039"
      }
    ],
    "tip": "Thử mã 000 đầu tiên vì đa số máy Gree nhận ngay ở 000 hoặc 020."
  },
  {
    "brand": "Midea",
    "aliases": "midea oem xtreme",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "040 – 059 (bản khác: 038 – 048)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0001 – 0045, 0476 – 0479"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "038 – 059"
      }
    ],
    "tip": "Nhiều hãng OEM (Casper, Nagakawa, Beko...) dùng chung bộ mã hồng ngoại của Midea."
  },
  {
    "brand": "Casper",
    "aliases": "casper thai lan eco",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "098, 180 – 189 (hoặc Midea: 040 – 059, TCL: 120 – 133)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0001 – 0045 (OEM Midea) hoặc Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "040 – 059, 098, 180 – 189"
      }
    ],
    "tip": "Casper tùy đời do Midea/TCL/AUX gia công; nếu nhập 098 và 040–059 không ăn hãy chạy Dò tự động."
  },
  {
    "brand": "Aqua / Sanyo",
    "aliases": "aqua sanyo haier",
    "popular": true,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "500 – 550, 860, 317 – 329 (bản khác: 537 – 588)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0046 – 0095"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "500 – 550, 860"
      }
    ],
    "tip": "Aqua đời mới sau khi tách Sanyo cũng có thể nhận mã Haier (020–037)."
  },
  {
    "brand": "AUX",
    "aliases": "aux",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "180 – 199, 090"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0099 – 0102, 0297 – 0300"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "180 – 199, 090"
      }
    ],
    "tip": "Thử 180, 181 hoặc 090 cho các dòng AUX treo tường & cassette."
  },
  {
    "brand": "Beko",
    "aliases": "beko",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "500 – 550, 900 – 930 (hoặc Midea 040–059, AUX 180–199)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "040 – 059, 180 – 199"
      }
    ],
    "tip": "Beko thường dùng board OEM Midea/AUX hoặc LG tùy dòng, nên thử dò tự động nếu 040–059 không nhận."
  },
  {
    "brand": "Bosch",
    "aliases": "bosch climate",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "278 – 280 (hoặc Midea: 040 – 059)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0001 – 0045 hoặc Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "278 – 280, 040 – 059"
      }
    ],
    "tip": "Nhiều máy Bosch Climate dùng nền tảng Midea, thử 278–280 hoặc 040–059."
  },
  {
    "brand": "Carrier",
    "aliases": "carrier toshiba carrier",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "690 – 699, 706 – 718, 890 – 899, 164 – 187"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0203 – 0209, 0482 – 0486"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "690 – 699, 706 – 718, 890 – 899"
      }
    ],
    "tip": "Carrier có thể nhận thêm một số mã của Toshiba (630–639)."
  },
  {
    "brand": "Changhong",
    "aliases": "changhong",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "059 – 079, 934, 947"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0301 – 0308"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "059 – 079, 934, 947"
      }
    ],
    "tip": "Thử từ 059 đến 079."
  },
  {
    "brand": "Chigo",
    "aliases": "chigo",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "080 – 099"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0379 – 0382"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "080 – 099"
      }
    ],
    "tip": "Thử 080–099; Chigo cũng hay xuất hiện dưới tên các hãng nội địa giá rẻ."
  },
  {
    "brand": "Chunlan / Aucma / Philco",
    "aliases": "chunlan aucma philco",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "Dò tự động (000 – 999)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "Chunlan: 0345–0350, 0453 • Aucma: 0288–0296 • Philco: 0210–0211, 0487–0490"
      }
    ],
    "tip": "Các hãng ít gặp nên dùng mã Qunda hoặc dò tự động để tìm nhanh nhất."
  },
  {
    "brand": "Daewoo",
    "aliases": "daewoo",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "332 – 333"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "332 – 333"
      }
    ],
    "tip": "Nếu 332–333 không nhận, chuyển sang dò tự động."
  },
  {
    "brand": "Electrolux",
    "aliases": "electrolux",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "471 – 474, 250 – 256, 497, 807, 808"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0221, 0449"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "471 – 474, 250 – 256, 497"
      }
    ],
    "tip": "Nếu không nhận 471–474, thử thêm mã Midea (040–059) hoặc dò tự động."
  },
  {
    "brand": "Fujitsu / General",
    "aliases": "fujitsu general airstage",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "719 – 736"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0127 – 0137, 0464"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "719 – 736"
      }
    ],
    "tip": "Fujitsu và General dùng chung hoàn toàn bộ mã."
  },
  {
    "brand": "Funiki",
    "aliases": "funiki hoa phat",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "769, 992 (hoặc dải 000 – 130)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0001 – 0045 hoặc Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "769, 992, 000 – 130"
      }
    ],
    "tip": "Funiki các đời HSC/HIC thường nhận ngay ở 769, 992 hoặc trong dải 040–059."
  },
  {
    "brand": "Galanz",
    "aliases": "galanz",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "134 – 149, 936 – 940"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0371 – 0372"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "134 – 149, 936 – 940"
      }
    ],
    "tip": "Thử 134–149 hoặc 936–940."
  },
  {
    "brand": "Haier",
    "aliases": "haier",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "020 – 037"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0266 – 0272"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "020 – 037"
      }
    ],
    "tip": "Thử 020–037 trên Chunghop hoặc 0266–0272 trên Qunda."
  },
  {
    "brand": "Hisense",
    "aliases": "hisense kelon",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "230 – 239, 065, 109 – 119, 161, 212, 320, 646, 650, 913, 927"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0332 – 0335"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "230 – 239, 109 – 119"
      }
    ],
    "tip": "Hisense dùng chung nhiều mã với Kelon (109–119, 230–239)."
  },
  {
    "brand": "Hitachi",
    "aliases": "hitachi ras",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "640 – 659, 674 – 689, 330 – 341"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0118 – 0126, 0500 – 0501"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "640 – 659, 674 – 689"
      }
    ],
    "tip": "Dòng Hitachi bãi Nhật thường nằm ở 640–659."
  },
  {
    "brand": "Hyundai",
    "aliases": "hyundai",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "780 – 789"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "780 – 789"
      }
    ],
    "tip": "Thử 780–789; một số đời Hyundai dùng mã Midea 040–059."
  },
  {
    "brand": "Kelon",
    "aliases": "kelon kecong",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "109 – 119, 230 – 239"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0282 – 0287"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "109 – 119, 230 – 239"
      }
    ],
    "tip": "Dùng chung nền tảng mã với Hisense."
  },
  {
    "brand": "Nagakawa",
    "aliases": "nagakawa",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "002, 017, 055, 056 (hoặc Midea: 040 – 059)"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0001 – 0045 hoặc Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "002, 017, 040 – 059"
      }
    ],
    "tip": "Ưu tiên thử 002, 017, 055, 056 trước khi dò tự động."
  },
  {
    "brand": "Reetech",
    "aliases": "reetech rtv rt",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "181, 201, 769, 094, 095, 690 – 699"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0203 – 0209 hoặc Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "181, 201, 769, 094, 095"
      }
    ],
    "tip": "Reetech dùng nhiều board OEM khác nhau; thử 181, 201, 769 hoặc dải Midea/Carrier."
  },
  {
    "brand": "Sharp",
    "aliases": "sharp plasmacluster",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "720 – 739, 744 – 750, 950 – 952"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0096 – 0106"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "720 – 739, 744 – 750"
      }
    ],
    "tip": "Thử 720 hoặc 744 cho máy Sharp nội địa và hàng xuất."
  },
  {
    "brand": "Sumikura",
    "aliases": "sumikura sk",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "198, 001 – 130"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "198, 001 – 130"
      }
    ],
    "tip": "Thử mã 198 hoặc dò tự động từ 001."
  },
  {
    "brand": "TCL",
    "aliases": "tcl",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "120 – 133"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0273 – 0281"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "120 – 133"
      }
    ],
    "tip": "Dùng chung cho một số máy Casper/OEM sản xuất bởi TCL."
  },
  {
    "brand": "Trane",
    "aliases": "trane",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "812 – 816, 644, 987, 989"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "Dò tự động"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "812 – 816, 644, 987, 989"
      }
    ],
    "tip": "Áp dụng cho dòng máy treo tường / tủ đứng dân dụng Trane có mắt nhận hồng ngoại."
  },
  {
    "brand": "Whirlpool",
    "aliases": "whirlpool spiw 6th sense",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "000, 020 – 059, 080 – 099, 165, 230 – 239, 770 – 774, 987"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0164 – 0170, 0502"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "165, 230 – 239, 770 – 774"
      }
    ],
    "tip": "Whirlpool có nhiều đời OEM (Hisense/Midea/Gree), ưu tiên 165, 230–239 hoặc 020–059."
  },
  {
    "brand": "York",
    "aliases": "york johnson controls",
    "popular": false,
    "codes": [
      {
        "modelId": "chunghop_k1028e",
        "label": "Chunghop K-1028E / K-1088E / K-2080E",
        "code": "775 – 779"
      },
      {
        "modelId": "qunda_kt9018e",
        "label": "Qunda KT-9018E / KT-E08 / KT-518",
        "code": "0127 – 0137"
      },
      {
        "modelId": "huayu_rml1107",
        "label": "Huayu K-1028E / RM-L1107 / KT-1000 / KT-4000",
        "code": "775 – 779"
      }
    ],
    "tip": "York cục bộ thường dùng 775–779 hoặc dùng chung dải AUX/Midea tùy đời."
  }
];
