# SCADA C# WinForms

## Cập nhật 01/12/2026: kế hoạch hai chế độ

PCN có **Chọn thùng trước** và **Nhận thùng phát sinh** cho ép màng in/combo 5. Sau khi build lại WinForms, dùng nút **Tải KH ép màng / Combo 5**, chọn đúng kế hoạch có nhãn công đoạn, quét ID thùng rồi Enter. Kế hoạch phát sinh xem tồn mới nhất và xác nhận nhận/xuất ngay; nếu còn ngày cũ phải ghi lý do, vượt số lượng dự kiến được tiếp tục sau cảnh báo.

Ghi kết quả bằng lựa chọn **Vỉ / Combo 5**. Combo hỏi số thùng thành phẩm (không quy đổi ngầm từ vỉ); dữ liệu lưu riêng trong `KetQuaSanXuatTheoKeHoach`. Ép màng in vẫn ghi sheet `EpMangIn` và có nhật ký kết quả theo kế hoạch. Kế hoạch chọn trước ép màng in giữ luồng xuất công nhân hiện tại. Đóng kế hoạch phát sinh ở PCN sau khi đã ghi kết quả các thùng đã nhận.

Nguồn đã kiểm tra biên dịch và kiểm thử logic; chưa vận hành thử máy quét, PLC hoặc máy in thật. Không đưa token API thật hay các bản sao khôi phục riêng trên máy vào Git.

Mốc sao lưu mã nguồn ngày 26/11/2026, sau khi sửa lỗi trùng `InitializeComponent()`
và thêm chọn kế hoạch ép màng in, kiểm tra thùng đã xuất trước khi lưu.

## Mở dự án

- Mở `CanScadaVienTreoBC.sln` bằng Visual Studio, cài .NET Framework 4.6.1 targeting pack.
- Restore NuGet packages theo `CanScadaVienTreoBC/packages.config`.
- Cài Mitsubishi MX Component để cung cấp COM `ActUtlTypeLib` cho chức năng PLC.
- Chỉnh giao diện bằng Designer của `FrmScadaMain.cs`. File
  `FrmScadaMain.EpMangInPlans.cs` là mã partial, không mở như một form riêng.

## Cấu hình khi phục hồi từ Git

Bản Git không chứa token API thật, khóa ký `.pfx`, file `.user`, `bin`, `obj`
hoặc package đã tải. Trong `GoogleSheetApiService.cs`, thay
`CONFIGURE_READ_TOKEN` và `CONFIGURE_WRITE_TOKEN` bằng cấu hình riêng của máy.
Không commit các giá trị thật lên GitHub.

Kết nối SQL Server hiện tại nằm trong ba service `SqlDataService`,
`SqlSyncService`, `ChiTietCanBatchService`; chỉnh theo máy được cài đặt.
Dự án chưa chuyển sang MySQL.

Nếu build yêu cầu khóa ClickOnce, dùng khóa gốc được lưu riêng trên máy hoặc
build kiểm tra với `/p:SignManifests=false`. Không đưa khóa ký lên GitHub.

## Apps Script đi kèm

`outputs/LuuCanBatch_V2_deploy` chứa bản nhiều file tương ứng API ghi dữ liệu.
Giữ nguyên các module riêng; không gộp tất cả vào `Code.js` nếu các module vẫn
còn trong Apps Script, để tránh khai báo trùng. `CONFIGURE_API_TOKEN` là chỗ
điền token riêng trước khi triển khai; phải khớp token ghi của C#.
File `.clasp.json` không được đưa vào Git: cần trỏ đúng dự án trước khi push.
Không chạy triển khai chỉ để phục hồi mã C#.

## Bản sao local nguyên gốc

Máy làm việc giữ bản sao mã nguồn và cấu hình riêng tại:
`backups/SCADA_CSharp_20261126_094818` trong thư mục solution gốc.
Bản này có token và khóa ký gốc, chỉ lưu local. `SHA256.json` ghi mã kiểm tra
tính toàn vẹn của từng file. Giữ thư mục này riêng tư.

Đã kiểm tra biên dịch toàn bộ C# và các kiểm thử logic kế hoạch ép màng in.
Chưa kiểm tra build bộ cài hoặc toàn bộ chức năng trên thiết bị thật tại mốc này.
