# Sổ Tay HVAC

Ứng dụng tra cứu mã lỗi **Điều hoà, Máy giặt, Tủ lạnh**, nháy đèn board mạch và công cụ kỹ thuật viên điện lạnh **100% Offline** (hỗ trợ **Android APK** & **PWA Offline cho iOS / Android / Web**).

## 🌐 Link dùng trực tiếp & cài đặt Offline (PWA)

- **Link ứng dụng PWA:** **https://duyhien94k.github.io/HVAC-NOTE/**

> Mở link lần đầu khi có mạng để hệ thống tự lưu toàn bộ dữ liệu (2.701 mã lỗi thực, bảng đầu dò, công cụ Gas/BTU) vào bộ nhớ đệm. Sau đó ứng dụng hoạt động **100% Offline** không cần Internet.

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

## 📂 Dữ liệu công khai (`public_data/`)

Nguồn dữ liệu chính nằm trực tiếp trong `app/src/main/assets/www/data/*.js`. Để mọi người dễ tải về sử dụng/tra cứu ngoài app, dự án xuất sẵn bộ dữ liệu công khai dạng JSON tại:

- **`public_data/hvac_note_data.json`** — Toàn bộ dữ liệu dạng JSON chuẩn (mã lỗi, hãng, cảm biến, bảng NTC, remote, mẹo hay, môi chất).

Link tải trực tiếp (sau khi deploy PWA):
- https://duyhien94k.github.io/HVAC-NOTE/public_data/hvac_note_data.json

Tái xuất dữ liệu công khai bất kỳ lúc nào (không cần cài thư viện ngoài):

```bash
python3 scripts/export_public_data.py --out public_data
```

- `app/src/main/assets/www/` — Giao diện Tra Cứu Mã Lỗi (Deep Navy Tối / Ice White Sáng, hỗ trợ chế độ **Tự động theo hệ thống**) & Offline PWA (`manifest.webmanifest`, `sw.js`, `icons/`).
- `.github/workflows/build-apk.yml` — Workflow GitHub Actions kiểm tra dữ liệu JS, đóng gói & ký APK khi bấm **Run workflow** hoặc push thay đổi.
- `.github/workflows/deploy-pwa.yml` — Workflow tự động cập nhật PWA Offline & xuất kèm `public_data/` lên GitHub Pages.

## 🛠️ Đóng gói APK trên máy Android (local)

```bash
bash build_apk.sh
```

Script tự động kiểm tra dữ liệu JS, tạo icon Android + PWA, biên dịch APK và ký v2 ra thư mục `dist/`.

## 📄 Giấy phép (License)

Dự án này được phát hành theo giấy phép **GNU General Public License v3.0 (GPLv3)** — xem chi tiết tại tệp [LICENSE](LICENSE).


