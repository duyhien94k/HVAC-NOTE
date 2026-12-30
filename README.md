# Sổ Tay HVAC

Ứng dụng tra cứu mã lỗi **Điều hoà, Máy giặt, Tủ lạnh**, nháy đèn board mạch và công cụ kỹ thuật viên điện lạnh **100% Offline** (hỗ trợ **Android APK** & **PWA Offline cho iOS / Android / Web**).

**Phiên bản hiện tại: v2.0.43** (versionCode 153). Số phiên bản được tự động suy ra từ lịch sử git khi build (xem mục *Phiên bản & phát hành*), nên bản phát hành tiếp theo sẽ tự tăng.

## ✨ Tính năng chính

- **Tra cứu mã lỗi**: điều hoà (dân dụng, công nghiệp, mã mở rộng), máy giặt, tủ lạnh, nháy đèn board mạch; kèm hãng, cảm biến/đầu dò, bảng NTC, mã remote, mẹo hay, môi chất và công cụ Gas/BTU.
- **Công việc / khách hàng**: quản lý công việc, lịch 7 ngày, nhắc việc và nhắc bảo hành, thông tin khách hàng.
- **Báo giá**: lập và lưu báo giá, khách hàng ký tên.
- **Sao lưu / phục hồi (backup)**: xuất/nhập dữ liệu bằng **mã QR** (quét QR khi đổi máy) hoặc **file JSON**. Có tuỳ chọn **mã hoá bằng mật khẩu** (AES-GCM, định dạng `HVACENC1:`) khi xuất; bản sao lưu không mã hoá là văn bản thuần chứa dữ liệu công việc/khách hàng nên phải giữ ở nơi an toàn và app sẽ cảnh báo trước khi xuất. Quên mật khẩu mã hoá thì không khôi phục được bản sao lưu đó.
- **Cập nhật OTA**: bản APK kiểm tra bản web mới trên GitHub Pages, tải gói `ota-www.zip` và **bắt buộc kiểm tra SHA-256** trước khi áp dụng; bản quá cũ (trước v2.0.27) cần cài APK mới trước.
- Giao diện Deep Navy Tối / Ice White Sáng, hỗ trợ chế độ **Tự động theo hệ thống**.

## 🌐 Link dùng trực tiếp & cài đặt Offline (PWA)

- **Link ứng dụng PWA:** **https://duyhien94k.github.io/HVAC-NOTE/**

> Mở link lần đầu khi có mạng để hệ thống tự lưu toàn bộ dữ liệu (mã lỗi, bảng đầu dò, công cụ Gas/BTU) vào bộ nhớ đệm. Sau đó ứng dụng hoạt động **100% Offline** không cần Internet.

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
3. (Tuỳ chọn, khuyến nghị) Tải kèm **`SHA256SUMS`** và kiểm tra file APK không bị sửa/hỏng khi tải:

   ```bash
   sha256sum -c SHA256SUMS
   ```

4. Mở file `.apk` vừa tải và chọn **Cài đặt** (hỗ trợ **Android 7.0** trở lên; bật *"Cho phép cài đặt từ nguồn này"* nếu máy hỏi lần đầu).

## 📂 Dữ liệu công khai (`public_data/`)

Nguồn dữ liệu chính nằm trực tiếp trong `app/src/main/assets/www/data/*.js`. Để mọi người dễ tải về sử dụng/tra cứu ngoài app, dự án xuất sẵn bộ dữ liệu công khai dạng JSON tại:

- **`public_data/hvac_note_data.json`** — Toàn bộ dữ liệu dạng JSON chuẩn (mã lỗi, hãng, cảm biến, bảng NTC, remote, mẹo hay, môi chất).

Link tải trực tiếp (sau khi deploy PWA):
- https://duyhien94k.github.io/HVAC-NOTE/public_data/hvac_note_data.json

Tái xuất dữ liệu công khai bất kỳ lúc nào (không cần cài thư viện ngoài):

```bash
python3 scripts/export_public_data.py --out public_data
```

## 🧱 Cấu trúc dự án

