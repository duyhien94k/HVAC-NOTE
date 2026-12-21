# Dữ liệu nguồn Excel (`data_excel/`)

Cây thư mục chuẩn được phân cấp theo **Thiết bị → Hãng → Loại máy → File mã lỗi**:

- `may_lanh/`, `may_giat/`, `tu_lanh/`:
  - Bên trong chia theo **thư mục từng hãng** (`daikin/`, `panasonic/`, `lg/`, `samsung/`, `electrolux/`, `hitachi/`, ...).
  - Trong mỗi hãng gồm các thư mục **loại máy** (`treo_tuong/`, `am_tran/`, `tu_dung/`, `vrv_vrf/`, `chiller/`, `cua_ngang/`, `cua_tren/`, `inverter_sbs/`, `tu_thuong/`, ...), mỗi loại máy chứa:
    - `ma_loi_chung.xlsx`: mã lỗi chung của hãng ở loại máy đó (không gắn model).
    - `<ten_model>.xlsx`: mã lỗi riêng cho từng dòng/model máy cụ thể (VD: `panasonic/am_tran/panasonic_cassette_f.xlsx`, `samsung/cua_ngang/samsung_addwash.xlsx`, `hitachi/inverter_sbs/hitachi_multidoor.xlsx`).
- `cam_bien/`:
  - `may_lanh/`, `tu_lanh/`, `bang_ntc/`: chứa `ma_loi_chung.xlsx` bảng tổng hợp thông số cảm biến theo hãng và bảng điện trở NTC.
- `remote/`:
  - Chia theo **thư mục hãng remote** (`chunghop/`, `qunda/`, `huayu/`, ...), không cần chia thư mục riêng theo từng hãng máy lạnh.
  - Mỗi hãng remote chứa file `ma_remote.xlsx` (hoặc `<ten_model_remote>.xlsx` nếu một hãng có nhiều dòng remote) gồm 2 sheet:
    - `ThongTin_Remote`: thông tin dòng remote và hướng dẫn nhập mã thủ công / dò tự động.
    - `BangMa`: bảng mã của tất cả hãng điều hòa áp dụng cho dòng remote đó (`brand`, `code`, `aliases`, `popular`, `tip`).
- `meo_hay/`: nguồn của mục **Mẹo hay** (`tipsData.js`), tách theo thiết bị/nhóm:
  - `danh_muc.xlsx` (sheet `DanhMuc`: `id`, `label`) — thứ tự dòng là thứ tự hiển thị; dòng `all` / `Tất cả` là mục lọc. Sửa `label`/thứ tự tại đây.
  - `may_lanh/meo_may_lanh.xlsx`, `tu_lanh/meo_tu_lanh.xlsx`, `may_giat/meo_may_giat.xlsx`, `gas_va_chan_khong/meo_gas.xlsx`, `dien_board/meo_dien_board.xlsx` — mỗi file 1 sheet `MeoHay` với cột `id`, `title`, `summary`, `steps`, `note`, `tags` (không có cột `category`, thư mục quyết định nhóm). Thứ tự dòng là thứ tự hiển thị trong nhóm. Cột `steps` ghi **mỗi bước trên một dòng** trong cùng một ô (Alt+Enter khi sửa bằng Excel); `tags` ngăn cách bằng dấu phẩy.
