# Backup V2_SCADA_VTBC

Project độc lập, tài khoản chạy: **dmg.cokhi01@gmail.com**.

Project đã tải code: https://script.google.com/d/1jF4oZgktB2Oo35Zj06cSeOPQRJMfX1E6s5ReQ7fNbDkOVDpFNocM2P_B/edit

Trạng thái bàn giao: code đã tải lên; **chưa có bản backup thật hoặc trigger đang chạy**. Cần tài khoản backup cấp quyền và chạy cài đặt. OAuth hiện tại không cho công cụ sửa quyền chia sẻ nguồn/project, nên cần chủ tài khoản chia sẻ thủ công.

## Kích hoạt

1. Chia sẻ file nguồn `1yFlCpC6JzLRmv9hukNw05vYpeYmkhXRcPC-0nCNOjAQ` cho tài khoản backup. Quyền đọc có cho phép sao chép là đủ.
2. Chủ project chia sẻ quyền sửa project cho tài khoản backup. Đăng nhập tài khoản backup, tạo bản sao project trong Google Drive để tài khoản backup sở hữu bản sao. Hoặc tạo project mới bằng tài khoản backup rồi dán nội dung `Code.js` và `appsscript.json`. Không chỉ dùng project vẫn thuộc tài khoản nguồn nếu muốn độc lập khi mất tài khoản nguồn.
3. Mở project bằng tài khoản backup, chạy `caiDatBackupHangNgay`, chấp nhận quyền Google. Hàm tạo bản backup đầu tiên rồi cài lịch tự động.
4. Nhật ký chạy sẽ có link bản sao và thư mục `BACKUP_V2_SCADA_VTBC`. Chạy `xemTrangThaiBackup` để kiểm tra lại.

## Cách hoạt động

- Chạy hàng ngày trong khung 0–1h, múi giờ Việt Nam. Google không đảm bảo chính xác 00:00.
- Sao chép nguyên file, giữ các sheet (kể cả sheet ẩn), dữ liệu, công thức và định dạng. Không thay đổi nguồn.
- Một bản mỗi ngày tên `V2_SCADA_VTBC_BACKUP_yyyy-MM-dd`; chạy lại cùng ngày sẽ dùng bản đã có. Không ghi đè, không tự xóa bản cũ.
- Tài khoản backup tạo và sở hữu thư mục cùng các bản sao trong Drive của mình. Không tự chia sẻ bản sao công khai.
- Nếu nguồn mất quyền truy cập hoặc backup hết dung lượng/quota, lần chạy báo lỗi trong Executions; các bản cũ giữ nguyên.
- Ảnh/tệp Drive nằm ngoài spreadsheet, dữ liệu từ liên kết ngoài/IMPORTRANGE, lịch sử phiên bản và quyền chia sẻ nguồn không phải bản sao lưu độc lập của các tài nguyên đó. Project này sao lưu file Sheets, không sao lưu toàn bộ Drive.
- Khôi phục: mở bản theo ngày, kiểm tra dữ liệu, rồi dùng bản sao làm nguồn khôi phục. App sản xuất dùng ID nguồn cũ nên cần cập nhật cấu hình hoặc khôi phục dữ liệu về nguồn khi cần.

Không cần triển khai web app hay tạo trigger định kỳ ngắn hơn. Không cài lịch bằng tài khoản nguồn.