- `app/src/main/assets/www/` — Toàn bộ giao diện + dữ liệu (HTML/CSS/JS) dùng chung cho APK và PWA, gồm `manifest.webmanifest`, `sw.js`, `icons/`.
- `app/src/main/java/` — Lớp vỏ Android (WebView, OTA có kiểm tra SHA-256).
- `scripts/` — Script build/phát hành bằng Python (chỉ dùng thư viện chuẩn):
  - `resolve_version.py` — nguồn chuẩn duy nhất cho số phiên bản (APK + PWA + local).
  - `build_common.py` — bước dùng chung cho `build_apk.sh` và các workflow: vá version vào manifest, chèn `classes.dex`, tạo `SHA256SUMS`, kiểm tra giới hạn kích thước, ghi commit SHA vào release notes.
  - `generate_version.py` — sinh `version.js`/`version.json` + gói OTA `ota-www.zip` kèm `otaSha256`.
  - `validate_data.py`, `generate_icons.py`, `export_public_data.py`, `sign_apk_v2.py`.
- `.github/workflows/ci.yml` — Kiểm tra dữ liệu, cú pháp JS/Python, unit test, giới hạn kích thước `www/`.
- `.github/workflows/build-apk.yml` — Đóng gói, ký và phát hành APK lên GitHub Releases.
- `.github/workflows/deploy-pwa.yml` — Cập nhật PWA + gói OTA + `public_data/` lên GitHub Pages.

> **Về Gradle:** `settings.gradle` và `app/build.gradle` chỉ là cấu hình tham khảo cho Android Studio; dự án **không có `gradlew`** và Gradle **không phải đường build chính**. Đường build chuẩn là `build_apk.sh` (local) / `build-apk.yml` (CI) dùng trực tiếp `aapt2` + `javac` + `d8` + `zipalign` + `scripts/sign_apk_v2.py`. Số version ghi trong `app/build.gradle`/`AndroidManifest.xml` chỉ là giá trị gốc (major.minor), không phải bản phát hành hiện tại — đừng dựa vào đó.

## 🛠️ Build APK local

Yêu cầu: JDK 17, Android SDK (platform 35 + build-tools 35.0.0, đặt `ANDROID_HOME` hoặc `ANDROID_SDK_ROOT`), Python 3, và **checkout git đầy đủ** (không phải shallow clone — xem dưới).

```bash
git clone https://github.com/duyhien94k/HVAC-NOTE.git
cd HVAC-NOTE
bash build_apk.sh
```

Script kiểm tra dữ liệu JS, tạo icon, suy ra phiên bản, biên dịch + ký APK (Signature Scheme v2) ra `dist/SoTayHVAC-v<version>.apk` kèm `dist/SHA256SUMS`, đồng thời kiểm tra giới hạn kích thước APK.

Khoá ký local đọc từ `keystore/hvac_release_rsa2048.json`. Nếu file này không tồn tại, script sẽ **tạo khoá mới chỉ để test local** — APK đó khác chữ ký, **không cài đè/cập nhật được** bản đã phát hành. Muốn build bản phát hành thật phải dùng đúng khoá hiện có (xem mục khoá ký bên dưới).

Chạy test:

```bash
python3 -m unittest discover -s tests -v
```

## 🚀 Phiên bản & phát hành (CI)

Cả APK và PWA dùng chung một số phiên bản cho cùng một commit, do `scripts/resolve_version.py` suy ra:

```
patch       = 9 + số commit
versionName = <major.minor trong AndroidManifest>.<patch>
versionCode = 110 + patch
```

Ví dụ commit hiện tại (34 commit) cho **v2.0.43 / code 153**. Dòng `Release: vX.Y.Z` trong commit mới nhất, hoặc nhập tay `version_name` khi chạy workflow thủ công, sẽ đổi `versionName` nhưng `versionCode` vẫn tăng theo số commit.

