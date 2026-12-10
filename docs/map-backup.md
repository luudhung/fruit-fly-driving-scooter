# Giữ bản đồ cũ và khôi phục bản sao

**Không xóa, ghi đè hoặc thay thế bản đồ cũ khi phát triển hay triển khai bản đồ GTA.** Giữ thành phố cũ và bản đồ mới độc lập; mọi lần thử khôi phục phải dùng một thư mục mới. Không sửa các tệp bên trong bản sao gốc.

## Bản sao độc lập trên SSD

Đường dẫn chính xác:

```text
/Volumes/SSD OUTSIDE/Codex/fruit-fly-driving-scooter-backups/city-before-gta-2026-12-08
```

Mã nguồn thành phố cũ (Map 50) ở commit `6e64030944cfb475931fc19ac4f9940cdd8ee54b`. Bản sao gồm `source/`, archive mã nguồn, Git bundle có lịch sử đầy đủ, `runtime/public/`, `runtime/dist/` và các bản lưu cục bộ trong `saved-city/`. Nguồn và ngoại lệ được ghi trong `BACKUP-INFO.json`; hướng dẫn chi tiết nằm trong `KHOI-PHUC-THANH-PHO-CU.md` tại thư mục trên.

Kiểm tra lại ngày 09/12/2026: **979/979** mục SHA256 hợp lệ; không thiếu tệp, không có tệp ngoài manifest (ngoại trừ chính manifest), không có symlink. Tổng cộng **980 tệp, 1.929.955.606 byte** (khoảng 1,80 GiB). `git bundle verify` thành công và xác nhận lịch sử đầy đủ; `main` và `HEAD` trỏ tới commit cũ nêu trên.

## Xác minh trước khi khôi phục

```sh
cd '/Volumes/SSD OUTSIDE/Codex/fruit-fly-driving-scooter-backups/city-before-gta-2026-12-08'
shasum -a 256 -c MANIFEST.sha256
git -C '/Volumes/SSD OUTSIDE/Codex/fruit-fly-driving-scooter' bundle verify "$PWD/city-history-all-refs.bundle"
```

Tất cả mục phải báo `OK`. Không tiếp tục nếu có lỗi xác minh.

## Khôi phục mã nguồn và runtime vào thư mục mới

Ví dụ dưới đây dùng đường dẫn khôi phục mới; nếu đường dẫn đã tồn tại, chọn tên khác trước khi chạy. Không dùng `git reset` và không ghi đè thư mục dự án hiện tại.

```sh
backup_dir='/Volumes/SSD OUTSIDE/Codex/fruit-fly-driving-scooter-backups/city-before-gta-2026-12-08'
restore_dir='/Volumes/SSD OUTSIDE/Codex/city-old-restored-2026-12-09'
git clone "$backup_dir/city-history-all-refs.bundle" "$restore_dir"
git -C "$restore_dir" switch --detach 6e64030944cfb475931fc19ac4f9940cdd8ee54b
mkdir -p "$restore_dir/public" "$restore_dir/dist"
cp -R "$backup_dir/runtime/public/." "$restore_dir/public/"
cp -R "$backup_dir/runtime/dist/." "$restore_dir/dist/"
cd "$restore_dir"
npm ci
python3 -m http.server 8767 --directory dist
```

Hoặc sao chép `source/` vào một thư mục mới rồi chép runtime như trên. Bản build cũ có thể kết nối API cloud theo cấu hình đã lưu; chỉ xem bản đồ không cần nhập hay reset thành phố. Chạy mô phỏng cục bộ cần cấu hình máy chủ riêng.

## Giới hạn dữ liệu cư dân

Bản sao này bảo toàn các checkpoint, export và SQLite **đã có trên máy**. Đây không phải bản export mới nhất và đầy đủ neural shards từ production. Observer snapshot không thay thế bản lưu đầy đủ có não riêng của cư dân. Không ghép metadata, overlay và delta khác generation; trước khi nhập dữ liệu phải kiểm tra `worldId`, Map Version, tuổi thế giới, số cư dân và brain IDs.

Lần thử export production ngày 09/12/2026 đã timeout sau khoảng 55 giây. Tệp `/Volumes/SSD OUTSIDE/Codex/fruit-fly-driving-scooter-backups/state-2026-12-09/city-export.json.partial` là **không hợp lệ**, không được tính là backup hoàn tất và không được dùng để khôi phục. Không tự động nhập checkpoint cũ hay reset production vì có thể mất tiến trình đang chạy.
