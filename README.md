# BangLang Tennis Club — Tennis Elo (`tennis-elo`)

Ứng dụng web **mobile-first** quản lý bảng xếp hạng điểm Elo, lịch sử trận đấu, buổi chơi, mùa giải và thành tích giải đấu cho **BangLang Tennis Club**, xây dựng bằng **Vue 3 + TypeScript + Tailwind CSS v4 + Supabase**.

> Tài liệu kỹ thuật đầy đủ (kiến trúc, schema DB, công thức Elo, API nội bộ, hướng dẫn mở rộng): xem [docs/PROJECT_INDEX.md](docs/PROJECT_INDEX.md).

---

## Tính năng chính

- **Bảng xếp hạng Elo (`Hạng`)**:
  - Tìm kiếm nhanh, sắp xếp theo Elo cao/thấp, tên (A–Z) hoặc mức tiến bộ.
  - Hiển thị biến động Elo so với **buổi chơi gần nhất** (hiển thị `-` nếu thành viên không tham gia buổi gần nhất).
- **Top tăng Elo theo tháng (`Top Tháng`)**:
  - Xem xếp hạng mức tăng Elo theo từng tháng, chuyển nhanh giữa các tháng có hoạt động.
- **Lịch sử trận đấu (`Trận đấu`)**:
  - Gom nhóm theo ngày/buổi chơi, hỗ trợ cả **đánh đơn (1v1)**, **đánh đôi (2v2)** và khách **Vãng lai** (không tính Elo).
  - Tự động tải thêm (infinite scroll) khi cuộn danh sách dài.
- **Chi tiết Tay Vợt (Player Profile)**:
  - Thống kê tổng quan (Hạng, Elo hiện tại/gốc, Thắng–Thua, Tỷ lệ thắng, Hiệu số) và **biểu đồ biến động Elo (SVG)**.
  - **Tiểu sử** (`Điểm mạnh`, `Lối chơi`) và **Thành tích giải đấu** (gọn nhẹ, hiển thị tổng huy chương `🥇 🥈 🥉 ⭐`, mặc định 3 giải gần nhất kèm nút xem thêm).
  - **5 trận đấu gần nhất** hiển thị rõ kết quả, tỷ số, biến động Elo, **đồng đội** (nếu đánh đôi) và **đối phương**.
  - **Quyền Admin trực tiếp trên hồ sơ**: đổi ảnh đại diện (tải ảnh hoặc chụp camera, tự cắt vuông & nén `< 1 MB` lưu dạng base64), đổi tên tay vợt và thêm/sửa tiểu sử.
- **Trang Quản trị (`/admin`)**:
  - Bảo vệ bằng bàn phím **PIN 6 chữ số** (hiệu lực 24 giờ trên thiết bị).
  - Quản lý toàn diện: **Tuyển thủ**, **Mùa giải** (mở rộng 2 cấp Mùa giải → Buổi chơi → Trận đấu), **Buổi chơi** (chốt buổi & phạt offline `-0.25`), **Trận đấu**, **Giải đấu lịch sử** (đơn/đôi, tất cả trường đều nullable, hỗ trợ giải đôi có 1 người ngoài hệ thống) và **Tính lại toàn bộ Elo** từ lịch sử.
- **Trải nghiệm Mobile & Hiệu năng**:
  - Chống kéo nhầm kích hoạt Pull-to-Refresh khi cuộn bảng xếp hạng trên điện thoại.
  - Lazy loading các màn hình, component phụ và dữ liệu thứ cấp; bảo vệ chống bấm đúp (double-click) cho mọi thao tác ghi/xóa.

---

## Tech Stack

- **Frontend**: Vue 3 (`<script setup>`), TypeScript (`~6.0`), Vue Router 5, Tailwind CSS v4, Vite 8
- **Backend / Database**: Supabase (PostgreSQL + PostgREST + RLS), hỗ trợ chuyển đổi linh hoạt sang `localStorage` qua Dependency Injection
- **Chất lượng mã nguồn**: Oxlint, ESLint 10, Prettier 3.8, `vue-tsc`
- **Triển khai**: Vercel (SPA rewrite qua `vercel.json`)

---

## Cài đặt & Chạy Local

### Yêu cầu môi trường

