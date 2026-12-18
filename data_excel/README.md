# Dữ liệu nguồn Excel (`data_excel/`)

Cây thư mục chuẩn được phân cấp theo **Thiết bị → Hãng → Loại máy → File mã lỗi**:

- `may_lanh/`, `may_giat/`, `tu_lanh/`:
  - Bên trong chia theo **thư mục từng hãng** (`daikin/`, `panasonic/`, `lg/`, `samsung/`, `electrolux/`, `hitachi/`, ...).
  - Trong mỗi hãng gồm các thư mục **loại máy** (`treo_tuong/`, `am_tran/`, `tu_dung/`, `vrv_vrf/`, `chiller/`, `cua_ngang/`, `cua_tren/`, `inverter_sbs/`, `tu_thuong/`, ...), mỗi loại máy chứa:
    - `ma_loi_chung.xlsx`: mã lỗi chung của hãng ở loại máy đó (không gắn model).
    - `<ten_model>.xlsx`: mã lỗi riêng cho từng dòng/model máy cụ thể (VD: `panasonic/am_tran/panasonic_cassette_f.xlsx`, `samsung/cua_ngang/samsung_addwash.xlsx`, `hitachi/inverter_sbs/hitachi_multidoor.xlsx`).
- `cam_bien/`:
  - `may_lanh/`, `tu_lanh/`, `bang_ntc/`: chứa `ma_loi_chung.xlsx` bảng tổng hợp thông số cảm biến theo hãng và bảng điện trở NTC.

## Quy tắc khi thêm dữ liệu mới

1. Có thể tạo thêm thư mục hãng hoặc loại máy mới (VD: `may_lanh/daikin/ap_tran/` hoặc `may_giat/hang_moi/cua_ngang/`) hoặc file `<model>.xlsx` mới trong thư mục loại máy.
2. Khi nhập dòng mới trong Excel, các cột `id`, `group`, `brand`, `deviceType`, `systemType`, `machineType`, `model` có thể để trống — script sẽ tự suy ra từ đường dẫn thư mục và tên file.
3. Chạy đồng bộ để cập nhật dữ liệu vào ứng dụng:
   ```bash
   python3 scripts/excel_sync.py --build
   ```