- `moi_chat/`: nguồn của **các loại gas/môi chất lạnh** và bảng PT (`HVAC_REFRIGERANTS` trong `toolsData.js`), tách theo nhóm thiết bị:
  - `may_lanh/moi_chat_may_lanh.xlsx` (gas điều hoà), `tu_lanh/moi_chat_tu_lanh.xlsx` (gas tủ lạnh), `kho_lanh_cong_nghiep/moi_chat_kho_lanh.xlsx` (gas kho lạnh/công nghiệp/retrofit).
  - Mỗi file gồm sheet `MoiChat`: `id`, `name`, `color`, `safety`, `gwp`, `glide`, `isBlend`, `chargeMode`, `suctionNormal`, `dischargeNormal`, `staticNormal`, `superheat`, `subcooling`, `oil` (không có cột `category`, thư mục quyết định nhóm) — thứ tự dòng là thứ tự hiển thị trong nhóm; `isBlend` ghi `TRUE` (gas hỗn hợp) hoặc `FALSE` (đơn chất).
  - Sheet `BangPT`: `id`, `temp`, `pt`, `ptBubble` — dạng dài, mỗi gas một dòng cho mỗi mốc nhiệt độ (°C), áp suất tính bằng PSI, chỉ chứa gas của chính file/nhóm đó. `pt` là áp bão hòa sương (Dew); `ptBubble` là áp sôi (Bubble), chỉ điền cho gas hỗn hợp (`isBlend=TRUE`), gas đơn chất để trống.
## Quy tắc khi thêm dữ liệu mới

1. Có thể tạo thêm thư mục hãng hoặc loại máy mới (VD: `may_lanh/daikin/ap_tran/`, `may_giat/hang_moi/cua_ngang/`, hoặc `remote/hang_remote_moi/ma_remote.xlsx`) hoặc file `<model>.xlsx` mới trong thư mục loại máy.
2. Khi nhập dòng mới trong Excel, các cột `id`, `group`, `brand`, `deviceType`, `systemType`, `machineType`, `model` có thể để trống — script sẽ tự suy ra từ đường dẫn thư mục, tên file hoặc sheet `ThongTin_Remote`.
3. Chạy đồng bộ để cập nhật dữ liệu vào ứng dụng:
   ```bash
   python3 scripts/excel_sync.py --build
   ```

4. Kiểm tra tính nhất quán của dữ liệu sau khi đồng bộ (trùng mã, thiếu trường, hãng chưa khai báo, lệch số lượng):
   ```bash
   python3 scripts/validate_data.py
   ```
   Cùng một mã lỗi trong cùng hãng/loại máy chỉ được lặp lại khi gắn với dòng model khác nhau (file `<ten_model>.xlsx` riêng); mã chung nằm ở `ma_loi_chung.xlsx`.
5. **Thêm mẹo hay mới:** mở đúng file của thiết bị (VD: mẹo điều hoà mở `meo_hay/may_lanh/meo_may_lanh.xlsx`), thêm một dòng vào sheet `MeoHay` với `id` duy nhất (VD: `tip-ac-13`), điền `title` và `steps` (mỗi bước một dòng trong ô). Muốn đổi tên/thứ tự nhóm thì sửa `meo_hay/danh_muc.xlsx`.
6. **Thêm gas mới:** mở đúng file của nhóm thiết bị (VD: gas điều hoà mở `moi_chat/may_lanh/moi_chat_may_lanh.xlsx`), thêm một dòng vào sheet `MoiChat` (`id` duy nhất, VD: `R454C`), rồi thêm các dòng bảng PT tương ứng vào sheet `BangPT` của **cùng file đó** (cùng `id`, mỗi mốc nhiệt một dòng; gas hỗn hợp điền thêm `ptBubble`). Không trùng cặp (`id`, `temp`) và `BangPT` không được chứa gas của nhóm/file khác.
7. Sau khi sửa Excel, luôn chạy cả hai lệnh ở mục 3–4 (`--build` rồi `validate_data.py`). Nếu dữ liệu Excel sai (trùng `id`, thiếu file nhóm, còn file cũ `meo_hay.xlsx`/`moi_chat.xlsx` một-file, thiếu `title`/`steps`, PT không phải số...), lệnh `--build` sẽ dừng và báo rõ sheet/dòng bị lỗi, không sinh JS dở dang. Không sửa trực tiếp `tipsData.js` hay block `HVAC_REFRIGERANTS` trong `toolsData.js` vì chúng được sinh lại từ Excel.
