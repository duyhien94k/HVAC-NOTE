/**
 * Tổng hợp mẹo vặt & kinh nghiệm sửa chữa thực chiến cho thợ Điện lạnh (Offline)
 * Phân nhóm: ac: Điều hoà, fridge: Tủ lạnh, washer: Máy giặt, gas: Gas & CK, electric: Điện & Board
 * Tự động sinh từ cây data_excel/meo_hay/ (danh_muc.xlsx + file mẹo từng thiết bị) bởi scripts/excel_sync.py
 * Muốn bổ sung/sửa mẹo: sửa file Excel của đúng thiết bị rồi chạy: python3 scripts/excel_sync.py --build
 */
window.HVAC_TIP_CATEGORIES = [
  {
    "id": "all",
    "label": "Tất cả"
  },
  {
    "id": "ac",
    "label": "Điều hoà"
  },
  {
    "id": "fridge",
    "label": "Tủ lạnh"
  },
  {
    "id": "washer",
    "label": "Máy giặt"
  },
  {
    "id": "gas",
    "label": "Gas & CK"
  },
  {
    "id": "electric",
    "label": "Điện & Board"
  }
];

window.HVAC_TIPS = [
  {
    "id": "tip-ac-01",
    "category": "ac",
    "title": "Phân biệt nhanh thiếu gas hay nghẹt bẩn dàn",
    "summary": "Nhìn hiện tượng bám tuyết trên 2 ống đồng và đo dòng kẹp trước khi vội nạp thêm gas.",
    "steps": [
      "Bám tuyết ống nhỏ (đẩy/lỏng) + dòng thấp + áp hút thấp → khả năng cao thiếu gas hoặc nghẹt cáp/phin.",
      "Bám tuyết ống lớn (hút/hồi) + áp hút thấp → dàn lạnh bẩn, quạt dàn lạnh yếu hoặc gió hồi bị bịt.",
      "Áp hút tăng cao + dàn nóng nóng rực + dòng vượt định mức → thừa gas, không giải nhiệt được dàn nóng hoặc lẫn không khí.",
      "Đo chênh nhiệt gió hồi – gió cấp ở chế độ Cool (quạt High): chuẩn thường đạt 8 – 12°C."
    ],
    "note": "Luôn kiểm tra lưới lọc, cánh quạt dàn lạnh và giàn nóng sạch sẽ trước khi kết luận thiếu gas.",
    "tags": [
      "thiếu gas",
      "nghẹt dàn",
      "bám tuyết",
      "áp suất"
    ]
  },
  {
    "id": "tip-ac-02",
    "category": "ac",
    "title": "Xử lý điều hoà chảy nước dàn lạnh dứt điểm",
    "summary": "Kiểm tra theo thứ tự từ dễ đến khó để tránh tháo dàn oan hoặc chảy lại sau vài ngày.",
    "steps": [
      "Dùng thước thuỷ cân lại độ dốc dàn lạnh, đảm bảo nghiêng nhẹ về phía đầu ống xả nước.",
      "Thổi thông hoặc hút bằng máy hút bụi đầu ra ống thoát nước, kiểm tra đoạn ống có bị gập bụng (võng chữ U giữ nước) không.",
      "Xịt rửa kỹ máng xả trước và máng xả sau (nhiều thợ quên vệ sinh máng sau).",
      "Kiểm tra lớp bảo ôn (simili) ống đồng sát vách máy có bị hở gây đọng sương nhỏ giọt hay không."
    ],
    "note": "Với máy Cassette/âm trần: kiểm tra phao báo nước và bơm xả nước ngưng xem kẹt cặn nhầy không.",
    "tags": [
      "chảy nước",
      "dàn lạnh",
      "máng nước",
      "ống xả"
    ]
  },
  {
    "id": "tip-ac-03",
    "category": "ac",
    "title": "Loại trừ nhanh lỗi giao tiếp (U4, E6, F0, CH05...) trên máy Inverter",
    "summary": "Xác định lỗi nằm ở dây nguồn, dây tín hiệu hay do board dàn nóng/dàn lạnh.",
    "steps": [
      "Đo nguồn cấp 220V (L–N) ra tới terminal dàn nóng: mất nguồn hoặc rơ-le dàn lạnh không đóng thì khoanh vùng dàn lạnh.",
      "Đo điện áp DC giữa dây tín hiệu (S/3/C) và dây trung tính (N): bình thường kim/số dao động liên tục (khoảng 10–60V DC hoặc xung AC tuỳ hãng).",
      "Nếu đứng yên 0V hoặc giữ nguyên 1 mức áp → kiểm tra dây tín hiệu có bị đứt ngầm, chuột cắn, oxy hoá cầu đấu hoặc nối sai thứ tự L-N-S.",
      "Ngắt điện chờ tụ xả hết, kéo tạm 1 sợi dây tín hiệu rời test bên ngoài để loại trừ hoàn toàn dây âm tường."
    ],
    "note": "Nhiều hãng (Daikin, Panasonic, LG) dùng 1 sợi N chung; đảo L và N ở nguồn cấp cũng có thể gây báo lỗi giao tiếp.",
    "tags": [
      "giao tiếp",
      "u4",
      "e6",
      "inverter",
      "dây tín hiệu"
    ]
  },
  {
    "id": "tip-ac-04",
    "category": "ac",
    "title": "Chế độ test nhanh máy lạnh Inverter bị kẹt ở nhiệt thấp",
    "summary": "Đo dòng và theo dõi tần số tăng dần thay vì kết luận ngay khi máy mới chạy 2 phút.",
    "steps": [
      "Bật chế độ Cool, cài 16–18°C, quạt dàn lạnh Max, mở cửa cho phòng ấm để block tải lên.",
      "Chờ 10–15 phút cho máy nén đạt tốc độ ổn định rồi mới đo áp suất hút, dòng điện và độ quá nhiệt (Superheat).",
      "Với máy Daikin/Panasonic/Mitsubishi, đo chênh nhiệt gió ra sau 15 phút để đánh giá đúng năng suất lạnh."
    ],
    "note": "Đo áp suất R32/R410A lúc block đang chạy tua thấp dễ nhầm là thừa gas.",
    "tags": [
      "test máy",
      "inverter",
      "đo dòng",
      "superheat"
    ]
  },
  {
    "id": "tip-ac-05",
    "category": "ac",
    "title": "Kiểm tra tụ đề block và tụ quạt dàn nóng đúng cách",
    "summary": "Tụ yếu là nguyên nhân hàng đầu khiến máy lạnh cơ kêu ù, ngắt nhiệt (Overload).",
    "steps": [
      "Ngắt nguồn, xả điện tụ bằng tua-vít có điện trở xả (hoặc bóng đèn sợi đốt 220V) trước khi đo.",
      "Đo trị số μF bằng đồng hồ kẹp/VOM có thang đo tụ: sai số vượt ±10% so với ghi trên thân tụ (hoặc tụ phồng đít/chảy dầu) thì thay mới.",
      "Luôn thay đúng trị số μF và điện áp chịu đựng bằng hoặc cao hơn (thường 400–450VAC)."
    ],
    "note": "Không thay tụ μF cao hơn nhiều để \"kích\" block khoẻ hơn — sẽ làm nóng cuộn dây và nhanh cháy block.",
    "tags": [
      "tụ điện",
      "block",
      "quạt dàn nóng",
      "ngắt nhiệt"
    ]
  },
  {
    "id": "tip-ac-06",
    "category": "ac",
    "title": "Xử lý máy lạnh có mùi hôi hoặc ẩm mốc sau vệ sinh",
    "summary": "Nguồn mùi thường nằm sâu ở cánh lồng sóc và máng nước sau.",
    "steps": [
      "Vệ sinh kỹ từng nan cánh quạt lồng sóc bằng xịt áp lực vừa phải (giữ chặt tay không để quạt quay quá tốc độ sinh điện ngược về board!).",
      "Xịt dung dịch khử khuẩn/vệ sinh dàn chuyên dụng, rửa sạch lại bằng nước để tránh ăn mòn lá nhôm.",
      "Nhắc khách bật chế độ Fan 15–20 phút (hoặc Self-Clean) trước khi tắt máy để hong khô dàn."
    ],
    "note": "Khi xịt nước vệ sinh dàn lạnh phải che kín hộp board mạch và giữ đứng lồng sóc.",
    "tags": [
      "mùi hôi",
      "vệ sinh",
      "lồng sóc",
      "bảo dưỡng"
    ]
  },
  {
    "id": "tip-ac-07",
    "category": "ac",
    "title": "Mẹo thử kín mối loe và dò rò rỉ gas âm tường",
    "summary": "Phát hiện rò rỉ nhỏ trước khi bàn giao để không phải bảo hành lại nhiều lần.",
    "steps": [
      "Bơm khí Nitơ (N₂) thử kín: R22 khoảng 150–200 PSI; R32/R410A khoảng 350–400 PSI (theo khuyến cáo nhà sản xuất).",
      "Quét nước xà phòng đặc vào từng rắc-co, mối hàn, ti van dịch vụ và u-bend dàn nóng/lạnh.",
      "Giữ áp ít nhất 30–60 phút (tốt nhất qua đêm với đường ống âm tường) và lưu ý hiệu chỉnh theo chênh nhiệt độ môi trường."
    ],
    "note": "Tuyệt đối KHÔNG dùng Oxy hoặc khí nén ẩm để thử kín/thông đường ống vì nguy cơ nổ và đóng ẩm cáp.",
    "tags": [
      "rò rỉ",
      "thử kín",
      "nitơ",
      "loe ống"
    ]
  },
  {
    "id": "tip-ac-08",
    "category": "ac",
    "title": "Máy chạy ngắt quãng, tự tắt rồi bật lại",
    "summary": "Khoanh vùng giữa cảm biến, quá nhiệt dàn nóng và điện áp nguồn trước khi kết luận hỏng board.",
    "steps": [
      "Ghi lại chu kỳ: chạy bao lâu thì ngắt, đèn báo gì, dàn nóng có ngắt trước dàn lạnh không.",
      "Đo điện áp nguồn lúc máy chạy tải: sụt áp sâu khi block khởi động dễ làm board reset hoặc báo lỗi điện áp thấp.",
      "Kiểm tra dàn nóng có bị che chắn, quạt dàn nóng quay yếu hoặc lá tản nhiệt bám bẩn gây quá nhiệt/áp suất cao.",
      "Đo trị số cảm biến nhiệt độ phòng và cảm biến ống đồng, so với bảng NTC của hãng ở cùng nhiệt độ."
    ],
    "note": "Đừng vội thay board: một cảm biến trôi trị số hoặc đầu cosse nguồn lỏng cũng gây đúng triệu chứng này.",
    "tags": [
      "tự tắt",
      "ngắt quãng",
      "quá nhiệt",
      "điện áp thấp"
    ]
  },
  {
    "id": "tip-ac-09",
    "category": "ac",
    "title": "Quạt dàn lạnh không quay hoặc quay yếu",
    "summary": "Phân biệt hỏng motor quạt DC, mất nguồn cấp quạt hay kẹt cơ khí lồng sóc.",
    "steps": [
      "Ngắt điện, quay tay lồng sóc: phải quay nhẹ, không cọ vỏ, không rơ trục bất thường.",
      "Cấp điện và đo nguồn nuôi motor quạt DC tại giắc (thường có đường nguồn DC, mass, lệnh tốc độ và xung Hall tuỳ hãng).",
      "Nếu có nguồn và lệnh mà quạt không quay, hoặc quay giật cục, nghi motor/Hall sensor trong motor đã hỏng.",
      "Kiểm tra giắc cắm oxy hoá, dây bị chuột cắn và tụ lọc nguồn trên board dàn lạnh bị khô."
    ],
    "note": "Quạt dàn lạnh yếu cũng gây đóng tuyết dàn và chảy nước; xử lý quạt trước khi kết luận thiếu gas.",
    "tags": [
      "quạt dàn lạnh",
      "motor dc",
      "hall",
      "lồng sóc"
    ]
  },
  {
    "id": "tip-ac-10",
    "category": "ac",
    "title": "Máy không nhận remote: kiểm tra theo thứ tự",
    "summary": "Loại trừ pin, mắt nhận hồng ngoại và chế độ khoá trước khi tháo board.",
    "steps": [
      "Thay pin mới, kiểm tra cực pin và dùng camera điện thoại soi đầu phát hồng ngoại của remote khi bấm nút.",
      "Bấm nút nguồn thủ công trên thân dàn lạnh: máy chạy được thì lỗi nằm ở remote hoặc mắt nhận.",
      "Kiểm tra máy có đang bật khoá trẻ em/khoá remote, hẹn giờ tắt hoặc chế độ ngủ sâu không.",
      "Vệ sinh mặt kính mắt nhận, kiểm tra giắc board hiển thị và dây nối về board chính."
    ],
    "note": "Một số đèn LED chiếu sáng giá rẻ hoặc ánh nắng chiếu thẳng vào mắt nhận cũng làm remote chập chờn.",
    "tags": [
      "remote",
      "mắt nhận",
      "hồng ngoại",
      "khoá trẻ em"
    ]
  },
  {
    "id": "tip-ac-11",
    "category": "ac",
    "title": "Dàn nóng kêu to, rung bất thường",
    "summary": "Tìm nguồn rung cơ khí trước khi nghi block hỏng.",
    "steps": [
      "Siết lại chân đế, bulông bắt máy và kiểm tra đệm cao su chống rung có bị chai, nứt, xẹp không.",
      "Quay tay cánh quạt dàn nóng: kiểm tra cánh nứt, cong, cọ lưới bảo vệ hoặc kẹt dị vật.",
      "Kiểm tra hai ống đồng và ống mao có chạm nhau, chạm vỏ máy gây tiếng rè theo nhịp block không.",
      "Nghe phân biệt: tiếng ù điện đều đều thường do block/contactor, tiếng lạch cạch theo vòng quay thường do quạt hoặc vật lỏng."
    ],
    "note": "Block rung mạnh kèm dòng cao bất thường thì dừng máy kiểm tra gas, điện áp và tình trạng máy nén.",
    "tags": [
      "dàn nóng kêu",
      "rung",
      "chân đế",
      "cánh quạt"
    ]
  },
  {
    "id": "tip-ac-12",
    "category": "ac",
    "title": "Ống đồng dài: khi nào phải bổ sung gas",
    "summary": "Lượng gas nạp sẵn chỉ đủ cho một chiều dài ống chuẩn ghi trong tài liệu lắp đặt của hãng.",
    "steps": [
      "Đo tổng chiều dài ống thực tế và đối chiếu chiều dài chuẩn đã gồm gas nạp sẵn của model.",
      "Nếu vượt chuẩn, bổ sung theo định mức g/m của hãng cho đúng loại gas và đường kính ống; nhiều máy dân dụng quanh mức 15–20 g/m nhưng không áp dụng máy móc cho mọi model.",
      "Chênh cao lớn giữa hai dàn cũng có giới hạn riêng; vượt giới hạn cần bẫy dầu hoặc giải pháp theo tài liệu hãng.",
      "Sau khi bổ sung, chạy ổn định rồi kiểm tra lại dòng, áp suất và chênh nhiệt gió hồi – gió cấp."
    ],
    "note": "Ghi lại lượng gas đã bổ sung lên tem máy để lần bảo trì sau không nạp chồng.",
    "tags": [
      "ống đồng dài",
      "bổ sung gas",
      "chênh cao",
      "lắp đặt"
    ]
  },
  {
    "id": "tip-fr-01",
    "category": "fridge",
    "title": "Ngăn đá vẫn đông nhưng ngăn mát không lạnh",
    "summary": "Bệnh gặp nhiều nhất ở tủ lạnh không đóng tuyết (No-Frost).",
    "steps": [
      "Mở nắp ốp dàn lạnh ngăn đá xem tuyết có bám dày đặc kín dàn không (nếu kín dàn → lỗi hệ thống xả đá).",
      "Kiểm tra theo thứ tự: điện trở xả đá (thanh sấy) → cầu chì nhiệt (thermal fuse) → sò lạnh (bimetal / cảm biến xả đá) → timer hoặc board xả đá.",
      "Nếu dàn ít tuyết, kiểm tra quạt dàn lạnh có quay không (công tắc cửa) và cửa gió/damper dẫn khí lạnh xuống ngăn mát có bị đóng đá kẹt không."
    ],
    "note": "Thử nhanh sò lạnh bằng cách ngâm đá lạnh dưới 0°C vài phút rồi đo thông mạch.",
    "tags": [
      "ngăn mát yếu",
      "xả đá",
      "sò lạnh",
      "điện trở sấy"
    ]
  },
  {
    "id": "tip-fr-02",
    "category": "fridge",
    "title": "Thay gas R600a / R290 an toàn tuyệt đối",
    "summary": "Hai loại gas đều xếp hạng A3 (rất dễ cháy), sai sót nhỏ có thể gây bùng lửa.",
    "steps": [
      "Xả gas cũ ở nơi thông thoáng, tránh xa nguồn lửa/tia lửa điện và bật quạt thông gió.",
      "Không cắt ống bằng đèn khò — dùng dao cắt ống đồng chuyên dụng.",
      "Hút chân không sâu kỹ trước khi nạp gas; cân chính xác từng gram theo tem thông số máy (sai lệch vài gram cũng làm kém lạnh hoặc hồi lỏng)."
    ],
    "note": "Ưu tiên dùng kẹp bấm lokring hoặc hàn sau khi chắc chắn đường ống hoàn toàn hết gas và đã thông Nitơ nhẹ.",
    "tags": [
      "r600a",
      "r290",
      "an toàn",
      "cháy nổ"
    ]
  },
  {
    "id": "tip-fr-03",
    "category": "fridge",
    "title": "Phân biệt tủ lạnh nghẹt ẩm vs nghẹt bẩn cáp/phin",
    "summary": "Quan sát chu kỳ lạnh và nghe tiếng dòng chảy trong dàn lạnh.",
    "steps": [
      "Nghẹt ẩm: tủ mới chạy lạnh bình thường 10–30 phút rồi mất lạnh, kim áp hút tụt sâu về chân không; tắt tủ để nguội/làm ấm cáp thì chạy lại được lúc đầu.",
      "Nghẹt bẩn (muội hàn, cặn dầu): tủ lạnh yếu ngay từ đầu hoặc chỉ lạnh 1 đoạn đầu dàn, kim áp hút tụt thấp không ổn định.",
      "Cách xử lý triệt để: thay phin lọc mới, thông súc dàn bằng khí Nitơ khô, hút chân không đủ sâu rồi nạp lại đúng lượng gas."
    ],
    "note": "Không đổ cồn/methanol vào hệ thống để \"thông ẩm\" vì dễ làm mục lớp cách điện cuộn dây máy nén.",
    "tags": [
      "nghẹt ẩm",
      "nghẹt cáp",
      "phin lọc",
      "hút chân không"
    ]
  },
  {
    "id": "tip-fr-04",
    "category": "fridge",
    "title": "Kiểm tra nhanh gioăng cửa tủ lạnh có bị hở",
    "summary": "Hở gioăng gây đọng sương, tốn điện, đóng tuyết nhanh và block chạy liên tục.",
    "steps": [
      "Kẹp 1 tờ tiền hoặc giấy A4 vào khe cửa tủ rồi kéo nhẹ ở nhiều vị trí vòng quanh.",
      "Nếu giấy tuột nhẹ dễ dàng → gioăng lão hoá, mất lực hít hoặc cửa bị xệ bản lề.",
      "Mẹo phục hồi tạm khi gioăng hơi cong nhẹ: hơ nóng vừa phải bằng máy sấy tóc, ép sát đóng cửa để định hình lại cao su."
    ],
    "note": "Nếu cao su bị rách, chai cứng hoặc mất từ tính thì nên thay mới gioăng để kín hơi lâu dài.",
    "tags": [
      "gioăng cửa",
      "đọng sương",
      "tốn điện",
      "đóng tuyết"
    ]
  },
  {
    "id": "tip-fr-05",
    "category": "fridge",
    "title": "Tủ lạnh Inverter block không chạy: khoanh vùng nhanh",
    "summary": "Phân biệt lỗi board công suất hay lỗi chính máy nén 3 pha.",
    "steps": [
      "Đo điện trở 3 chân U–V–W của máy nén Inverter: 3 cặp phải gần bằng nhau hoàn toàn (chênh lệch quá lớn hoặc chạm vỏ là hỏng block).",
      "Quan sát đèn LED chớp báo lỗi trên board dàn nóng/board máy nén và đếm đúng nhịp nháy.",
      "Kiểm tra điện áp cấp vào board công suất và tín hiệu lệnh từ board điều khiển chính."
    ],
    "note": "Đo cách điện từng chân U/V/W xuống vỏ sắt máy nén (MΩ) để chắc chắn không rò điện.",
    "tags": [
      "tủ lạnh inverter",
      "u v w",
      "board công suất",
      "block"
    ]
  },
  {
    "id": "tip-fr-06",
    "category": "fridge",
    "title": "Hệ xả đá không hoạt động: đo từng linh kiện",
    "summary": "Tuyết bám dày dần, gió lạnh yếu dần là dấu hiệu kinh điển của lỗi xả đá.",
    "steps": [
      "Ngắt điện, tháo mặt sau ngăn đá kiểm tra dàn lạnh có bị bít tuyết đặc không.",
      "Đo thông mạch điện trở xả đá (heater): đứt mạch là hỏng; trị số thường từ vài chục đến vài trăm Ω tuỳ model.",
      "Đo sò lạnh/cảm biến xả đá và cầu chì nhiệt: cầu chì nhiệt phải thông; sò lạnh cơ thường đóng khi lạnh và mở khi ấm.",
      "Nếu các linh kiện đều tốt, kiểm tra timer xả đá hoặc lệnh cấp điện heater từ board điều khiển."
    ],
    "note": "Không dùng dao hay tua-vít cạy tuyết trên dàn lạnh, rất dễ thủng ống và mất gas.",
    "tags": [
      "xả đá",
      "sò lạnh",
      "heater",
      "đóng tuyết"
    ]
  },
  {
    "id": "tip-fr-07",
    "category": "fridge",
    "title": "Tủ chạy liên tục không ngắt, tốn điện",
    "summary": "Máy nén không nghỉ thường do thất thoát lạnh hoặc tản nhiệt kém, chưa chắc hỏng block.",
    "steps": [
      "Thử độ kín gioăng cửa bằng tờ giấy kẹp quanh mép cửa, nhất là bốn góc và phía bản lề.",
      "Vệ sinh dàn ngưng, đảm bảo khoảng thoáng sau tủ và hai bên hông để thoát nhiệt.",
      "Kiểm tra quạt dàn lạnh, khe gió và việc xếp thực phẩm chắn cửa gió.",
      "Đo cảm biến nhiệt độ ngăn mát/ngăn đá, đối chiếu bảng trị số của hãng."
    ],
    "note": "Tủ mới nạp nhiều thực phẩm hoặc trời rất nóng có thể chạy dài hơn bình thường; theo dõi thêm trước khi tháo máy.",
    "tags": [
      "chạy liên tục",
      "tốn điện",
      "gioăng cửa",
      "dàn ngưng"
    ]
  },
  {
    "id": "tip-fr-08",
    "category": "fridge",
    "title": "Chảy nước trong ngăn mát, đọng nước đáy tủ",
    "summary": "Phần lớn do tắc lỗ thoát nước xả đá hoặc khay hứng phía sau bị lệch.",
    "steps": [
      "Tìm rãnh và lỗ thoát nước ở vách sau ngăn mát, lấy cặn bẩn bằng que mềm.",
      "Bơm nhẹ nước ấm vào lỗ thoát để thông đường ống xuống khay hứng trên block.",
      "Kiểm tra khay hứng nước có nứt, lệch hoặc tràn do quá nhiều cặn không.",
      "Nếu lỗ thoát đóng băng lặp lại, kiểm tra hệ xả đá và gioăng cửa hở gây ẩm vào tủ."
    ],
    "note": "Không dùng vật kim loại cứng chọc mạnh vào lỗ thoát, có thể thủng ống hoặc lớp cách nhiệt.",
    "tags": [
      "chảy nước",
      "lỗ thoát nước",
      "ngăn mát",
      "khay hứng"
    ]
  },
  {
    "id": "tip-fr-09",
    "category": "fridge",
    "title": "Tủ lạnh kêu to, rung hoặc có tiếng lạ",
    "summary": "Nghe vị trí và thời điểm phát tiếng để khoanh vùng block, quạt hay ống chạm vỏ.",
    "steps": [
      "Kê lại chân tủ cho vững, kiểm tra tủ có chạm tường/tủ bếp gây cộng hưởng không.",
      "Tiếng cọ quạt trong ngăn đá: kiểm tra quạt dàn lạnh kẹt đá, cong cánh hoặc khô bạc.",
      "Tiếng rè phía sau dưới: kiểm tra ống đồng chạm vỏ, khay nước rung và đệm cao su chân block.",
      "Tiếng lạch cạch khi khởi động kèm block nóng, dòng cao: kiểm tra rơ-le khởi động, tụ và tình trạng block."
    ],
    "note": "Tiếng nước chảy róc rách nhẹ và tiếng tách giãn nở nhựa theo chu kỳ lạnh thường là bình thường.",
    "tags": [
      "tủ kêu",
      "rung",
      "quạt dàn lạnh",
      "block"
    ]
  },
  {
    "id": "tip-ws-01",
    "category": "washer",
    "title": "Máy giặt không xả nước / báo lỗi xả (OE, E2, DE, C01...)",
    "summary": "Phần lớn do kẹt dị vật ở bơm xả hoặc ống xả gập/cao quá mức.",
    "steps": [
      "Đặt khay thấp và mở nắp lọc rác/bơm xả phía trước (máy cửa ngang) lấy kẹp tăm, tiền xu, cúc áo.",
      "Xoay thử cánh bơm xem có quay nhẹ hay bị kẹt cứng; đo điện trở cuộn dây bơm xả.",
      "Kiểm tra ống xả có bị gập, tắc xơ vải hay đặt đầu ống cao hơn mức tối đa theo thiết kế (thường 80–100 cm)."
    ],
    "note": "Với máy lồng đứng: kiểm tra mô-tơ kéo xả/dây cáp xả và ty kéo phao cao su xả.",
    "tags": [
      "không xả",
      "bơm xả",
      "lọc rác",
      "oe"
    ]
  },
  {
    "id": "tip-ws-02",
    "category": "washer",
    "title": "Máy giặt không cấp nước hoặc cấp rất chậm (IE, 4E, E1...)",
    "summary": "Đa số nguyên nhân nằm ở lưới lọc đầu vào hoặc van cấp bị yếu.",
    "steps": [
      "Khoá van nước, tháo ống cấp, dùng bàn chải chà sạch cặn bẩn ở lưới lọc nhỏ ngay đầu van cấp điện từ.",
      "Kiểm tra áp lực nguồn nước (bồn nước mái quá thấp sẽ làm máy báo lỗi quá thời gian cấp nước).",
      "Bật chế độ giặt và đo điện áp vào cuộn van cấp (220V AC hoặc theo máy): có áp mà không mở → thay van cấp."
    ],
    "note": "Máy cửa ngang có 2–3 đường van (giặt chính, xả vải, nước nóng) — đo từng cuộn riêng.",
    "tags": [
      "không cấp nước",
      "van cấp",
      "lưới lọc",
      "ie"
    ]
  },
  {
    "id": "tip-ws-03",
    "category": "washer",
    "title": "Máy giặt rung lắc mạnh, báo lỗi mất cân bằng (UE, UB, E4...)",
    "summary": "Xử lý đúng gốc thay vì chỉ chỉnh lại quần áo cho khách.",
    "steps": [
      "Lấy tay ấn mạnh 4 góc trên thân máy: máy phải vững, không bập bênh; chỉnh chân cân bằng và siết đai ốc hãm.",
      "Kiểm tra ty treo (lồng đứng) hoặc thụt/giảm chấn (cửa ngang): ấn lồng xuống rồi thả ra, nếu nhún nảy nhiều lần không dập tắt ngay → thụt/ty treo yếu.",
      "Kiểm tra lò xo treo lồng, ốc đối trọng đá và đảm bảo đã tháo đủ 4 ốc vận chuyển (với máy mới lắp)."
    ],
    "note": "Thay thụt hoặc ty treo nên thay ĐỒNG BỘ cả bộ để lực đàn hồi 2 bên cân nhau.",
    "tags": [
      "rung lắc",
      "ue",
      "ty treo",
      "giảm chấn"
    ]
  },
  {
    "id": "tip-ws-04",
    "category": "washer",
    "title": "Khắc phục lỗi công tắc cửa / khoá cửa (dE, dE1, E40...)",
    "summary": "Khoá cửa nhiệt (PTC) và khoá cửa cuộn hút có cách đo khác nhau.",
    "steps": [
      "Kiểm tra mỏ móc cửa nhựa/kim loại có bị cong, gãy hay cấn dị vật ngăn lẫy gài hết hành trình không.",
      "Kiểm tra giắc cắm 3–4 dây vào khoá cửa có bị oxy hoá, lỏng hoặc chảy nhựa.",
      "Với khoá cửa PTC, đo cuộn điện trở nhiệt (khoảng vài trăm Ω đến vài kΩ); khi cấp nguồn vài giây phải nghe tiếng \"tách\" khoá lại và thông tiếp điểm."
    ],
    "note": "Không câu tắt công tắc cửa dùng lâu dài cho khách — mất an toàn khi lồng đang quay tốc độ cao!",
    "tags": [
      "khoá cửa",
      "công tắc cửa",
      "de",
      "ptc"
    ]
  },
  {
    "id": "tip-ws-05",
    "category": "washer",
    "title": "Máy giặt cấp nước liên tục không ngắt dù đã đầy lồng",
    "summary": "Lỗi thường nằm ở đường ống hơi cảm biến mực nước (phao áp lực).",
    "steps": [
      "Rút ống hơi nhỏ nối từ lồng giặt lên phao mực nước, thổi nhẹ kiểm tra có bị rách, tuột, gập hoặc tắc bọt xà phòng/cặn bẩn không.",
      "Thổi nhẹ vào phao (nghe/đo tần số hoặc áp thay đổi) để kiểm tra màng cao su có kín hơi không.",
      "Nếu ống hơi và phao đều tốt nhưng vẫn cấp tràn → kiểm tra triac điều khiển van cấp trên board có bị chập thông không."
    ],
    "note": "Vệ sinh buồng khí nén dưới đáy lồng định kỳ tránh cặn vôi làm sai lệch mực nước.",
    "tags": [
      "tràn nước",
      "phao áp lực",
      "cảm biến mực nước",
      "triac"
    ]
  },
  {
    "id": "tip-ws-06",
    "category": "washer",
    "title": "Máy giặt không vắt hoặc vắt yếu",
    "summary": "Kiểm tra cân bằng tải và đường xả trước, sau đó mới tới motor và board.",
    "steps": [
      "Xếp lại quần áo cho đều, giảm tải và chạy chu trình vắt riêng để loại trừ mất cân bằng.",
      "Đảm bảo nước đã xả hết: lọc rác, bơm xả và ống xả không tắc/gập.",
      "Kiểm tra khoá cửa đã đóng chắc và board nhận tín hiệu khoá cửa.",
      "Máy cửa trên kiểm tra curoa, tụ motor; máy Inverter kiểm tra Hall sensor, giắc motor và board công suất."
    ],
    "note": "Máy báo UE/UB lặp lại dù tải đều có thể do giảm chấn yếu, chân máy lệch hoặc cảm biến rung.",
    "tags": [
      "không vắt",
      "vắt yếu",
      "ue",
      "curoa"
    ]
  },
  {
    "id": "tip-ws-07",
    "category": "washer",
    "title": "Lồng giặt không quay khi giặt",
    "summary": "Phân biệt kẹt cơ khí, hỏng motor và mất lệnh từ board.",
    "steps": [
      "Ngắt điện, quay tay lồng: kiểm tra vật lạ kẹt giữa lồng và thùng, vòng bi rít hoặc kẹt cứng.",
      "Giảm tải nếu quá nhiều đồ; kiểm tra cửa đóng kín và máy đã cấp đủ nước chưa.",
      "Đo cuộn dây motor, tụ khởi động (máy thường) hoặc 3 pha motor và Hall sensor (máy Inverter).",
      "Kiểm tra giắc nối motor, dây đứt ngầm và điện áp/lệnh cấp từ board khi vào chu trình giặt."
    ],
    "note": "Motor ù mà không quay thì ngắt điện sớm, tránh cháy cuộn dây và tụ.",
    "tags": [
      "lồng không quay",
      "motor",
      "hall sensor",
      "board công suất"
    ]
  },
  {
    "id": "tip-ws-08",
    "category": "washer",
    "title": "Máy kêu to khi vắt: vòng bi hay vật lạ",
    "summary": "Tiếng ù tăng theo tốc độ vắt là dấu hiệu điển hình của vòng bi/phớt hỏng.",
    "steps": [
      "Quay tay lồng khi máy trống: nghe tiếng rít, cảm nhận độ rơ và điểm khựng.",
      "Kiểm tra gioăng cửa, khe giữa lồng và thùng xem có đồng xu, gọng áo, đinh vít kẹt không.",
      "Quan sát vệt nước/rỉ sét phía sau lồng: phớt rò lâu ngày làm hỏng vòng bi.",
      "Kiểm tra giảm chấn, lò xo treo thùng và chân máy trước khi kết luận phải thay vòng bi."
    ],
    "note": "Thay vòng bi nên thay cả phớt và kiểm tra trục lồng; chỉ thay bi mà phớt cũ sẽ hỏng lại nhanh.",
    "tags": [
      "kêu khi vắt",
      "vòng bi",
      "phớt",
      "giảm chấn"
    ]
  },
  {
    "id": "tip-ws-09",
    "category": "washer",
    "title": "Máy giặt rò nước: tìm đúng điểm rò",
    "summary": "Lau khô rồi chạy thử từng công đoạn để biết nước rò lúc cấp, giặt, xả hay vắt.",
    "steps": [
      "Kiểm tra hai đầu ống cấp, gioăng đầu ống và van cấp có rò khi máy đang cấp nước không.",
      "Máy cửa trước: soi gioăng cửa nứt, rách, kẹt dị vật và ống nối từ ngăn bột giặt xuống thùng.",
      "Kiểm tra bơm xả, lọc rác vặn chưa chặt và ống xả nứt/gập.",
      "Nếu rò dưới đáy thùng, kiểm tra phớt trục, ống nối thùng – bơm và cảm biến mực nước."
    ],
    "note": "Ngắt điện và khoá van cấp nước trước khi tháo ống; nước rò vào board/motor gây hỏng nặng hơn.",
    "tags": [
      "rò nước",
      "gioăng cửa",
      "bơm xả",
      "ống cấp"
    ]
  },
  {
    "id": "tip-ws-10",
    "category": "washer",
    "title": "Máy giặt mất nguồn hoàn toàn",
    "summary": "Đi từ ổ cắm, dây nguồn tới cầu chì và nguồn xung trên board.",
    "steps": [
      "Thử ổ cắm bằng thiết bị khác, kiểm tra phích cắm, dây nguồn đứt ngầm và aptomat.",
      "Đo điện áp AC tới giắc nguồn trên board; có điện tới board thì khoanh vùng mạch nguồn xung.",
      "Ngắt điện, kiểm tra cầu chì, varistor chống sét, cầu diode và IC nguồn có dấu cháy/nứt không.",
      "Nếu nguồn xung có điện áp ra nhưng máy không lên, kiểm tra nút nguồn, board hiển thị và dây nối hai board."
    ],
    "note": "Cầu chì đứt thường là hậu quả của chập phía sau; thay cầu chì mới mà chưa tìm nguyên nhân có thể nổ lại ngay.",
    "tags": [
      "mất nguồn",
      "board nguồn",
      "cầu chì",
      "varistor"
    ]
  },
  {
    "id": "tip-gs-01",
    "category": "gas",
    "title": "Quy tắc nạp lỏng vs nạp hơi để không sai thành phần gas",
    "summary": "Nạp sai pha với gas hỗn hợp sẽ làm tụt hiệu suất lạnh và hỏng máy.",
    "steps": [
      "Gas đơn chất (R22, R32, R134a, R600a, R290): có thể nạp lỏng hoặc nạp hơi đều không bị phân tách thành phần.",
      "Gas hỗn hợp cận đẳng phí & zeotropic (R410A, R407C, R404A, R448A, R449A, R454B, R422D...): BẮT BUỘC úp bình nạp thể lỏng.",
      "Khi máy đang chạy cần nạp lỏng vào đường hút, hãy tiết lưu thật nhỏ từng chút qua van đồng hồ hoặc bộ khuếch tán lỏng (liquid charger) để tránh thuỷ kích hỏng block."
    ],
    "note": "Đặt bình gas lên cân điện tử để nạp đúng khối lượng ghi trên tem dàn nóng.",
    "tags": [
      "nạp gas",
      "nạp lỏng",
      "gas hỗn hợp",
      "cân gas"
    ]
  },
  {
    "id": "tip-gs-02",
    "category": "gas",
    "title": "Đọc đúng Dew (Sương) và Bubble (Sôi) cho gas trượt nhiệt",
    "summary": "Áp dụng chuẩn cho R407C, R448A, R449A, R454B, R417A, R422D, R438A...",
    "steps": [
      "Tính Quá nhiệt (Superheat) ở đường hút/dàn bay hơi → luôn tra nhiệt độ ĐIỂM SƯƠNG (Dew).",
      "Tính Quá lạnh (Subcooling) ở đường lỏng/dàn ngưng → luôn tra nhiệt độ ĐIỂM SÔI (Bubble).",
      "Vào Công cụ → Áp suất Gas trong app và bấm nút gạt Sương (Dew) / Sôi (Bubble) để đọc trực tiếp."
    ],
    "note": "Với gas có độ trượt lớn (~5–7°C như R407C, R448A), đọc nhầm đường Dew/Bubble sẽ lệch hẳn kết quả chuẩn đoán!",
    "tags": [
      "dew",
      "bubble",
      "superheat",
      "subcooling",
      "glide"
    ]
  },
  {
    "id": "tip-gs-03",
    "category": "gas",
    "title": "Hút chân không đạt chuẩn (< 500 micron)",
    "summary": "Không nên chỉ nhìn kim đồng hồ cơ về -30 inHg rồi vội khoá van.",
    "steps": [
      "Đảm bảo dây đồng hồ, rắc-co, phớt van đều kín; dầu bơm hút chân không còn sạch và đủ mức.",
      "Hút tối thiểu 15–30 phút (đường ống dài hoặc máy VRV/Multi hút lâu hơn); nếu có đồng hồ Micron điện tử, kéo về dưới 500 micron.",
      "Khoá van, tắt bơm và giữ kim/micron theo dõi 10–15 phút: kim nhích lên nhanh là hở; tăng nhẹ rồi dừng ngang khoảng 1000–1500 micron thường do còn ẩm."
    ],
    "note": "Dùng dầu bơm bị lẫn ẩm/bẩn sẽ không bao giờ hút sâu đạt chuẩn được.",
    "tags": [
      "hút chân không",
      "micron",
      "ẩm",
      "r32"
    ]
  },
  {
    "id": "tip-gs-04",
    "category": "gas",
    "title": "Mẹo đọc áp suất âm theo đơn vị inHg (chân không)",
    "summary": "Rất hữu ích khi nạp/kiểm tra R600a, R1234ze, R123 hoặc R134a ở nhiệt thấp.",
    "steps": [
      "Áp suất 0 PSI tương đương áp suất khí quyển; khi xuống dưới 0 PSI là vùng chân không (ký hiệu âm).",
      "Công thức quy đổi nhanh: 1 PSI ≈ 2.036 inHg (ví dụ -5 PSI ≈ 10.2 inHg chân không).",
      "Với tủ lạnh chạy R600a đang chạy ổn định, áp hút thường quanh vùng âm (-2 đến -8 PSI hay ~4–16 inHg chân không) tuỳ nhiệt độ tủ."
    ],
    "note": "Chú ý đồng hồ nạp gas cơ học phải ở kim chuẩn 0 trước khi nối vào hệ thống.",
    "tags": [
      "inHg",
      "áp âm",
      "chân không",
      "r600a"
    ]
  },
  {
    "id": "tip-gs-05",
    "category": "gas",
    "title": "Nhớ nhanh tương thích dầu máy nén khi nạp/chuyển đổi gas",
    "summary": "Trộn nhầm dầu MO và POE dễ gây bó kẹt block hoặc không hồi dầu.",
    "steps": [
      "Gas R22, R12, R502 cũ dùng dầu khoáng (MO). Khi retrofit nhanh sang R417A / R422D / R438A có thể giữ lại MO/AB tuỳ khuyến cáo hãng.",
      "Gas HFC/HFO (R32, R410A, R404A, R407C, R454B, R448A, R449A, R513A...) dùng dầu tổng hợp POE/PVE hút ẩm rất mạnh.",
      "Không mở nắp bình dầu POE lâu ngoài không khí ẩm; dùng xong đậy kín ngay."
    ],
    "note": "Một số máy R32 dùng PVE thay cho POE — luôn xem đúng loại dầu ghi trên tem máy nén.",
    "tags": [
      "dầu poe",
      "dầu khoáng",
      "retrofit",
      "hồi dầu"
    ]
  },
  {
    "id": "tip-gs-06",
    "category": "gas",
    "title": "Đo superheat và subcooling để nạp gas đúng lượng",
    "summary": "Áp suất đơn thuần dễ đánh lừa; độ quá nhiệt và quá lạnh cho biết trạng thái nạp thật.",
    "steps": [
      "Cho máy chạy ổn định, đo áp hút và áp đẩy, quy đổi sang nhiệt độ bão hoà theo đúng loại gas.",
      "Kẹp cảm biến nhiệt độ trên ống hút cách block khoảng 15–20 cm, bọc cách nhiệt điểm đo; superheat bằng nhiệt độ ống hút trừ nhiệt độ bão hoà phía hút.",
      "Đo nhiệt độ ống lỏng sau dàn ngưng; subcooling bằng nhiệt độ bão hoà phía đẩy trừ nhiệt độ ống lỏng.",
      "So với trị số hãng khuyến cáo: hệ van tiết lưu/EEV thường giữ superheat thấp và ổn định, nạp thừa thường làm subcooling tăng cao."
    ],
    "note": "Dàn bẩn, quạt yếu và tải nhiệt bất thường làm sai lệch kết quả; vệ sinh và ổn định tải trước khi chỉnh gas.",
    "tags": [
      "superheat",
      "subcooling",
      "nạp gas",
      "quá nhiệt"
    ]
  },
  {
    "id": "tip-gs-07",
    "category": "gas",
    "title": "Thử kín bằng nitơ an toàn, đúng quy trình",
    "summary": "Nitơ khô là khí thử kín chuẩn; dùng sai khí hoặc sai áp đều nguy hiểm.",
    "steps": [
      "Dùng bình nitơ có van giảm áp và đồng hồ, tăng áp từ từ theo từng nấc và theo dõi đồng hồ.",
      "Không vượt áp suất thử tối đa của thiết bị; với máy dân dụng thường thử quanh áp làm việc cao của loại gas theo tài liệu hãng.",
      "Giữ áp đủ lâu, quét xà phòng các mối nối và hiệu chỉnh thay đổi áp theo nhiệt độ môi trường.",
      "Xả nitơ qua van dịch vụ trước khi tháo đồng hồ, sau đó hút chân không kỹ trước khi nạp gas."
    ],
    "note": "Tuyệt đối không dùng oxy để thử kín hoặc thổi ống: oxy gặp dầu máy nén có thể gây nổ. Khí nén thường cũng mang ẩm vào hệ thống.",
    "tags": [
      "nitơ",
      "thử kín",
      "an toàn gas",
      "van giảm áp"
    ]
  },
  {
    "id": "tip-gs-08",
    "category": "gas",
    "title": "Mở hệ thống lạnh: thay phin, xử lý ẩm và axit",
    "summary": "Mỗi lần mở mạch gas là một lần đưa ẩm và bẩn vào; làm đúng ngay từ đầu rẻ hơn sửa lại.",
    "steps": [
      "Thu hồi gas đúng quy trình, bịt kín đầu ống ngay khi tháo để hạn chế ẩm xâm nhập.",
      "Thay phin lọc mới đúng chiều mũi tên dòng chảy, nhất là sau khi cháy block hoặc hệ thống từng nghẹt ẩm.",
      "Hàn ống có thổi nitơ nhẹ bên trong để tránh muội than oxy hoá làm nghẹt cáp/EEV.",
      "Hút chân không sâu, kiểm tra giữ chân không; nếu dầu có mùi khét hoặc test axit dương tính, xử lý theo quy trình của hãng."
    ],
    "note": "Đừng để hệ thống mở qua đêm không bịt kín: dầu POE hút ẩm rất mạnh và khó hút khô lại.",
    "tags": [
      "phin lọc",
      "ẩm hệ thống",
      "axit dầu",
      "hút chân không"
    ]
  },
  {
    "id": "tip-el-01",
    "category": "electric",
    "title": "Mẹo cấp nguồn thử board mạch an toàn qua bóng đèn nối tiếp",
    "summary": "Bảo vệ IC nguồn/IGBT/cầu chì không nổ banh khi board đang chập.",
    "steps": [
      "Mắc nối tiếp 1 bóng đèn sợi đốt (60W–100W / 220V) vào 1 dây nguồn trước khi cắm thử board vừa sửa.",
      "Nếu bóng đèn sáng rực rồi đứng yên → board còn chập nặng phía sau (cầu diode, tụ nguồn, IGBT, IC nguồn).",
      "Nếu bóng đèn loé sáng nhẹ khi tụ nạp rồi tắt hẳn (hoặc sáng mờ) → không chập nguồn chính, có thể đo tiếp các mức áp 5V / 12V / 15V."
    ],
    "note": "Chỉ áp dụng để thử nguồn chờ/board tháo rời; khi chạy tải nặng (block/sấy) phải bỏ bóng đèn nối tiếp.",
    "tags": [
      "bóng đèn nối tiếp",
      "thử board",
      "chập nguồn",
      "an toàn"
    ]
  },
  {
    "id": "tip-el-02",
    "category": "electric",
    "title": "Quy tắc an toàn xả tụ lọc nguồn DC 310V trên board Inverter",
    "summary": "Tụ lớn trên dàn nóng vẫn giữ áp cao gây giật nguy hiểm dù đã rút điện.",
    "steps": [
      "Sau khi ngắt CB/aptomat, chờ ít nhất 3–5 phút rồi dùng đồng hồ VOM thang DC đo trực tiếp trên 2 chân tụ lớn.",
      "Nếu vẫn còn điện áp > 20V DC, dùng điện trở xả (vài trăm Ω – vài kΩ / công suất 5W) hoặc bóng đèn sợi đốt chạm nhẹ 2 chân tụ đến khi về gần 0V.",
      "Không chập trực tiếp bằng đầu tua-vít vì tia lửa mạnh sẽ làm cháy chân mạch và nổ giảm tuổi thọ tụ."
    ],
    "note": "Nhắc lại thao tác đo lại về 0V DC trước khi dùng mỏ hàn hoặc chạm tay vào mặt sau board.",
    "tags": [
      "xả tụ",
      "310v",
      "inverter",
      "an toàn điện"
    ]
  },
  {
    "id": "tip-el-03",
    "category": "electric",
    "title": "Đo nhanh cầu diode và IGBT / IPM máy nén bị chập",
    "summary": "Khoanh vùng nhanh board dàn nóng bị nhảy CB mỗi khi khởi động.",
    "steps": [
      "Chuyển đồng hồ VOM về thang diode (Ω): đo 4 chân cầu diode (~, ~, +, -) xem có cặp nào lên 0Ω cả 2 chiều hay không.",
      "Đo từ cực P (+) và N (-) xuống từng chân U, V, W của module công suất IPM: các chiều thuận phải có sụt áp diode đều nhau (~0.4–0.6V); chiều ngược không thông.",
      "Nếu bất kỳ chân nào thông thẳng 0Ω hoặc lệch trị số rõ rệt → module IPM hoặc IGBT đã hỏng."
    ],
    "note": "Trước khi thay IPM mới, bắt buộc kiểm tra 3 điện trở shunt, mạch bảo vệ dòng và đo lại 3 cuộn dây block.",
    "tags": [
      "ipm",
      "igbt",
      "cầu diode",
      "nhảy cb"
    ]
  },
  {
    "id": "tip-el-04",
    "category": "electric",
    "title": "Cách test nhanh cảm biến NTC mà không cần tháo ra khỏi máy",
    "summary": "Loại trừ cảm biến tăng trị số (trôi giá trị) làm máy ngắt sớm/lạnh kém.",
    "steps": [
      "Rút giắc cảm biến khỏi board, đo điện trở ở nhiệt độ môi trường và so với bảng NTC trong mục Công cụ (ở 25°C thường là 5kΩ, 10kΩ, 15kΩ hoặc 20kΩ tuỳ hãng).",
      "Nắm tay giữ đầu đồng cảm biến cho ấm lên: điện trở phải giảm dần đều liên tục.",
      "Ngâm nhanh vào ly nước đá (~0°C): trị số phải tăng mượt về vùng chuẩn (ví dụ cảm biến 10kΩ@25°C sẽ lên ~32kΩ@0°C)."
    ],
    "note": "Cảm biến hay bị ẩm đọng nước gây \"trôi\" trị số dù vẫn còn thông mạch không đứt.",
    "tags": [
      "cảm biến ntc",
      "đầu dò",
      "kω",
      "trôi trị số"
    ]
  },
  {
    "id": "tip-el-05",
    "category": "electric",
    "title": "Phòng tránh cháy tiếp điểm rơ-le / cầu đấu dây nguồn",
    "summary": "Đầu cosse lỏng là nguyên nhân âm thầm gây sụt áp, chảy nhựa và báo lỗi.",
    "steps": [
      "Ưu tiên bấm đầu cosse chữ U/Y hoặc cosse pin đúng tiết diện dây, siết chặt vít terminal.",
      "Với máy lạnh công suất lớn (≥ 18.000 BTU), dùng aptomat (CB) riêng và kiểm tra dây nguồn không bị nóng khi chạy tải tối đa.",
      "Kiểm tra chân tiếp điểm rơ-le trên board có vết nám đen hoặc nứt mối hàn (cold solder) không — hàn lại/thay mới ngay."
    ],
    "note": "Sờ hoặc dùng súng bắn nhiệt quét cầu đấu sau 15 phút chạy tải sẽ phát hiện sớm điểm nóng bất thường.",
    "tags": [
      "tiếp điểm",
      "rơ le",
      "đầu cosse",
      "quá nhiệt"
    ]
  },
  {
    "id": "tip-el-06",
    "category": "electric",
    "title": "Chống ẩm & côn trùng bảo vệ board mạch ngoài trời",
    "summary": "Thằn lằn, kiến và ẩm muối biển là \"sát thủ\" số 1 của board dàn nóng.",
    "steps": [
      "Khi thay/sửa xong board dàn nóng, lắp lại đầy đủ các nút cao su che khe dây và băng kín lỗ đi ống xuyên tường.",
      "Có thể xịt phủ lớp keo bảo vệ board (conformal coating) mỏng tránh mặt tiếp xúc giắc cắm, nút nhấn, rơ-le và mắt cảm biến.",
      "Bỏ 1 túi hút ẩm nhỏ hoặc kẹp miếng phấn kiến/băng xốp bịt khe hở nhỏ dưới đáy hộp board."
    ],
    "note": "Không đổ keo kín lên thân IC công suất cần tản nhiệt hoặc tụ điện có rãnh thoát áp.",
    "tags": [
      "chống ẩm",
      "côn trùng",
      "thằn lằn",
      "bảo vệ board"
    ]
  },
  {
    "id": "tip-el-07",
    "category": "electric",
    "title": "Đo nhanh nguồn xung 5V/12V/15V trên board",
    "summary": "Khoanh vùng board mất nguồn thấp áp mà không cần tháo từng linh kiện.",
    "steps": [
      "Đo điện áp AC vào board và điện áp DC sau cầu diode/tụ lọc lớn, cẩn thận với điện áp DC cao.",
      "Đo các đường nguồn thấp áp tại giắc hoặc điểm test: 5V cho vi điều khiển, 12V/15V cho rơ-le và mạch lái tuỳ thiết kế.",
      "Nếu mất toàn bộ nguồn thấp áp, kiểm tra cầu chì, IC nguồn, biến áp xung, diode thứ cấp và tụ lọc thứ cấp.",
      "Nếu một đường nguồn bị kéo sụt, ngắt tải của đường đó để phân biệt chập tải hay hỏng nguồn."
    ],
    "note": "Mass phía sơ cấp nguồn xung không phải mass an toàn; đo sai điểm mass cho kết quả sai và nguy hiểm.",
    "tags": [
      "nguồn xung",
      "5v",
      "12v",
      "board mạch"
    ]
  },
  {
    "id": "tip-el-08",
    "category": "electric",
    "title": "Nhận biết tụ lọc khô, phồng và đo ESR",
    "summary": "Tụ lọc xuống cấp gây lỗi chập chờn: lúc chạy lúc không, reset ngẫu nhiên.",
    "steps": [
      "Quan sát đầu tụ phồng, rãnh thoát áp hở, chân tụ rỉ dịch hoặc vỏ tụ nóng bất thường.",
      "Tháo một chân tụ, đo điện dung so với trị số in trên vỏ; lệch xa là tụ đã hỏng.",
      "Có máy đo ESR thì so với tụ mới cùng trị số/điện áp: ESR cao gấp nhiều lần là tụ khô dù điện dung còn gần đúng.",
      "Thay tụ đúng điện dung, điện áp bằng hoặc cao hơn, chú ý cực tính và nhiệt độ làm việc 105°C cho board nóng."
    ],
    "note": "Xả điện tụ lớn trước khi đo/tháo; tụ lọc nguồn DC có thể giữ điện áp cao sau khi ngắt điện.",
    "tags": [
      "tụ lọc",
      "esr",
      "tụ phồng",
      "lỗi chập chờn"
    ]
  },
  {
    "id": "tip-el-09",
    "category": "electric",
    "title": "Đo cách điện motor/block bằng đồng hồ megaohm",
    "summary": "Phát hiện cuộn dây rò ra vỏ trước khi máy nhảy aptomat chống giật.",
    "steps": [
      "Ngắt điện hoàn toàn và tháo giắc motor/block khỏi board Inverter để điện áp thử không phá linh kiện điện tử.",
      "Chập các đầu cuộn dây lại với nhau, đo cách điện từ cuộn dây xuống vỏ sắt bằng thang megaohm theo điện áp thử phù hợp.",
      "Trị số cách điện rất thấp hoặc giảm dần khi đo là dấu hiệu ẩm, cháy cách điện hoặc dầu bẩn dẫn điện.",
      "Đo thêm điện trở cuộn dây và so sánh giữa các pha để loại trừ đứt/chập vòng dây."
    ],
    "note": "Không đo megaohm khi còn nối board Inverter; luôn xả điện tích sau khi đo cách điện.",
    "tags": [
      "cách điện",
      "megaohm",
      "rò điện",
      "motor"
    ]
  }
];