- **Node.js**: `^22.18.0 || >=24.12.0` (khuyến nghị Node 24 LTS)
- **Container runtime** (để chạy Supabase Local): [Docker Desktop](https://docs.docker.com/desktop/), OrbStack, Rancher Desktop hoặc Podman

### 1. Cài đặt dependencies

```sh
npm install
```

### 2. Thiết lập Database Local (Supabase Local)

Môi trường `dev` sử dụng **Supabase Local Stack** (PostgreSQL + PostgREST + RLS + Supabase Studio) tách biệt hoàn toàn với database production.

1. Khởi động **Docker Desktop** (hoặc container runtime tương đương).
2. Khởi chạy Supabase local, áp dụng toàn bộ migration (`supabase/migrations/`) + dữ liệu mẫu (`supabase/seed.sql`) và tự động tạo `.env.development.local`:

```sh
npm run db:setup
```

Sau khi khởi chạy thành công:
- **Local API URL**: `http://127.0.0.1:54321`
- **Supabase Studio**: `http://127.0.0.1:54323`
- **PostgreSQL**: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`

### 3. Chạy ứng dụng

```sh
npm run dev
```

---

## Quản lý Database & Migration

### Các lệnh quản lý DB local

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run db:setup` | Chạy `db:start` và tự động sinh `.env.development.local` |
| `npm run db:start` | Khởi động các container Supabase local |
| `npm run db:stop` | Dừng Supabase local (giữ nguyên dữ liệu) |
| `npm run db:reset` | Reset DB local, chạy lại toàn bộ migration và `supabase/seed.sql` |
| `npm run db:status` | Xem URL và API keys của Supabase local |
| `npm run db:env` | Đồng bộ lại `.env.development.local` từ trạng thái Supabase local |

### Áp dụng Migration (Local & Cloud)

```sh
# Áp dụng các migration mới lên Supabase Local (không mất dữ liệu)
npx supabase migration up

# Kiểm tra trạng thái migration trên Local / Remote
npx supabase migration list
npx supabase migration list --remote

# Đẩy migration mới lên Supabase Cloud (project đã link)
npx supabase db push --remote --dry-run
npx supabase db push --remote --yes
```

> Khi dựng mới project Supabase Cloud lần đầu qua CLI: chạy `npx supabase login`, `npx supabase link --project-ref <project-ref>`, rồi `npx supabase db push --remote`. File SQL tổng hợp tham khảo cũng được duy trì tại [supabase-migration.sql](supabase-migration.sql).

---

## Biến môi trường

Xem mẫu tại [.env.example](.env.example):

| Biến | Mô tả |
| :--- | :--- |
| `VITE_SUPABASE_URL` | URL Supabase API (local: `http://127.0.0.1:54321`, production: Supabase Cloud URL) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable / Anon key của Supabase project |
| `VITE_ADMIN_PIN` | Mã PIN 6 chữ số để đăng nhập quyền Admin (mặc định `123456` nếu không cấu hình) |

- **Development (`npm run dev`)**: Vite tự đọc `.env.development.local` (được tạo bởi `npm run db:env`, đã ignore trong `.gitignore`).
- **Production (`npm run build`)**: Vite tự đọc `.env.production` hoặc biến môi trường cấu hình trên Vercel.

---

## Scripts phát triển & kiểm tra chất lượng

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Khởi chạy Vite dev server (HMR) + Vue DevTools |
| `npm run build` | Chạy song song `vue-tsc --build` và `vite build` ra `dist/` |
| `npm run type-check` | Kiểm tra kiểu TypeScript cho toàn bộ `.ts` và `.vue` |
| `npm run preview` | Xem trước bản build production tại local |
| `npm run lint` | Chạy `oxlint . --fix` và `eslint . --fix --cache` |
| `npm run format` | Format mã nguồn trong `src/` bằng Prettier |

---

## Triển khai (Vercel)

Dự án đã có sẵn [vercel.json](vercel.json) cấu hình SPA rewrite (`/(.*) -> /index.html`) để các đường dẫn trực tiếp như `/admin`, `/seasons`, `/players`, `/batch-update` hoạt động chính xác khi tải lại trang. Khi deploy trên Vercel, cần khai báo các biến môi trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` và `VITE_ADMIN_PIN`.
