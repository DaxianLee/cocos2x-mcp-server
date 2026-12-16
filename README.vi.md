![vberAI · Cocos Creator MCP](docs/images/cocos-mcp.png)

<div align="center">

[简体中文](README.md) · [English](README.EN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Русский](README.ru.md) · **Tiếng Việt**

</div>

# Điều khiển Cocos Creator bằng trợ lý AI

vberAI Cocos MCP kết nối trợ lý với dự án đang mở để kiểm tra cảnh, dựng giao diện, quản lý prefab và chỉnh sửa hoạt ảnh. Mọi công cụ đều dùng được ngoại tuyến. Chọn “Mở vberAI” để mở vberAI Studio trong trình duyệt mặc định.

**Cocos Creator 2.4.x** · **16 công cụ · 138 thao tác · 7 chủ đề tra cứu**

**[Tải xuống v1.1.4](https://github.com/DaxianLee/cocos2x-mcp-server/releases/tag/v1.1.4)**　·　[Windows ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip)　·　[Linux ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip)　·　[macOS ZIP](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip)　·　[Mã kiểm tra SHA-256](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-SHA256SUMS.txt)

Đã kiểm tra cả 138 thao tác trên Creator 2.4.13 cho macOS bằng dự án riêng nhập qua Cocos Dashboard. Chưa kiểm tra các phiên bản khác và mọi tổ hợp tham số. [Kết quả](docs/verification.md)

[Danh mục công cụ](docs/tools.md) · [vberAI Studio](https://www.vberai.com/zh-CN/studio) · [GitHub](https://github.com/DaxianLee/cocos2x-mcp-server) · [Issues](https://github.com/DaxianLee/cocos2x-mcp-server/issues)

## Chọn plugin MCP theo engine

Nếu dùng Cocos Creator 2.4.x, hãy xem phần [Bắt đầu nhanh](#bắt-đầu-nhanh) trên trang này. Với các dự án khác, hãy chọn plugin phù hợp với trình chỉnh sửa của bạn.

| Engine | Kho mã GitHub | Cách cài đặt |
| --- | --- | --- |
| Cocos Creator 3.x | [cocos-mcp-server](https://github.com/DaxianLee/cocos-mcp-server) | Làm theo README trong kho mã để biên dịch tiện ích cho phiên bản 3.x, sau đó bật tiện ích trong trình quản lý tiện ích mở rộng của Creator. |
| Unity | [unity-mcp-server](https://github.com/DaxianLee/unity-mcp-server) | Nếu đã có gói `.tgz`, hãy mở menu **+** trong Package Manager và chọn mục **from tarball** để nhập gói. |
| Godot | [godot-mcp](https://github.com/DaxianLee/godot-mcp) | Sao chép thư mục `addons/godot_mcp` từ kho mã vào thư mục `addons/` của dự án, rồi bật plugin trong **Project Settings → Plugins**. |

## vberAI Studio · Một sảnh game, hai thế giới

Muốn đổi chủ đề mà vẫn giữ vị trí các nút? Nhập PSD, thiết kế Figma hoặc prefab Cocos vào **vberAI Studio** rồi dùng AI vẽ lại nền, biểu tượng và nút.

| Bản gốc · Ai Cập cổ đại | Qua Studio · Đảo nhiệt đới |
| :---: | :---: |
| [![Bản gốc · Ai Cập cổ đại](static/studio/lobby-original.webp)](https://www.vberai.com/zh-CN/studio) | [![Qua Studio · Đảo nhiệt đới](static/studio/lobby-tropical.webp)](https://www.vberai.com/zh-CN/studio) |

**[Thử vberAI Studio với giao diện game của bạn ↗](https://www.vberai.com/zh-CN/studio)**

1. **Sáng tạo trong Studio**　Chỉnh từng lớp, tách nền sprite, tạo hoạt ảnh theo khung hình, giọng nói và hiệu ứng âm thanh. Xuất cảnh, prefab và hình ảnh cho Cocos.
2. **Kiểm tra trong Creator**　Nhờ Cocos MCP kiểm tra nút, tham chiếu tài nguyên và sự kiện nhấp. Bạn có thể đưa prefab trở lại Studio để chỉnh sửa tiếp.

> Kiểm tra sự kiện nhấp của nút Vào phòng và Tạo phòng, liệt kê tham chiếu bị thiếu rồi chụp màn hình sảnh đang chạy.

[Khám phá vberAI cho Cocos, Unity và Godot ↗](https://vberai.com/)

## Bắt đầu nhanh

**Cài đặt ngoại tuyến**

Đóng Creator và giải nén toàn bộ ZIP cho hệ điều hành của bạn. Trong thư mục vừa giải nén, thay đường dẫn mẫu bằng thư mục gốc của dự án rồi chạy lệnh. Gói đã có đủ thư viện và không cần npm.

| OS | ZIP · v1.1.4 | PowerShell / Bash |
| --- | --- | --- |
| Windows | [`cocos2x-mcp-server-1.1.4-windows.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-windows.zip) | `.\install-windows.ps1 -ProjectPath "D:\Games\My Game"` |
| Linux | [`cocos2x-mcp-server-1.1.4-linux.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-linux.zip) | `bash ./install-linux.sh "/home/me/My Game"` |
| macOS | [`cocos2x-mcp-server-1.1.4-macos.zip`](https://github.com/DaxianLee/cocos2x-mcp-server/releases/download/v1.1.4/cocos2x-mcp-server-1.1.4-macos.zip) | `bash ./install-macos.sh "/Users/me/My Game"` |

Bạn cũng có thể chép thư mục đã giải nén vào vị trí dưới đây. Hãy sao lưu và di chuyển bản cũ trước. Trình cài đặt không ghi đè lên tiện ích đã có.

`packages/cocos2x-mcp-server/package.json` · `packages/cocos2x-mcp-server/dist/main.js`

Theo mặc định, khi mở bảng điều khiển, tiện ích sẽ kiểm tra phiên bản trên vberAI và yêu cầu nhật ký thay đổi theo ngôn ngữ giao diện nếu có bản mới. Tiện ích không gửi tài khoản, mã thiết bị hay nội dung dự án. Trong thẻ máy chủ, bạn có thể tắt kiểm tra tự động hoặc kiểm tra thủ công. Trang tải xuống chỉ mở khi bạn nhấp vào.

Ngay cả khi máy chủ cập nhật không phản hồi, bạn vẫn có thể khởi động MCP, kết nối ứng dụng khách và dùng các công cụ ngay lập tức. Nếu kiểm tra tự động thất bại, tiện ích sẽ không hiện thông báo. Bạn có thể đóng cửa sổ kiểm tra thủ công bất cứ lúc nào hoặc thử lại khi gặp lỗi.

<details>
<summary><strong>Cài từ mã nguồn và đóng gói</strong></summary>

Cài [Node.js 22.12+](https://nodejs.org/en/download) kèm [npm 10](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm/) và [Git](https://git-scm.com/downloads). Mở lại cửa sổ dòng lệnh, kiểm tra phiên bản và chạy các lệnh từ **thư mục riêng dành cho mã nguồn**.

Chọn .msi cho Windows, .pkg cho macOS hoặc hướng dẫn cho bản phân phối Linux của bạn.

```bash
node --version
npm --version
npm ci --ignore-scripts
npm run build:prod
npm test
npm run package
npm run test:packages
```

Dùng `npm ci` để cài các phiên bản đã khóa hoặc `npm install` để thêm hay cập nhật thư viện.

Chạy `npm run package` trong thư mục tiện ích để tạo ba ZIP và mã kiểm tra SHA-256 trong `releases/`, hoặc chọn từng nền tảng.

- [Windows](scripts/package-windows.ps1) · `npm run package:windows`
- [Linux](scripts/package-linux.sh) · `npm run package:linux`
- [macOS](scripts/package-macos.sh) · `npm run package:macos`

Sau khi đóng gói, chạy `npm run test:packages` để kiểm tra ZIP, cài đặt và bảo vệ bản cũ.

</details>

1. Mở lại dự án và chọn **Extension → vberAI · Cocos MCP 2.x**.
   - **Khởi động máy chủ** → `http://127.0.0.1:4000/mcp`. Nếu cổng đang được sử dụng, hãy dùng địa chỉ hiển thị trên bảng.
   - **Cấu hình nhanh** → Cursor, Windsurf, Trae CN, VS Code, Kiro, Qoder, Devin, Codex CLI.
2. **Cấu hình thủ công (Claude CLI + Gemini CLI)** → Claude CLI, Gemini CLI.

<details>
<summary>Streamable HTTP · Cursor JSON / Codex TOML</summary>

```json
{
  "mcpServers": {
    "cocos-creator-2x": {
      "url": "http://127.0.0.1:4000/mcp"
    }
  }
}
```

```toml
[mcp_servers.cocos-creator-2x]
url = "http://127.0.0.1:4000/mcp"
```

</details>

Mở một cảnh và thử yêu cầu chỉ đọc sau.

> Dùng cocos_scene để đọc cấu trúc cảnh hiện tại. Liệt kê đường dẫn của mọi nút dưới Canvas có thành phần Button. Giữ nguyên cảnh.

<p align="center">
  <img src="docs/images/panel-en.png" alt="vberAI · Cocos MCP" width="650">
</p>

## Kết nối và an toàn

Theo mặc định, máy chủ chỉ nhận kết nối cục bộ. Chế độ LAN không xác thực máy khách. Chỉ bật chế độ này trên mạng đáng tin cậy. Một số thao tác tự động lưu cảnh. Hãy sao lưu dự án trước khi chỉnh sửa. Ứng dụng AI có thể cần Internet.

- MCP → `http://127.0.0.1:4000/mcp`
- HTTP → `http://127.0.0.1:4000/health`
- [Danh mục công cụ](docs/tools.md) → `tools/list` · `cocos_knowledge` · `cocos_validate`

## Khắc phục sự cố

Nếu không thấy bảng điều khiển, kiểm tra xem thư mục có bị lồng thêm một cấp rồi khởi động lại Creator. Khi không kết nối được, kiểm tra `/health` bằng cổng trên bảng và dùng `/mcp` cho máy khách.

[Tools](docs/images/tools-en.png) · [MCP](docs/images/clients-en.png)

## Cùng nhau học hỏi

Tôi là Aaron (李大仙). Hãy quét mã WeChat hoặc gửi email để chia sẻ cách bạn dùng AI trong Cocos.

[**Aaron@vberai.com**](mailto:Aaron@vberai.com) · [Xem thẻ liên hệ](docs/images/contact-en.png)

<img src="static/contact/wechat.jpg" width="264" alt="WeChat · Aaron (李大仙)">

## Giấy phép

Bạn có thể học tập, trao đổi và sửa mã nguồn cho mục đích cá nhân. Không được sử dụng mã nguồn hoặc mã phái sinh cho mục đích thương mại hay bán lại.

[vberAI Studio](https://www.vberai.com/zh-CN/studio)
