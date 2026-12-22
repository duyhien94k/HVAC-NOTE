# Sổ Tay HVAC

Ứng dụng tra cứu mã lỗi **Điều hoà, Máy giặt, Tủ lạnh**, nháy đèn board mạch và công cụ kỹ thuật viên điện lạnh **100% Offline** (hỗ trợ **Android APK** & **PWA Offline cho iOS / Android / Web**).

## 🌐 Link dùng trực tiếp & cài đặt Offline (PWA)

- **Link ứng dụng PWA:** **https://duyhien94k.github.io/HVAC-NOTE/**

> Mở link lần đầu khi có mạng để hệ thống tự lưu toàn bộ dữ liệu (1.176 mã lỗi, bảng đầu dò, công cụ Gas/BTU) vào bộ nhớ đệm. Sau đó ứng dụng hoạt động **100% Offline** không cần Internet.

### 📱 Hướng dẫn thêm vào màn hình chính trên iOS (iPhone / iPad)
1. Mở **Safari** và truy cập: `https://duyhien94k.github.io/HVAC-NOTE/`
2. Nhấn biểu tượng **Chia sẻ (Share)** — hình ô vuông có mũi tên hướng lên ở thanh dưới cùng.
3. Kéo xuống và chọn **Thêm vào Màn hình chính (Add to Home Screen)**.
4. Nhấn **Thêm (Add)** ở góc trên bên phải.
5. Mở app từ icon **Sổ Tay HVAC** ngoài màn hình chính (chạy toàn màn hình, dùng offline).

### 🤖 Hướng dẫn thêm vào màn hình chính trên Android
**Cách 1 — Cài bản PWA Offline qua trình duyệt:**
1. Mở **Chrome** (hoặc Edge / Cốc Cốc / Samsung Internet) và truy cập: `https://duyhien94k.github.io/HVAC-NOTE/`
2. Nhấn biểu tượng **⋮ (Menu 3 chấm)** ở góc trên bên phải.
3. Chọn **Cài đặt ứng dụng (Install app)** hoặc **Thêm vào màn hình chính (Add to Home screen)**.
4. Nhấn **Cài đặt / Thêm** để tạo shortcut chạy như app độc lập và dùng offline.

**Cách 2 — Tải trực tiếp file cài đặt `.apk` cho Android:**
1. Truy cập trang phát hành công khai: **https://github.com/duyhien94k/HVAC-NOTE/releases/latest**
2. Bấm vào tệp **`SoTayHVAC-v*.apk`** trong mục **Assets** để tải về.
3. Mở file `.apk` vừa tải và chọn **Cài đặt** (hỗ trợ **Android 7.0** trở lên; bật *"Cho phép cài đặt từ nguồn này"* nếu máy hỏi lần đầu).

## 📂 Cấu trúc dữ liệu nguồn Excel (`data_excel/`)

Dữ liệu nguồn được tổ chức theo cây thư mục **Thiết bị → Hãng → Loại máy → Mã lỗi chung / Model riêng**:

```text
data_excel/
├── may_lanh/
│   └── <hang>/ (daikin/, panasonic/, mitsubishi/, lg/, samsung/, toshiba/, ...)
│       ├── treo_tuong/   (ma_loi_chung.xlsx + model riêng: reetech_rtv_b.xlsx, mitsubishi_heavy.xlsx...)
│       ├── am_tran/      (ma_loi_chung.xlsx + model riêng: panasonic_cassette_f.xlsx, mitsubishi_mr_slim.xlsx...)
│       ├── tu_dung/      (nagakawa_tu_dung.xlsx...)
│       ├── vrv_vrf/      (daikin_vrv.xlsx, samsung_dvm.xlsx...)
│       └── chiller/      (carrier_30xa_30xw.xlsx, trane_ch530.xlsx...)
├── may_giat/
│   └── <hang>/ (electrolux/, lg/, samsung/, panasonic/, aqua/, ...)
│       ├── cua_ngang/    (ma_loi_chung.xlsx + samsung_addwash.xlsx, samsung_mach_shunt.xlsx...)
│       └── cua_tren/     (ma_loi_chung.xlsx + lg_cua_tren_doi_cu.xlsx...)
├── tu_lanh/
│   └── <hang>/ (panasonic/, hitachi/, samsung/, toshiba/, lg/, ...)
│       └── inverter_sbs/ (ma_loi_chung.xlsx + hitachi_multidoor.xlsx...)
├── cam_bien/
│   ├── may_lanh/     (ma_loi_chung.xlsx - trị số đầu dò Điều hoà)
│   ├── tu_lanh/      (ma_loi_chung.xlsx - trị số đầu dò Tủ lạnh)
│   └── bang_ntc/     (ma_loi_chung.xlsx - bảng điện trở NTC -15°C → 50°C)
└── remote/
    └── <hang_remote>/ (chunghop/, qunda/, huayu/, ...)
        └── ma_remote.xlsx (2 sheet: ThongTin_Remote & BangMa tất cả hãng điều hòa)
```

- `scripts/excel_sync.py` — Công cụ đồng bộ 2 chiều cây thư mục Excel ↔ JS (không cần cài thêm thư viện ngoài):
  - `python3 scripts/excel_sync.py --build`: Tự động quét toàn bộ cây thư mục `data_excel/` (kể cả loại máy, file model hoặc hãng remote mới thêm) để sinh `app/src/main/assets/www/data/*.js` và `taxonomy.js`.
  - `python3 scripts/excel_sync.py --export`: Xuất ngược từ các file JS ra cây thư mục Excel trong `data_excel/`.
- `app/src/main/assets/www/` — Giao diện Tra Cứu Mã Lỗi (Deep Navy Tối / Ice White Sáng, hỗ trợ chế độ **Tự động theo hệ thống**) & Offline PWA (`manifest.webmanifest`, `sw.js`, `icons/`).
- `.github/workflows/build-apk.yml` — Workflow GitHub Actions tự động đọc dữ liệu từ cây thư mục `data_excel/`, đóng gói & ký APK khi bấm **Run workflow** hoặc push thay đổi.
- `.github/workflows/deploy-pwa.yml` — Workflow tự động cập nhật & triển khai bản PWA Offline lên GitHub Pages.

## 🛠️ Đóng gói APK trên máy Android (local)

```bash
bash build_apk.sh
```

Script tự động đồng bộ từ cây thư mục `data_excel/`, tạo icon Android + PWA, biên dịch APK và ký v2 ra thư mục `dist/`.

## 📄 Giấy phép (License)

Dự án này được phát hành theo giấy phép **GNU General Public License v3.0 (GPLv3)** — xem chi tiết tại tệp [LICENSE](LICENSE).


