# ContextLens — Tiện Ích Dịch Thuật Đa Ngôn Ngữ Chuẩn Ngữ Cảnh

> **Ngôn ngữ tài liệu:** **[English](README.md)** | **Tiếng Việt**

![Manifest V3](https://img.shields.io/badge/Chrome_Extension-Manifest_V3-2563eb?style=flat-square)
![Zero Build](https://img.shields.io/badge/Dependencies-Zero_Build-059669?style=flat-square)
![Vibe Coding](https://img.shields.io/badge/Built_with-Vibe_Coding_(No--Code)-8b5cf6?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-475569?style=flat-square)

> **Ghi chú:** Đây là một sản phẩm **100% Vibe Coding (No-Code)** — toàn bộ ý tưởng, kiến trúc, giao diện và tính năng đều được xây dựng và tinh chỉnh hoàn toàn thông qua hội thoại tự nhiên cùng AI mà không cần tự gõ code thủ công.

**ContextLens** là tiện ích mở rộng trình duyệt (Chrome, Brave, Arc, Edge) gọn nhẹ giúp dịch từ vựng, cụm từ và đoạn văn **chuẩn xác theo ngữ cảnh đang đọc**.

Điểm đặc biệt: **Cài xong dùng được NGAY LẬP TỨC mà không cần tự lấy API Key phức tạp**, hỗ trợ đa ngôn ngữ, giao diện tối giản thanh lịch kiểu Apple / Notion, đồng thời cho phép người dùng nâng cao tùy ý kết nối thêm **Gemini**, **Groq LPU (~0.3s)** hoặc **Ollama Local (chạy offline trên máy)**.

---

## Tính năng nổi bật

- **Dùng ngay không cần API Key (Zero-Key Out-of-the-Box):** Tải về là dịch được ngay hơn **13 ngôn ngữ** (Việt, Anh, Nhật, Hàn, Trung, Pháp, Đức, Tây Ban Nha, Nga...), tự động hiển thị nghĩa theo từ loại và dịch cả câu chứa từ đó.
- **Đổi ngôn ngữ ngay trên thẻ & Thông minh tự đảo chiều:** Tự động nhận diện ngôn ngữ nguồn. Nếu bạn đặt ngôn ngữ đích là Tiếng Việt nhưng bôi đen văn bản Tiếng Việt, công cụ tự động đảo chiều dịch sang Tiếng Anh (và ngược lại).
- **Bộ nhớ Ngữ cảnh Tạm `0ms` (`ContextStore`):** Khi AI dịch 1 từ trong câu, hệ thống bóc tách và lưu tạm luôn nghĩa ngữ cảnh của các từ quan trọng khác trong cả câu đó. Tra tiếp từ khác trong câu hoặc trên cùng trang tài liệu sẽ hiện kết quả trong **`0ms` (không tốn lượt gọi API)**. Tự động quét dọn sạch sẽ các mục không dùng đến sau 1–2 giờ.
- **Giao diện tối giản kiểu Apple / Notion:** Bố cục phân tầng thoáng mắt, tự động chuyển đổi **Sáng (Light) / Tối (Dark)** theo máy, đóng gói trong **Shadow DOM** nên không bao giờ bị vỡ giao diện trên bất kỳ trang web nào.
- **Đa mục đích sử dụng & Giao diện Song ngữ (`VI / EN`):** Có sẵn các chế độ *Đọc hiểu chung & Tin tức*, *Học ngoại ngữ*, *Lập trình / IT & Kỹ thuật*, *Học thuật & Kinh doanh*, hoặc *Tự nhập lĩnh vực riêng*.
- **Sổ từ vựng xuất Markdown:** Lưu lại từ hay gặp chỉ với 1 cú nhấp chuột và xuất ra file `.md` để đưa vào Notion, Obsidian hoặc ôn tập.

---

## Hướng dẫn cài đặt nhanh (30 giây — Không cần API Key)

1. **Tải mã nguồn:**
   - Tải file `.zip` mới nhất tại mục **[GitHub Releases](https://github.com/thnamm/context-translator/releases)** rồi giải nén, **hoặc** clone repo:
     ```bash
     git clone https://github.com/thnamm/context-translator.git
     ```
2. Mở trình duyệt và truy cập `chrome://extensions/` (hoặc `brave://extensions/`, `arc://extensions/`, `edge://extensions/`).
3. Bật công tắc **Developer mode (Chế độ dành cho nhà phát triển)** ở góc trên bên phải.
4. Bấm **Load unpacked (Tải tiện ích đã giải nén)** và chọn thư mục `context-translator`.
5. **Hoàn tất!** Bôi đen bất kỳ từ hoặc đoạn văn nào trên web rồi:
   - Bấm nút **Dịch** nhỏ gọn bên cạnh, **hoặc**
   - Nhấn phím tắt **`Option + T`** (`Alt + T` trên Windows/Linux), **hoặc**
   - **Chuột phải** → chọn *Dịch theo ngữ cảnh* (hoạt động cả trên **file PDF** mở trực tiếp bằng trình duyệt!).

---

## Tùy chọn nâng cao: Kết nối AI phân tích sâu ngữ cảnh

Mặc định bạn không cần đăng ký bất kỳ tài khoản nào. Nếu muốn AI giải thích sâu sắc thái chuyên ngành và tách sẵn từ vựng cả câu, bấm vào biểu tượng **ContextLens** trên thanh công cụ → chuyển sang tab **Nâng cấp AI**:

- **Google Gemini API (Miễn phí):** Tự động xoay vòng chống quá tải giữa các model `gemini-3.5-flash-lite`, `flash` và `gemma-3-27b-it`. Lấy key tại [Google AI Studio](https://aistudio.google.com/apikey).
- **Groq LPU API (Miễn phí — Siêu tốc ~0.3 giây):** Phản hồi gần như tức thời. Lấy key tại [Groq Console](https://console.groq.com/keys).
- **Ollama Local (100% Offline & Miễn phí):** Chạy trực tiếp model trên máy cá nhân (`http://localhost:11434`, ví dụ `qwen2.5:7b`, `gemma3`, `llama3.2`) không cần Internet hay API Key.

---

## Tùy biến mã nguồn dễ dàng (Không cần bước Build)

Dự án viết bằng JavaScript thuần chuẩn Manifest V3, **không dùng bundler phức tạp hay `node_modules`**. Bạn có thể mở sửa bằng bất kỳ trình soạn thảo nào (Zed, VS Code, Neovim) rồi bấm **Reload (↻)** trong `chrome://extensions/` là thấy ngay thay đổi:

- `src/shared/constants.js`: Thêm ngôn ngữ mới, thêm chế độ mục đích dịch, hoặc sửa câu chữ giao diện.
- `src/content/index.js`: Tinh chỉnh màu sắc Sáng/Tối và bố cục thẻ dịch nổi.
- `src/background/index.js`: Tinh chỉnh prompt AI, bộ định tuyến model và bộ nhớ ngữ cảnh `ContextStore`.
- `scripts/package-release.sh`: Chạy `bash scripts/package-release.sh` để đóng gói sẵn file `.zip` đăng lên GitHub Releases.

Xem chi tiết hướng dẫn tùy biến tại [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Giấy phép

Phát hành theo giấy phép mã nguồn mở [MIT License](LICENSE) — tự do sử dụng, chỉnh sửa và chia sẻ.
