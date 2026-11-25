# ComfyUI NoteLink (`cocon_map`)

Custom node **BoardNote** (`NoteLink_BoardNote`) dành cho **ComfyUI**, kết hợp khung ghi chú nhiều dòng gọn gàng, cổng kết nối chuỗi/đệ quy (`in` / `out`), quản lý tài nguyên nội bộ trong thư mục `assets/` và tự động cảnh báo khi thiếu file khi nạp workflow JSON.

## Tính năng chính

- **Ghi chú gọn & nối luồng (`in` / `out`):**
  - Ô ghi chú nhiều dòng (`note`) gõ trực tiếp thoải mái.
  - Hỗ trợ nối chuỗi hoặc vòng đệ quy linh hoạt thông qua cổng `in` (tùy chọn, kiểu `ANY`) và `out` (kiểu `ANY`).
- **Tích hợp 6 nhóm nội dung có thể thu gọn / mở xem trực tiếp:**
  - **Hình ảnh:** xem ảnh trực tiếp ngay trên node kèm đường dẫn tương đối.
  - **Tài liệu:** hỗ trợ xem nội dung tài liệu văn bản (`.txt`, `.md`, `.csv`, `.json`, `.log`, `.yaml`, `.yml`, `.xml`) hoặc đường dẫn tài liệu.
  - **Video:** phát trực tiếp trên node (`<video controls>`) kèm đường dẫn.
  - **Âm thanh:** nghe trực tiếp trên node (`<audio controls>`) kèm đường dẫn.
  - **Thời gian:** chèn nhanh mốc thời gian hiện tại (`YYYY-MM-DD HH:mm:ss`).
  - **Bản đồ:** lưu địa điểm, tọa độ hoặc liên kết bản đồ.
  - Mỗi mục có nút **Xem / Ẩn** để thu gọn khi không cần và nút **×** để xóa mục.
- **Lưu tài nguyên trong thư mục con của custom node:**
  - File được nhập/copy vào thư mục `assets/<loại>/` (`assets/image`, `assets/doc`, `assets/video`, `assets/audio`) bên trong thư mục custom node và lưu dưới dạng đường dẫn tương đối (`assets/...`) để dễ chia sẻ hoặc ghép workflow giữa các máy.
- **Tự động kiểm tra và báo thiếu file:**
  - Khi nạp workflow JSON (`onConfigure`) hoặc sau khi thực thi (`onExecuted`), node tự đối chiếu các đường dẫn `assets/...` với thư mục thực tế trên máy và hiển thị cảnh báo đỏ nếu thiếu file.

## Cấu trúc thư mục

```text
cocon_map/
├── __init__.py
├── nodes.py
├── README.md
├── assets/
│   ├── audio/
│   ├── doc/
│   ├── image/
│   └── video/
└── web/
    └── note.js
```

## Cài đặt & sử dụng

1. Đặt thư mục `cocon_map` vào `ComfyUI/custom_nodes/` (ví dụ: `C:\ComfyUI\custom_nodes\cocon_map`).
2. Khởi động lại server **ComfyUI**.
3. Trên trình duyệt, nhấn **Ctrl + Shift + R** để làm mới cache giao diện.
4. Tìm và thêm node **BoardNote** (`NoteLink_BoardNote`) vào canvas:
   - Nhập ghi chú trực tiếp vào ô `note`.
   - Dùng các nút **Hình ảnh**, **Tài liệu**, **Video**, **Âm thanh**, **Thời gian**, **Bản đồ** ở phía dưới node để thêm nội dung.
   - Lưu workflow thành file `.json` để chia sẻ hoặc nạp lại; nếu máy đích thiếu file trong `assets/`, cảnh báo thiếu file sẽ hiện ngay trên node.