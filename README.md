# HyperGear

Website thương mại điện tử linh kiện, phụ kiện và laptop, xây dựng bằng React/Vite, Node.js 24/Express và MongoDB. HyperGear có quản trị bán hàng, chương trình loyalty, Build PC theo ngân sách và chatbot Hyper Bot tích hợp Gemini.

- Website: [hypergearstore-vn.onrender.com](https://hypergearstore-vn.onrender.com)
- Repository: [ZaTriu2001/Final_NodeJS_HyperGear](https://github.com/ZaTriu2001/Final_NodeJS_HyperGear)
- Nhánh triển khai khai báo trong `render.yaml`: `feature/m3-m4-completion`.
- Tài liệu cập nhật ngày 03/12/2026. Kết quả nghiệm thu gần nhất ghi nhận ngày 02/12/2026; đây không phải xác nhận trạng thái dịch vụ theo thời gian thực.

## Thông tin học phần

Trường Đại học Tôn Đức Thắng — Khoa Công nghệ thông tin. Học phần Phát triển ứng dụng web với NodeJS; giảng viên: Thạc sĩ Dương Hữu Phước.

| Thành viên | MSSV | Nhiệm vụ | Hoàn thành nhiệm vụ được giao |
|---|---|---|---|
| Trần Gia Triều | 519H0245 | Website, cơ sở dữ liệu, kết nối, hosting và GitHub | 100% |
| Nguyễn Anh Quốc | 523H0086 | Kiểm thử, tổng hợp kết quả và báo cáo | 70% |

Tỷ lệ trên theo xác nhận của nhóm, tính riêng trên nhiệm vụ từng người; không phải tỷ lệ đóng góp cộng lại thành 100% hoặc phần trăm đạt rubric.

## Chức năng

- Tài khoản: đăng ký, đăng nhập email/Google OAuth, sửa hồ sơ, đổi và khôi phục mật khẩu; tối đa ba địa chỉ giao hàng với một địa chỉ mặc định.
- Catalog: danh mục, tìm kiếm từ khóa, lọc hãng/giá/đánh giá, sắp xếp và phân trang; ảnh, mô tả, thông số và SKU. Catalog thị trường tại lần nghiệm thu có 244 sản phẩm thuộc 11 danh mục; không đồng bộ giá và tồn thị trường theo thời gian thực.
- Giỏ hàng: khách vãng lai lưu trên trình duyệt; tài khoản lưu MongoDB; đồng bộ giỏ có chống gộp lặp.
- Checkout: chọn địa chỉ → sử dụng điểm → xem lại đơn. Máy chủ tính giá, kiểm tra báo giá cũ, tồn kho và khóa chống tạo đơn trùng; giao dịch MongoDB cập nhật đơn/tồn/điểm/giỏ/outbox.
- Loyalty: mỗi 100.000 đồng tiền hàng tích 1.000 điểm; một điểm giảm một đồng. Đơn đã dùng điểm không tích thêm. Không triển khai mã coupon độc lập.
- Tài chính: `revenue` là tiền hàng trước giảm loyalty, không gồm phí giao hàng; `profit = revenue - costOfGoods - loyaltyDiscount`; `totalPaid = revenue - loyaltyDiscount + shippingFee`. Không tính thuế. Phí giao hàng 30.000 đồng tại Hồ Chí Minh, 50.000 đồng tại tỉnh/thành khác.
- Đơn hàng: lịch sử theo tài khoản, ảnh chụp giá và địa chỉ tại thời điểm mua; trạng thái `pending → confirmed → shipping → delivered`.
- Quản trị: khách hàng, khóa/mở tài khoản và thu hồi phiên, sản phẩm/biến thể/tồn kho/danh mục, ngừng bán giữ lịch sử, danh sách và trạng thái đơn.
- Dashboard: doanh thu, lợi nhuận, khách hàng, đơn, số lượng bán; nhóm năm/quý/tháng/tuần/ngày, lọc khoảng ngày theo múi giờ Việt Nam, danh mục và sản phẩm bán chạy.
- Bình luận có kiểm tra chủ sở hữu; đánh giá sao theo tài khoản; cập nhật bằng Socket.IO. Redis hỗ trợ đồng bộ khi chạy nhiều catalog replica.
- Thông báo: email sau đặt hàng, xác nhận đơn và khôi phục mật khẩu. Docker dùng RabbitMQ/SMTP; hosting dùng worker outbox và Gmail API.

Thanh toán hiện xử lý giả lập trong phạm vi học phần, chưa tích hợp thu tiền ngân hàng. Việc giao diện hiển thị đặt hàng thành công không có nghĩa đã thực hiện giao dịch tiền thật.

## Build PC và Hyper Bot

Build PC nhận ngân sách nguyên VND bất kỳ từ 1 đến **10.000.000.000 đồng**, không giới hạn vào các mốc gợi ý. Bộ quy tắc xét mục đích, socket CPU/mainboard, RAM, nguồn, kích thước và tản nhiệt trên dữ liệu có sẵn. Yêu cầu bổ sung được phân tích thành các ràng buộc có thể kiểm tra như RAM, VRAM, SSD hoặc ưu tiên GPU.

Ngân sách quá thấp hoặc không có cấu hình khả thi phải được thông báo rõ. Hệ thống không buộc tiêu hết ngân sách; đề xuất phụ thuộc catalog, tồn kho và thông số đã lưu. Cấu hình workstation đã được kiểm tra ở ngân sách cao; vẫn cần đối chiếu tài liệu nhà sản xuất cho cấu hình đặc thù.

Hyper Bot ở góc phải màn hình:

- Truy xuất catalog, chính sách và ngữ cảnh giỏ của phiên hiện tại; hỏi làm rõ nhu cầu và phân biệt desktop với laptop.
- Đề xuất cấu hình, xem lại và xác nhận thêm cả bộ vào giỏ; máy chủ kiểm tra lại SKU, số lượng và tồn kho.
- Mở biểu mẫu sửa hồ sơ có bước xem lại/xác nhận.
- Mở biểu mẫu đổi mật khẩu yêu cầu mật khẩu hiện tại. Mật khẩu chỉ gửi tới API xác thực HyperGear, không gửi Gemini; đổi thành công thu hồi phiên.
- Hội thoại có thời hạn tối đa 24 giờ; tác vụ riêng tư được tách khỏi ngữ cảnh mô hình.

Phương án hiện tại là RAG theo từ khóa/model và ngữ cảnh nghiệp vụ kết hợp bộ quy tắc; chưa fine-tune Gemini và chưa dùng vector database. Không bảo đảm trả lời đúng mọi câu hỏi tự do; dữ liệu thiếu hoặc dịch vụ AI lỗi cần được thông báo thay vì tự tạo giá/tồn kho.

## Kiến trúc và cấu trúc thư mục

| Thành phần | Trách nhiệm |
|---|---|
| `apps/web` | React/Vite, giao diện mua hàng, quản trị và Hyper Bot |
| `services/api-gateway` | Điểm vào HTTP, proxy tới các dịch vụ |
| `services/auth-service` | Tài khoản, phiên, địa chỉ, OAuth và kết nối Gmail |
| `services/catalog-service` | Sản phẩm, tìm kiếm, bình luận, rating và Socket.IO |
| `services/order-service` | Giỏ, checkout, loyalty, đơn và thống kê |
| `services/notification-service` | Gửi thư qua RabbitMQ/SMTP hoặc worker HTTP trên hosting |
| `services/ai-service` | Ý định hội thoại, truy xuất và Build PC |
| `packages/core` | Mô hình, validation, tài chính, tương thích và bảo mật dùng chung |
| `scripts`, `infra` | Seed, chạy local/Render, provider Gemini, Docker và Nginx |
| `tests`, `postman`, `docs` | Kiểm thử, collection API và tài liệu |

**Docker:** Nginx, hai gateway, hai catalog replica, Auth, Order, AI, Notification, MongoDB replica set một node, Redis, RabbitMQ, Elasticsearch và Mailpit. MongoDB một node phục vụ giao dịch, không phải cấu hình cơ sở dữ liệu HA.

**Render:** `scripts/render-start.mjs` chạy các tiến trình nghiệp vụ trong một Web Service chính, dùng chung MongoDB Atlas. Provider Gemini ở một dịch vụ Render Oregon riêng, kết nối bằng khóa nội bộ. Provider không nhận MongoDB URI hoặc JWT của ứng dụng. Đây chưa phải nghiệm thu mở rộng ngang nhiều máy chủ cho toàn hệ thống.

## Chạy đầy đủ bằng Docker

Cần Docker Desktop/Engine đang hoạt động và Docker Compose v2. Node.js 24 và npm cần cho lệnh setup/kiểm thử bên ngoài container.

```sh
git clone https://github.com/ZaTriu2001/Final_NodeJS_HyperGear.git
cd Final_NodeJS_HyperGear
git switch feature/m3-m4-completion
npm ci --ignore-scripts --no-audit --no-fund
npm run demo:setup
docker compose config --quiet
docker compose build
docker compose up -d --no-build --wait --wait-timeout 300
```

`demo:setup` tạo `.env` với JWT secret ngẫu nhiên nếu chưa có; giữ nguyên `.env` hiện hữu. Không thay file môi trường của thành viên khác bằng file chứa khóa cá nhân.

| Địa chỉ | Mục đích |
|---|---|
| http://localhost:8080 | Website |
| http://localhost:8080/api/healthz | Kiểm tra gateway |
| http://localhost:8025 | Hộp thư Mailpit, không gửi ra email Internet |
| http://localhost:15672 | RabbitMQ management; tài khoản local `guest` / `guest` |

Tài khoản khởi tạo **local**, chỉ dành cho môi trường học tập:

| Vai trò | Email | Mật khẩu mặc định |
|---|---|---|
| Admin | admin@gmail.com | HyperGear@2026 |
| Customer | customer@gmail.com | Customer@2026 |

Bản hosting chỉ tạo tài khoản khi có biến `HOSTED_*`; không tự áp dụng hai mật khẩu local. Seed không tự reset mật khẩu của tài khoản đã tồn tại. Không đưa thông tin đăng nhập cá nhân hoặc khóa thật vào README/Git.

```sh
docker compose ps -a
docker compose logs --no-color --tail=100 mongo auth-service order-service ai-service
docker compose logs --no-color --tail=100 notification-service
docker compose down
```

`down` giữ dữ liệu volume. Không dùng `down -v` khi cần giữ tài khoản/đơn. `seed` và `secret-init` thoát mã 0 sau khi hoàn thành là bình thường. Health check gateway chưa thay thế kiểm tra đăng nhập, catalog và báo giá.

### Khi Docker khởi động thất bại

- **`npm ci` báo `ECONNRESET`:** lỗi kết nối tải dependency. Kiểm tra mạng/proxy của Docker, chạy lại `docker compose build` để tận dụng cache; không cần xóa dữ liệu MongoDB.
- **MongoDB thoát mã 1:** xem `docker compose logs --tail=100 mongo`. Compose đã có `GLIBC_TUNABLES=glibc.pthread.rseq=1` cho lỗi tương thích rseq trên một số kernel Docker Desktop từ 6.19. Nếu log vẫn báo lỗi kernel, kiểm tra đang dùng đúng Compose mới rồi chạy `docker compose up -d --no-build --force-recreate mongo`.
- **Lệnh Docker không phản hồi:** kiểm tra `docker version` có cả Client và Server, kiểm tra Docker Desktop đang chạy; không chạy thêm nhiều lệnh tạo container song song.
- **Cổng 8080 đã dùng:** dừng phiên native/stack khác trước khi chạy Docker.
- **`curl` không kết nối được:** kiểm tra container trước. Chuỗi JSON trả về từ `curl` là kết quả, không phải lệnh cần nhập vào Terminal.

## Chạy native khi không dùng Docker

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo:setup
npm run demo:local
```

Script tải MongoDB thông qua `mongodb-memory-server`, chạy MongoDB WiredTiger thực và lưu dữ liệu trong `.local/mongo`. Giữ `.local/mongo-port` khi khởi động lại replica set. Lần đầu cần mạng để tải binary. Dừng bằng `Ctrl+C`.

```sh
npm run demo:local -- --with-messaging --production
```

`--production` build và phục vụ frontend tại http://localhost:8080. `--with-messaging` cần RabbitMQ/Mailpit native; xem [bàn giao M1–M2](docs/M1-M2-HANDOFF.md). Nếu không chạy worker, sự kiện chỉ nằm trong outbox, chưa gửi thư. `NATIVE_REDIS_URL` và `NATIVE_ELASTICSEARCH_URL` là tùy chọn; bỏ trống thì realtime một instance và tìm kiếm MongoDB. Không chạy native và Docker cùng cổng.

`npm run dev` chỉ khởi động frontend, không tự chạy toàn bộ backend.

## Cấu hình hosting Render

`render.yaml` mô tả dịch vụ chính; các cấu hình OAuth, email và provider cần bổ sung bằng biến môi trường bí mật trên Render.

- Build: `npm ci --include=dev --ignore-scripts --no-audit --no-fund && npm run build`
- Start: `npm run start:render`
- Health check: `/healthz`
- Node.js: nhánh 24 (`engines` yêu cầu `>=24 <25`).

| Biến | Sử dụng |
|---|---|
| `MONGODB_URI` | Kết nối Atlas hỗ trợ transaction |
| `JWT_SECRET` | Secret ít nhất 32 ký tự; dùng cho phiên và mã hóa thông tin tích hợp |
| `PUBLIC_ORIGIN` | Origin HTTPS chính xác; nếu trống dùng `RENDER_EXTERNAL_URL` |
| `HOSTED_ADMIN_EMAIL`, `HOSTED_ADMIN_PASSWORD` | Tạo admin khi chưa tồn tại |
| `HOSTED_CUSTOMER_EMAIL`, `HOSTED_CUSTOMER_PASSWORD` | Tạo customer khi chưa tồn tại |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth và ủy quyền Gmail |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gọi Gemini trực tiếp khi không dùng provider riêng |
| `GEMINI_RELAY_URL`, `GEMINI_RELAY_SECRET` | Gọi provider vùng riêng, được ưu tiên khi có đủ hai biến |
| `MAIL_PROVIDER=gmail`, `MAIL_SENDER_EMAIL` | Bật gửi email bằng Gmail của người gửi được cấp quyền |
| `EMAIL_DELIVERY_START_AT` | Mốc ISO 8601 hợp lệ để worker gửi sự kiện từ thời điểm đã chọn, tránh gửi lại backlog |

Atlas cần cho phép các IP outbound của dịch vụ chính. Không công khai database URI hoặc hạ quyền bảo vệ để sửa lỗi kết nối. Giữ ổn định `JWT_SECRET`: thay secret ảnh hưởng phiên và khả năng giải mã token Gmail đã lưu.

### Google OAuth và Gmail API

Cấu hình OAuth web client với origin của website và redirect URI chính xác:

```text
https://hypergearstore-vn.onrender.com/api/auth/google/callback
https://hypergearstore-vn.onrender.com/api/auth/email/callback
```

Đối với đăng nhập local, thêm riêng `http://localhost:8080` và callback `/api/auth/google/callback` tương ứng. Docker truyền hai biến Google từ `.env`; recreate `auth-service` sau khi thay đổi.

Để kết nối email: bật Gmail API trong Google Cloud project, cấu hình người gửi, đăng nhập HyperGear bằng admin rồi mở `/api/auth/email/start`. Chủ hộp thư tự duyệt quyền gửi `gmail.send`. Refresh token được mã hóa trước khi lưu trong MongoDB; không nhập token vào README. Ứng dụng Google ở chế độ Testing có thể hết hạn refresh token sau bảy ngày; khi mất quyền gửi cần kết nối lại. Chưa hoàn tất quy trình xác minh ứng dụng Google cho vận hành lâu dài.

Docker mặc định gửi vào Mailpit qua SMTP, không tự chuyển sang Gmail chỉ vì đã sửa `.env`. Hosting cũng có mã hỗ trợ Brevo HTTP API nhưng phiên triển khai hiện dùng Gmail.

### Provider Gemini vùng riêng

`scripts/gemini-relay.mjs` chạy trên dịch vụ `hypergear-ai-oregon` tại Oregon để xử lý trường hợp Google từ chối vị trí mạng của dịch vụ chính.

- Build: `npm ci --omit=dev --ignore-scripts --no-audit --no-fund`
- Start: `node scripts/gemini-relay.mjs`
- Biến của provider: `NODE_VERSION`, `GEMINI_MODEL`, `GEMINI_API_KEY`, `GEMINI_RELAY_SECRET`.
- Cùng `GEMINI_RELAY_SECRET` ở dịch vụ chính và provider; chỉ dịch vụ chính cần `GEMINI_RELAY_URL`.
- Model cấu hình tại lần nghiệm thu: `gemini-3.5-flash-lite`. Model mặc định trong `.env.example`/Compose vẫn là `gemini-flash-lite-latest`; cần chọn model được key/project cho phép.
- `/healthz` của provider có kiểm tra khả năng gọi upstream. Endpoint kiểm tra từ ứng dụng chính: `POST /api/ai/admin/provider-health`, yêu cầu admin.

Không truyền `MONGODB_URI`, JWT hoặc quyền tài khoản sang provider. Dịch vụ miễn phí có thể ngủ, làm lần gọi đầu chậm hơn. Không coi Free là cấu hình tự động bảo đảm mọi hạn mức hoặc mọi chính sách giá trong tương lai.

## Kiểm thử

```sh
npm run lint
npm test
npm run test:unit
npm run build
npm run test:integration
npm run test:logic
npm run test:m3-m4
node --test tests/relay.test.mjs
node --test services/notification-service/src/*.test.js
```

- `npm test`: test được khai báo trong các workspace, gồm giao diện; `test:unit` chạy riêng `tests/unit`.
- Integration/logic dùng MongoDB replica set kiểm thử riêng; lần đầu có thể tải binary.
- M3/M4 kiểm tra admin, realtime, search và AI. Các ca Redis/Elasticsearch cần dịch vụ thật và biến kết nối; có thể bị skip nếu thiếu cấu hình. Skip không phải đạt.
- Các bài test provider email giả lập không thay thế nghiệm thu gửi thư thật.

Khi full stack local đã hoạt động:

```sh
npm run test:smoke
npm run test:messaging
node scripts/scaling-smoke.mjs
npx playwright install chromium --only-shell
npm run test:browser
```

Smoke tạo đơn trong database local và email Mailpit. Messaging cần RabbitMQ/Mailpit, dùng database/queue riêng. Browser E2E chạy theo cấu hình Playwright; Chromium viewport mobile không thay thế kiểm thử Safari/iPhone thật.

`tests/hosted-report-check.mjs` là bộ nghiệm thu **có ghi dữ liệu lên hosting**. Chỉ chạy bằng tài khoản QA riêng có đúng một địa chỉ ban đầu; không dùng customer thật vì bài test sửa địa chỉ, khóa/mở tài khoản và làm mất phiên. Script tạo sản phẩm/danh mục QA rồi ngừng hiển thị chúng trong `finally`; không xóa vĩnh viễn. Cần chủ động đặt `HG_LIVE_TEST=1`, `HG_ADMIN_PASSWORD`, `HG_CUSTOMER_EMAIL`, `HG_CUSTOMER_PASSWORD`; có thể đặt `HG_ORIGIN`, `HG_ADMIN_EMAIL`, `HG_TEST_OUTPUT`. Dùng đường dẫn output tồn tại và nhập secret ngoài Git, sau đó chạy `node tests/hosted-report-check.mjs`.

### Kết quả đã ghi nhận

Lần kiểm tra 02/12/2026: 96 unit, 15 giao diện, 12 integration, 13 logic, 10 M3/M4, 6 email API, 1 provider relay; cùng 8 kiểm tra tài khoản, 12 khôi phục/mua hàng, 40 nghiệm thu mở rộng và 7 AI/Build PC trên hosting: **220 đạt, 0 lỗi ghi nhận, 2 bỏ qua** (Redis/Elasticsearch). Đây là tổng nhiều bộ kiểm thử, không phải 220 ca end-to-end hosting và không chứng minh phần mềm không còn lỗi.

Google OAuth, Gemini và nhận thư Gmail thật đã nghiệm thu riêng. Redis/Elasticsearch trên hosting và mở rộng ngang nhiều máy chủ chưa được nghiệm thu đầy đủ. Loyalty không mặc nhiên đáp ứng hai tiêu chí mã coupon của rubric gốc.

## CI và Postman

[GitHub Actions](.github/workflows/ci.yml) khai báo audit, lint, test, build, integration, Docker stack, smoke, M3/M4, scaling, logic, browser và messaging. Các bước được khai báo không đồng nghĩa workflow mới nhất đã chạy thành công; xem kết quả từng run trên GitHub. Artifact browser giữ 14 ngày theo workflow.

Import [Postman collection](postman/HyperGear.postman_collection.json), đặt base URL phù hợp và chạy đăng nhập trước để Postman giữ cookie. API ghi dữ liệu cần `Content-Type: application/json` và `X-HyperGear-Client: web`; tạo đơn cần `Idempotency-Key` và báo giá hợp lệ. Không gửi giá vốn hoặc tự quyết định giá bán từ client.

## Tài liệu liên quan

- [Đối chiếu 35 tiêu chí rubric](docs/RUBRIC-MAP.md)
- [Kiến trúc](docs/ARCHITECTURE.md)
- [Quyết định nghiệp vụ](docs/DECISIONS.md)
- [Backlog](docs/BACKLOG.md)
- [Bàn giao M3–M4](docs/M3-M4-HANDOFF.md)
- [Audit ngày 27/11/2026](docs/QA-AUDIT-2026-11-27.md)

Các biên bản có ngày trong `docs` phản ánh thời điểm lập, có thể chưa gồm cấu hình Gmail/Oregon và kiểm thử ngày 02/12. Đối chiếu mã nguồn và README này khi chạy phiên bản hiện tại. Không commit `.env`, API key, OAuth secret, cookie hoặc token; không đưa tài khoản cá nhân vào tài liệu công khai.