> ⚠️ **Không build từ shallow clone.** Vì `versionCode` suy từ số commit, checkout nông (`--depth 1`, `fetch-depth` mặc định của một số CI) sẽ cho code **thấp hơn** bản đã phát hành: Android từ chối cài (downgrade) và OTA không kích hoạt. `resolve_version.py` vì vậy **dừng ngay** khi phát hiện shallow clone — kể cả khi đã truyền `--input-version`, vì cờ đó chỉ đổi tên bản, không đổi code. Cách sửa: `git fetch --unshallow` (local) hoặc `fetch-depth: 0` (GitHub Actions; cả ba workflow của dự án đều đã đặt sẵn). Trường hợp bất khả kháng và bạn **chắc chắn** biết `versionCode` tiếp theo lớn hơn bản đã phát hành, có thể truyền đủ ba cờ `--allow-shallow --input-version X.Y.Z --input-code N`; người gọi tự chịu trách nhiệm về `N`.

Quy trình phát hành thông thường chỉ là **push lên `main`** (hoặc bấm **Run workflow**):

1. `ci.yml` kiểm tra dữ liệu/cú pháp/test/kích thước `www/`.
2. `build-apk.yml` build + ký APK bằng khoá trong secret `HVAC_KEYSTORE_JSON`, kiểm tra kích thước, tạo `SHA256SUMS`, rồi tạo/cập nhật GitHub Release `v<version>` gồm APK + `SHA256SUMS`; release notes ghi rõ **commit SHA** đã build. Chỉ giữ 10 release gần nhất (tag vẫn giữ để rollback).
3. `deploy-pwa.yml` sinh gói OTA `ota-www.zip` (kèm `otaSha256` trong `version.json` để app tự kiểm tra), kiểm tra kích thước OTA, xuất `SHA256SUMS` của gói OTA lên Pages (https://duyhien94k.github.io/HVAC-NOTE/SHA256SUMS) và deploy PWA.

Giới hạn kích thước tuyệt đối (cảnh báo khi vượt 80%, **fail** khi vượt ngưỡng; định nghĩa tại `scripts/build_common.py`): APK ≤ 10 MiB, gói OTA ≤ 5 MiB, thư mục `www/` ≤ 12 MiB. Hiện tại `www/` khoảng 4,4 MB và gói OTA khoảng 1,2 MiB, nên ngưỡng có biên rộng cho dữ liệu tăng trưởng nhưng vẫn chặn được việc lỡ đóng gói file lớn.

## 🔑 Khoá ký APK — sao lưu bắt buộc

> ⚠️ **Mất khoá ký = mất đường cập nhật.** Android chỉ cho cài đè khi APK mới ký bằng **cùng khoá** với bản đang cài. Nếu mất khoá hiện tại, người dùng sẽ phải gỡ app cũ (mất dữ liệu công việc/khách hàng chưa sao lưu) mới cài được bản ký khoá mới.

- Khoá phát hành nằm trong GitHub Actions secret **`HVAC_KEYSTORE_JSON`** (nội dung JSON của `keystore/hvac_release_rsa2048.json`). CI **từ chối build** nếu secret thiếu/sai định dạng, thay vì âm thầm tạo khoá mới.
- **Sao lưu khoá ở ít nhất 2 nơi độc lập** ngoài GitHub (ví dụ: trình quản lý mật khẩu + ổ cứng/USB mã hoá cất riêng), và kiểm tra định kỳ rằng bản sao lưu còn đọc được. GitHub secret không xem lại được sau khi lưu, nên nó **không** tính là bản sao lưu.
- **Không đổi khoá đột ngột.** Chỉ cân nhắc đổi khoá khi có kế hoạch chuyển đổi rõ ràng và thông báo trước cho người dùng (họ sẽ phải sao lưu dữ liệu rồi cài lại từ đầu); tuyệt đối không tạo khoá mới chỉ vì build local thiếu file khoá.
- Không commit file khoá vào repo (`keystore/*.json` đã nằm trong `.gitignore`) và không chia sẻ khoá qua kênh không an toàn.

## 📄 Giấy phép (License)

Dự án này được phát hành theo giấy phép **GNU General Public License v3.0 (GPLv3)** — xem chi tiết tại tệp [LICENSE](LICENSE).
