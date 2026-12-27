# Tài Liệu Kỹ Thuật & Chỉ Mục Dự Án — `tennis-elo`

> **Ứng dụng:** BangLang Tennis Club — Quản lý Bảng Xếp Hạng & Điểm Elo Tennis
> **Phiên bản tài liệu:** Cập nhật theo commit `46c930c` (nhánh `main`)
> **Mục đích:** Tài liệu tham chiếu toàn diện phục vụ phát triển tính năng mới, onboarding, debug và bảo trì lâu dài.

---

## Mục Lục

1. [Tổng quan dự án & Tech Stack](#1-tổng-quan-dự-án--tech-stack)
2. [Cấu trúc thư mục & Chỉ mục file](#2-cấu-trúc-thư-mục--chỉ-mục-file)
3. [Kiến trúc hệ thống & Dependency Injection](#3-kiến-trúc-hệ-thống--dependency-injection)
4. [Bản đồ Route, Màn hình & Luồng người dùng](#4-bản-đồ-route-màn-hình--luồng-người-dùng)
5. [Mô hình dữ liệu & Cơ sở dữ liệu (Supabase / LocalStorage)](#5-mô-hình-dữ-liệu--cơ-sở-dữ-liệu-supabase--localstorage)
6. [Nghiệp vụ & Công thức tính Elo](#6-nghiệp-vụ--công-thức-tính-elo)
7. [Tham chiếu API nội bộ (Services, Repositories, Composables)](#7-tham-chiếu-api-nội-bộ-services-repositories-composables)
8. [Hướng dẫn cài đặt, chạy dev, migration & deploy](#8-hướng-dẫn-cài-đặt-chạy-dev-migration--deploy)
9. [Hướng dẫn mở rộng & bảo trì (How-To Guides)](#9-hướng-dẫn-mở-rộng--bảo-trì-how-to-guides)
10. [Rủi ro, Edge Cases & Nợ kỹ thuật cần lưu ý](#10-rủi-ro-edge-cases--nợ-kỹ-thuật-cần-lưu-ý)

---

## 1. Tổng quan dự án & Tech Stack

### 1.1. Mục tiêu sản phẩm

`tennis-elo` là ứng dụng web **mobile-first** (khung điện thoại căn giữa trên desktop, toàn màn hình cố định `fixed inset-0 overscroll-none` trên mobile để tránh kéo nhầm Pull-to-Refresh, giao diện dark-mode Slate + Lime) giúp **BangLang Tennis Club** quản lý:

- **Bảng xếp hạng Elo (`Hạng`):** Tìm kiếm nhanh, sắp xếp (Elo cao/thấp, tên A–Z, tiến bộ), hiển thị xu hướng biến động Elo so với **buổi chơi gần nhất** (hiển thị `-` nếu thành viên không tham gia buổi gần nhất).
- **Top tăng Elo theo tháng (`Top Tháng`):** Tổng hợp mức tăng/giảm Elo, số trận thắng/thua và số buổi nghỉ theo từng tháng (`YYYY-MM`), hỗ trợ chuyển tháng nhanh và thanh pill tháng có dữ liệu.
- **Lịch sử trận đấu (`Trận đấu`):** Hỗ trợ **đánh đơn (1v1)**, **đánh đôi (2v2)** và khách **Vãng lai (Guest)** không ảnh hưởng Elo; gom nhóm theo ngày/buổi chơi và tự động tải thêm (infinite scroll).
- **Chi tiết Tay Vợt (Player Profile):**
  - Avatar (`PlayerAvatar.vue`, hỗ trợ ảnh base64 `< 1 MB` hoặc chữ cái viết tắt + gradient), thông số tổng quan, **Tiểu sử** (`Điểm mạnh`, `Lối chơi`), **Thành tích giải đấu** (gọn nhẹ, mặc định 3 giải gần nhất kèm nút xem thêm), **biểu đồ lịch sử Elo (SVG)** và **5 trận đấu gần nhất** hiển thị rõ **đồng đội** và **đối phương**.
  - **Quyền Admin trực tiếp trên hồ sơ:** tải ảnh/chụp camera làm avatar (tự cắt vuông & nén JPEG `< 1 MB`), đổi tên tay vợt và thêm/sửa tiểu sử.
- **Trang Quản trị (`/admin`) & Phân quyền PIN 6 chữ số:**
  - Xác thực qua bàn phím PIN kiểu ngân hàng (`AdminPinPad.vue`), phiên đăng nhập lưu `localStorage` trong **24 giờ**, bảo vệ các route `/admin`, `/players`, `/seasons`, `/batch-update`.
  - Quản lý tập trung 5 tab: **Tuyển thủ**, **Mùa giải** (mở rộng 2 cấp Mùa giải → Buổi chơi → Trận đấu), **Buổi chơi** (chốt buổi & phạt offline `-0.25`), **Trận đấu**, **Giải đấu lịch sử** (`tournaments` với toàn bộ trường nullable, hỗ trợ giải đôi có 1 người ngoài hệ thống) và nút **Tính lại Elo toàn hệ thống**.

### 1.2. Tech Stack

| Nhóm | Công nghệ | Phiên bản (`package.json`) | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Framework UI** | Vue 3 (`<script setup>`) | `^3.5.38` | Composition API + `defineAsyncComponent` |
| **Ngôn ngữ** | TypeScript | `~6.0.0` | Bật `noUncheckedIndexedAccess: true` |
| **Build Tool** | Vite | `^8.0.16` | Kèm `vite-plugin-vue-devtools` |
| **Routing** | Vue Router | `^5.1.0` | HTML5 History mode + `requiresAdmin` route guard |
| **Styling** | Tailwind CSS v4 | `^4.3.2` | Tích hợp qua `@tailwindcss/vite` |
| **Database / BaaS** | Supabase JS & Supabase CLI | `^2.110.0` / `3.5.0` | PostgreSQL + PostgREST + Local Docker Stack |
| **State Management** | Vue Composables + DI | — | Pinia `^3.0.4` đã đăng ký nhưng nghiệp vụ dùng composables |
| **Lint & Format** | Oxlint + ESLint 10 + Prettier 3.8 | `~1.69.0` / `^10.5.0` / `3.8.4` | Không `;`, single quotes, `printWidth: 100` |
| **Deploy** | Vercel | — | SPA rewrite trong `vercel.json` |
| **Runtime** | Node.js | `^22.18.0 \|\| >=24.12.0` | Theo `engines` trong `package.json` |

---

## 2. Cấu trúc thư mục & Chỉ mục file

```text
tennis-elo/
├── index.html                                # Entry HTML (mount #app)
├── package.json                              # Scripts (dev/build/lint/db:*) & dependencies
├── vercel.json                               # Cấu hình SPA rewrite cho Vercel
├── vite.config.ts                            # Cấu hình Vite, Vue, DevTools, Tailwind v4, alias '@'
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── eslint.config.ts / .oxlintrc.json / .prettierrc.json / .editorconfig
├── .env.example                              # Mẫu biến môi trường (Supabase + Admin PIN)
├── supabase-migration.sql                    # SQL tổng hợp tham khảo cho toàn bộ schema
├── README.md                                 # Hướng dẫn nhanh cài đặt, chạy dev & migration
├── docs/
│   └── PROJECT_INDEX.md                      # Tài liệu kỹ thuật & chỉ mục dự án (file này)
├── scripts/
│   └── sync-local-env.mjs                    # Đồng bộ `.env.development.local` từ `supabase status`
├── supabase/
│   ├── config.jsonc                          # Cấu hình Supabase Local Stack
│   ├── seed.sql                              # Dữ liệu mẫu cho môi trường dev local
│   └── migrations/
│       ├── 20261204145013_initial_schema.sql
│       ├── 20261204160458_matches_session_fk_on_delete_set_null.sql
│       ├── 20261205131500_add_player_avatar.sql
│       ├── 20261205140000_add_tournaments_table.sql
│       ├── 20261205143500_tournaments_nullable_columns.sql
│       └── 20261205144500_add_player_bio.sql
├── public/
│   └── favicon.ico
└── src/
    ├── main.ts                               # Khởi tạo app, Pinia, Router, Inject DataStore (Supabase)
    ├── App.vue                               # Root shell (<RouterView /> + scrollbar CSS)
    ├── assets/
    │   ├── main.css                          # Import Tailwind v4 + base.css + nền #020617
    │   ├── base.css                          # CSS variables & reset
    │   └── logo.svg                          # (Boilerplate chưa dùng)
    ├── domain/                               # Tầng Domain thuần (không phụ thuộc Vue/DB)
    │   ├── types.ts                          # Player, MatchRecord, BatchSession, Season, Tournament...
    │   └── constants.ts                      # Hằng số Elo, khóa LocalStorage, Guest helpers, DEFAULT_PLAYERS
    ├── utils/
    │   └── supabase.ts                       # Khởi tạo Supabase client từ biến môi trường VITE_*
    ├── data/                                 # Tầng Persistence (Repository Pattern + DI)
    │   ├── types.ts                          # DataStore & 5 Repositories + InjectionKey
    │   ├── provider.ts                       # provideDataStore() / useDataStore()
    │   ├── supabase/
    │   │   └── supabaseDataStore.ts          # Triển khai DataStore bằng Supabase (ĐANG DÙNG)
    │   └── local/
    │       └── localDataStore.ts             # Triển khai DataStore bằng localStorage (dự phòng/dev)
    ├── services/                             # Tầng Business Logic thuần (Pure Functions)
    │   ├── elo.ts                            # Tính/hoàn tác Elo, recalculateAll, monthly gain, latest session trend
    │   ├── format.ts                         # Format ngày/giờ/tháng local, quý, avatar initials & gradient
    │   └── image.ts                          # Cắt vuông & nén ảnh đại diện sang JPEG base64 (< 1 MB)
    ├── composables/                          # Tầng Application State & Orchestration
    │   ├── useAdminAuth.ts                   # Xác thực Admin PIN 6 số (24h localStorage)
    │   ├── useAdminManager.ts                # Toàn bộ CRUD + Recalculate Elo cho AdminView
    │   ├── useInfiniteList.ts                # IntersectionObserver phân trang cuộn vô hạn
    │   ├── useLeaderboard.ts                 # State & nghiệp vụ cho HomeView & BatchUpdateView
    │   ├── usePlayersManager.ts              # State & CRUD tuyển thủ cho PlayersView
    │   └── useSeasonsManager.ts              # State & CRUD mùa giải + buổi chơi cho SeasonsView
    ├── router/
    │   └── index.ts                          # 6 routes + navigation guard `requiresAdmin`
    ├── components/
    │   ├── AdminPinPad.vue                   # Bàn phím PIN 6 số kiểu ngân hàng (lazy-loaded)
    │   ├── PlayerAvatar.vue                  # Hiển thị ảnh avatar base64 hoặc initials + gradient
    │   ├── admin/
    │   │   ├── AdminPlayersTab.vue           # Tab quản lý Tuyển thủ
    │   │   ├── AdminSeasonsTab.vue           # Tab quản lý Mùa giải (mở rộng 2 cấp Buổi → Trận)
    │   │   ├── AdminSessionsTab.vue          # Tab quản lý Buổi chơi (chốt buổi & offline)
    │   │   ├── AdminMatchesTab.vue           # Tab quản lý Trận đấu
    │   │   ├── AdminMatchModal.vue           # Modal thêm/sửa Trận đấu dùng chung trong Admin
    │   │   ├── AdminSessionMatchesList.vue   # Danh sách trận lồng trong từng Buổi chơi
    │   │   └── AdminTournamentsTab.vue       # Tab quản lý Lịch sử Giải đấu
    │   └── (HelloWorld/TheWelcome/WelcomeItem/icons)  # Boilerplate template chưa dùng
    ├── views/
    │   ├── HomeView.vue                      # Trang chủ: BXH, Top Tháng, Trận đấu, Chi tiết Tay Vợt
    │   ├── AdminView.vue                     # Trang Quản trị tổng hợp (/admin)
    │   ├── BatchUpdateView.vue               # Trang chốt buổi chơi & phạt offline theo ngày
    │   ├── SeasonsView.vue                   # Trang quản lý Mùa giải & danh sách Buổi chơi
    │   ├── PlayersView.vue                   # Trang quản lý Tuyển thủ (CRUD)
    │   └── AboutView.vue                     # (Boilerplate chưa dùng)
    └── stores/
        └── counter.ts                        # (Boilerplate Pinia chưa dùng)
```

---

## 3. Kiến trúc hệ thống & Dependency Injection

Dự án tuân theo **Clean Layered Architecture** kết hợp **Dependency Injection (Vue `provide`/`inject`)** để tách biệt hoàn toàn UI, nghiệp vụ thuần và tầng cơ sở dữ liệu.

```mermaid
flowchart TD
    subgraph UI["Presentation Layer (src/views & src/components)"]
        HV["HomeView.vue"]
        AV["AdminView.vue + admin/*"]
        BV["BatchUpdateView.vue"]
        SV["SeasonsView.vue"]
        PV["PlayersView.vue"]
    end

    subgraph APP["Application State Layer (src/composables)"]
        UL["useLeaderboard()"]
        UAM["useAdminManager()"]
        UA["useAdminAuth()"]
        UIL["useInfiniteList()"]
        US["useSeasonsManager()"]
        UP["usePlayersManager()"]
    end

    subgraph CORE["Pure Logic & Domain Layer"]
        SVC["src/services/elo.ts, format.ts, image.ts"]
        DOM["src/domain/types.ts & constants.ts"]
    end

    subgraph DATA["Data / Persistence Layer (src/data)"]
        PROV["provider.ts (DataStoreKey DI)"]
        IFACE["DataStore Interface (5 Repositories)"]
        SUPA["supabaseDataStore.ts (Active)"]
        LOCAL["localDataStore.ts (Fallback)"]
    end

    subgraph EXT["Storage Backends"]
        PG[("Supabase PostgreSQL")]
        LS[("Browser localStorage")]
    end

    HV --> UL
    HV --> UA
    HV --> UIL
    AV --> UAM
    AV --> UA
    BV --> UL
    SV --> US
    PV --> UP

    UL --> SVC
    UAM --> SVC
    US --> SVC
    UL --> PROV
    UAM --> PROV
    US --> PROV
    UP --> PROV

    SVC --> DOM
    PROV --> IFACE
    IFACE -.-> SUPA
    IFACE -.-> LOCAL

    SUPA --> PG
    LOCAL --> LS
    UA -. "Admin PIN 24h" .-> LS
    UL -. "Batch draft 24h" .-> LS
```

### Quy tắc phụ thuộc giữa các tầng

1. **`src/domain/`**: Không import từ bất kỳ tầng nào khác; chỉ chứa interface và hằng số.
2. **`src/services/`**: Chỉ import từ `src/domain/` hoặc các file khác trong `src/services/`. Toàn bộ là **pure functions** (clone dữ liệu trước khi xử lý, không gọi API, không chạm Vue reactivity).
3. **`src/data/`**: Định nghĩa contract (`DataStore`) và triển khai cụ thể. Injection đăng ký duy nhất tại `src/main.ts` (`provideDataStore(app, createSupabaseDataStore())`).
4. **`src/composables/`**: Nhận `DataStore` qua `useDataStore()`, điều phối state reactive, chống double-click bằng các cờ loading (`isSaving`, `deletingId`, `matchSubmitLoading`, `avatarUpdating`, `profileUpdating`...) và thực hiện compensating rollback nếu thao tác nhiều bảng bị lỗi giữa chừng.
5. **`src/views/` & `src/components/`**: Chỉ giữ UI-local state (đóng/mở modal, toast, form tạm, hover biểu đồ) và gọi actions từ composables.

---

## 4. Bản đồ Route, Màn hình & Luồng người dùng

### 4.1. Danh sách Route (`src/router/index.ts`)

| Path | Route Name | Component | Loading | Bảo vệ Admin | Query Params hỗ trợ |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/` | `home` | `HomeView.vue` | Eager | Không | `?tab=leaderboard \| monthly_gain \| matches`, `?adminLogin=1&redirect=...` |
| `/admin` | `admin` | `AdminView.vue` | Lazy | **Có** (`requiresAdmin`) | — |
| `/batch-update` | `batch-update` | `BatchUpdateView.vue` | Lazy | **Có** (`requiresAdmin`) | `?season=<season_id>` |
| `/seasons` | `seasons` | `SeasonsView.vue` | Lazy | **Có** (`requiresAdmin`) | — |
| `/players` | `players` | `PlayersView.vue` | Lazy | **Có** (`requiresAdmin`) | — |
| `/about` | `about` | `AboutView.vue` | Lazy | Không | _(Template dư)_ |

> Khi người dùng chưa đăng nhập Admin truy cập route có `meta.requiresAdmin`, navigation guard tự động chuyển về `/?adminLogin=1&redirect=<fullPath>` để mở modal nhập PIN 6 số; nhập đúng PIN sẽ chuyển thẳng tới đích.

### 4.2. Sơ đồ điều hướng chính

```mermaid
flowchart LR
    HOME["/ (HomeView)<br/>Hạng | Top Tháng | Trận đấu"]
    ADMIN["/admin (AdminView)<br/>Tuyển thủ | Mùa giải | Buổi chơi | Trận đấu | Giải đấu"]
    BATCH["/batch-update<br/>(BatchUpdateView)"]
    SEASONS["/seasons<br/>(SeasonsView)"]
    PLAYERS["/players<br/>(PlayersView)"]

    HOME -- "Header: Admin (sau khi nhập PIN)" --> ADMIN
    HOME -- "FAB (+) [Admin] -> Ghi nhận nhanh / Chốt buổi" --> BATCH
    ADMIN -- "Về trang chủ" --> HOME
    BATCH -- "Bottom Bar" --> HOME
    BATCH -- "Bottom Bar" --> PLAYERS
    BATCH -- "Bottom Bar" --> SEASONS
    SEASONS -- "+ Buổi chơi (?season=id)" --> BATCH
```

### 4.3. Chi tiết các màn hình chính

#### A. `HomeView.vue` (`/`)
- **Tải dữ liệu hai pha (Fast First Paint):** `initLeaderboard()` chỉ tải `players` để hiển thị ngay BXH; `ensureSecondaryLoaded()` tải nền song song `matches`, `seasons`, `sessions`, `tournaments` (có deduplicate in-flight promise).
- **Header:** Logo CLB ("BangLang Tennis Club - Since 2024"), nút đăng nhập/mở trang **Admin** (và nút đăng xuất khi đang ở quyền Admin), nút **Reset dữ liệu mặc định** (chỉ hiển thị ở môi trường `dev`).
- **3 Tab chính (Bottom Navigation Bar):**
  - `Hạng` (`leaderboard`): Thanh điều khiển 1 hàng gọn (Tìm kiếm + Sắp xếp), danh sách tay vợt kèm hạng, avatar (`PlayerAvatar`), số trận/tỷ lệ thắng, Elo và **xu hướng Elo so với buổi chơi gần nhất** (`getLatestSessionTrend`).
  - `Top Tháng` (`monthly_gain`): Thanh chọn tháng `‹ Tháng MM/YYYY ›` + nút `Tháng này` + dải pill tháng cuộn ngang (ẩn nếu chỉ có 1 tháng), tổng kết tháng và danh sách xếp hạng tăng Elo trong tháng.
  - `Trận đấu` (`matches`): Danh sách trận gom nhóm theo ngày, phân trang tự động bằng `useInfiniteList` (5 ngày/lượt).
- **FAB (+) — Chỉ hiển thị khi là Admin:** Mở Quick Add Sheet để ghi nhận nhanh trận đấu, hủy trận trong ngày hoặc xác nhận chốt buổi (`submitMatchDayUpdate`) / chuyển sang `/batch-update`.
- **Modal Chi tiết Tay Vợt (`showDetailModal`):**
  - Header: Avatar (Admin chạm để mở sheet **Chụp ảnh mới / Tải ảnh từ thư viện / Xóa ảnh đại diện**), tên tay vợt (Admin có nút `✎` mở modal sửa tên & tiểu sử), hạng hiện tại, ngày gia nhập.
  - Lưới thống kê 3 ô: Elo (hiện tại/gốc), Thắng–Thua (tổng trận), Tỷ lệ thắng (hiệu số).
  - **📋 Tiểu sử**: Hiển thị **⚡ Điểm mạnh** và **🎾 Lối chơi** (chỉ hiện với người xem khi có nội dung; Admin luôn thấy nút `+ Thêm` / `Sửa`).
  - **🏆 Thành tích**: Chỉ hiển thị khi tay vợt có ít nhất 1 giải thưởng từ bảng `tournaments`. Gộp gọn trong 1 thẻ gồm bộ đếm huy chương (`🥇 🥈 🥉 ⭐`), mỗi giải 1 hàng (biểu tượng, tên giải, `Đơn`/`Đôi`, `MVP`, đồng đội/địa điểm, ngày tổ chức), mặc định 3 giải gần nhất kèm nút mở rộng/thu gọn.
  - **Biểu đồ Elo (SVG)** tương tác chạm/hover xem từng mốc điểm.
  - **Lịch sử đấu gần đây (5 trận gần nhất)**: Sắp xếp mới nhất trước, hiển thị kết quả (`Thắng`/`Thua`), ngày đấu, tỷ số, biến động Elo, **Đồng đội** (nếu đánh đôi, hỗ trợ khách `Vãng lai`) và **Đối phương**.

#### B. `AdminView.vue` (`/admin`)
- Giao diện responsive (desktop rộng + mobile), nút **Tính lại Elo toàn hệ thống** (`recalculateAllElo`), 6 tab lazy-loaded qua `defineAsyncComponent`:
  1. **Tuyển thủ (`AdminPlayersTab.vue`)**: Tìm kiếm, thêm/sửa/xóa tuyển thủ.
  2. **Mùa giải (`AdminSeasonsTab.vue`)**: CRUD mùa giải, mở rộng 2 cấp **Mùa giải → Buổi chơi → Trận đấu** (chỉnh sửa/xóa trực tiếp buổi chơi và trận đấu bên trong).
  3. **Buổi chơi (`AdminSessionsTab.vue`)**: Tạo/sửa/xóa buổi chơi, đánh dấu thành viên `Offline (-0.25)`, xem các trận thuộc buổi.
  4. **Trận đấu (`AdminMatchesTab.vue` + `AdminMatchModal.vue`)**: Lọc theo ngày/tìm kiếm, thêm/sửa/xóa trận đấu (tự đồng bộ Elo & buổi chơi).
  5. **Giải đấu (`AdminTournamentsTab.vue`)**: Quản lý lịch sử giải đấu trong quá khứ (tên giải, thời gian, địa điểm, loại giải `Không rõ / Đánh đơn / Đánh đôi`, Giải nhất/nhì/ba chọn từ bảng `players`, Tournament MVP). Toàn bộ các trường đều nullable; giải đôi cho phép chọn 0, 1 hoặc 2 người (hỗ trợ trường hợp đồng đội là người ngoài hệ thống).
  6. **Reset Elo (`AdminEloResetsTab.vue`)**: Cài đặt các mốc ngày reset Elo (mặc định đặt lại `6.0`). Khi tạo/sửa/xóa mốc reset, toàn bộ điểm Elo được tính lại tự động theo mốc reset gần nhất mà vẫn giữ nguyên lịch sử trận đấu/buổi chơi và `initial_score`.

#### C. `BatchUpdateView.vue`, `SeasonsView.vue`, `PlayersView.vue`
- Các màn hình mobile chuyên biệt được giữ lại (đều bảo vệ bằng `requiresAdmin`) phục vụ thao tác nhanh trên điện thoại: chốt buổi có tự động lưu nháp 24h (`BatchUpdateView`), quản lý mùa giải (`SeasonsView`), quản lý tuyển thủ (`PlayersView`).

---

## 5. Mô hình dữ liệu & Cơ sở dữ liệu (Supabase / LocalStorage)

### 5.1. Sơ đồ quan hệ thực thể (ER Diagram)

```mermaid
erDiagram
    SEASONS ||--o{ SESSIONS : "season_id (nullable)"
    SESSIONS ||--o{ MATCHES : "session_id (nullable, ON DELETE SET NULL)"
    PLAYERS ||--o{ TOURNAMENTS : "mvp_id (nullable, ON DELETE SET NULL)"
    PLAYERS }o..o{ MATCHES : "winner_ids / loser_ids (JSONB array)"
    PLAYERS }o..o{ SESSIONS : "changes[].member_id (JSONB array)"
    PLAYERS }o..o{ TOURNAMENTS : "first/second/third_place_ids (JSONB array)"

    PLAYERS {
        text _id PK "UNIQUE; p01..p08 hoặc p_<timestamp>"
        text name "Tên tuyển thủ"
        numeric current_score "Elo hiện tại (hiện không giới hạn trần/sàn)"
        numeric initial_score "Elo ban đầu (mặc định 6.0)"
        timestamptz created_at "ISO timestamp"
        int matches_played "Tổng trận đã đấu"
        int wins "Số trận thắng"
        int losses "Số trận thua"
        jsonb history "Mảng number[] lịch sử điểm Elo"
        text avatar_url "Nullable, base64 data URI <= 1 MiB"
        text strengths "Nullable, Điểm mạnh"
        text play_style "Nullable, Lối chơi"
    }

    SEASONS {
        text _id PK "UNIQUE; season_<timestamp>"
        text name "Tên mùa giải"
        date start_date "YYYY-MM-DD"
        date end_date "YYYY-MM-DD"
        text description "Mô tả (nullable)"
        timestamptz created_at "ISO timestamp"
    }

    SESSIONS {
        text _id PK "UNIQUE; session_<timestamp>"
        timestamptz date "ISO ngày buổi chơi"
        text quarter "VD: 2026-Q4"
        text note "Ghi chú buổi chơi"
        jsonb changes "Mảng BatchSessionChange[]"
        text season_id FK "Tham chiếu seasons._id"
    }

    MATCHES {
        text id PK "m_<timestamp>"
        jsonb winner_ids "string[] (có thể chứa guest_*)"
        jsonb winner_names "string[]"
        jsonb loser_ids "string[] (có thể chứa guest_*)"
        jsonb loser_names "string[]"
        text score "VD: 6-4, 7-6"
        numeric elo_change "Mặc định 0.25"
        timestamptz played_at "ISO timestamp"
        text session_id FK "Tham chiếu sessions._id ON DELETE SET NULL"
        text winner_id "Legacy compat (nullable)"
        text winner_name "Legacy compat (nullable)"
        text loser_id "Legacy compat (nullable)"
        text loser_name "Legacy compat (nullable)"
    }

    TOURNAMENTS {
        text _id PK "tour_<timestamp>"
        text name "Nullable, tên giải"
        date held_date "Nullable, ngày tổ chức (YYYY-MM-DD)"
        text location "Nullable, địa điểm"
        text type "Nullable, check ('singles', 'doubles')"
        jsonb first_place_ids "Nullable, string[] (0..1 đơn / 0..2 đôi)"
        jsonb first_place_names "Nullable, string[]"
        jsonb second_place_ids "Nullable, string[]"
        jsonb second_place_names "Nullable, string[]"
        jsonb third_place_ids "Nullable, string[]"
        jsonb third_place_names "Nullable, string[]"
        text mvp_id FK "Nullable, tham chiếu players._id ON DELETE SET NULL"
        text mvp_name "Nullable, tên MVP"
        timestamptz created_at "Nullable, ISO timestamp"
    }

    ELO_RESETS {
        text _id PK "reset_<timestamp>"
        date reset_date "UNIQUE, ngày bắt đầu áp dụng (YYYY-MM-DD)"
        numeric reset_score "Điểm Elo đặt lại (mặc định 6.0)"
        text note "Ghi chú"
        timestamptz created_at "ISO timestamp"
    }
```

### 5.2. Danh sách Migration (`supabase/migrations/`)

| File Migration | Nội dung |
| :--- | :--- |
| `20261204145013_initial_schema.sql` | Tạo 4 bảng gốc (`players`, `seasons`, `sessions`, `matches`), indexes, grants cho `anon`/`authenticated`, bật RLS + policies |
| `20261204160458_matches_session_fk_on_delete_set_null.sql` | Đổi FK `matches.session_id → sessions._id` sang `ON DELETE SET NULL` |
| `20261205131500_add_player_avatar.sql` | Thêm cột `players.avatar_url` và check constraint `<= 1048576` bytes (1 MiB) |
| `20261205140000_add_tournaments_table.sql` | Tạo bảng `public.tournaments`, indexes (`held_date`, `mvp_id`), grants, bật RLS + policy |
| `20261205143500_tournaments_nullable_columns.sql` | Bỏ ràng buộc `NOT NULL` trên toàn bộ cột của `public.tournaments` (trừ khóa chính `_id`) |
| `20261205144500_add_player_bio.sql` | Thêm 2 cột nullable `strengths` và `play_style` vào `public.players` |
| `20261227150000_add_elo_resets_table.sql` | Tạo bảng `public.elo_resets` (`reset_date` unique, `reset_score` mặc định `6.0`), grants, bật RLS + policy |

### 5.3. Danh sách khóa `localStorage`

| Khóa trong `localStorage` | Nguồn | Khi nào được sử dụng |
| :--- | :--- | :--- |
| `tennis_elo_players_v1` | `constants.ts` | Khi inject `createLocalDataStore()` |
| `tennis_elo_matches_v1` | `constants.ts` | Khi inject `createLocalDataStore()` |
| `tennis_elo_sessions_v1` | `constants.ts` | Khi inject `createLocalDataStore()` |
| `tennis_elo_seasons_v1` | `constants.ts` | Khi inject `createLocalDataStore()` |
| `tennis_elo_tournaments_v1` | `constants.ts` | Khi inject `createLocalDataStore()` |
| `tennis_elo_elo_resets_v1` | `constants.ts` | Khi inject `createLocalDataStore()` |
| `tennis_elo_batch_draft_v1_<YYYY-MM-DD>` | `constants.ts` | **Luôn dùng** để lưu nháp `note` & `offlineIds` trên `BatchUpdateView` trong 24h |
| `tennis_elo_admin_auth_v1` | `useAdminAuth.ts` | **Luôn dùng** để lưu phiên đăng nhập Admin (`{ expiresAt }`) trong 24h |

---

## 6. Nghiệp vụ & Công thức tính Elo

Toàn bộ luật tính điểm nằm tập trung tại `src/domain/constants.ts` và `src/services/elo.ts`.

### 6.1. Các hằng số cốt lõi (`src/domain/constants.ts`)

```ts
export const ELO_PER_MATCH = 0.25   // Điểm cộng/trừ cố định mỗi trận
export const OFFLINE_PENALTY = 0.25 // Điểm phạt nghỉ 1 buổi
export const MIN_SCORE: number | null = null // Tạm thời bỏ sàn điểm Elo (trước đây: 5.0)
export const MAX_SCORE: number | null = null // Tạm thời bỏ trần điểm Elo
export const DEFAULT_RESET_SCORE = 6.0        // Điểm Elo mặc định khi reset
export const GUEST_ID_PREFIX = 'guest_'
export const GUEST_NAME = 'Vãng lai'
```

- **Điểm khởi tạo mặc định:** `6.0` (cho 8 thành viên seed trong `DEFAULT_PLAYERS` và form thêm thành viên mới).
- **Làm tròn:** Mọi phép tính Elo làm tròn 2 chữ số thập phân bằng `round2(n) = Math.round(n * 100) / 100`.

### 6.2. Ghi nhận trận đấu (`computeMatchResult`) & Chốt buổi (`computeBatchSession`)

- **Khi lưu trận (`submitMatch`):**
  - Mỗi người thắng (`+0.25`), mỗi người thua (`-0.25`), không chia đôi điểm khi đánh đôi (trần/sàn `MIN_SCORE`/`MAX_SCORE` đang tạm tắt).
  - Khách `guest_*` (`Vãng lai`) chỉ lưu tên trong bản ghi trận đấu, không tính Elo/thống kê.
  - Tự động tạo hoặc cập nhật `BatchSession` của ngày tương ứng **trước** khi chèn `match` (đảm bảo khóa ngoại `session_id`).
- **Khi chốt buổi (`computeBatchSession` — idempotent, chống trừ 2 lần):**
  - Người có đánh (`offline: false`): chỉ ghi snapshot vào `session.changes`, **không** cộng/trừ lại Elo.
  - Người nghỉ (`offline: true`): trừ `-0.25` (trần/sàn đang tạm tắt) và cập nhật `history`. Nếu sửa lại buổi cùng ngày, hàm so sánh với `existingSession` để giữ nguyên hoặc hoàn tác phạt offline chính xác.

### 6.3. Hoàn tác, Tính lại toàn bộ, Top Tháng & Xu hướng buổi gần nhất

1. **Hủy trận đấu (`reverseMatchResult`):** Replay lại timeline từ `initial_score` (hoặc hậu tố từ `scoreBefore` cho dữ liệu cũ) để đảm bảo chính xác tuyệt đối ngay cả khi bật lại giới hạn `MIN_SCORE`/`MAX_SCORE` hoặc hủy trận cũ không phải trận mới nhất.
2. **Xóa buổi chơi (`reverseBatchSession`):** Tách `matches.session_id = null` qua `clearSession()`, hoàn tác điểm phạt các entry `offline === true` (bỏ qua nếu buổi nằm trước mốc reset mới nhất) và xóa bản ghi buổi chơi.
3. **Mốc ngày Reset Elo (`getLatestEloReset` & `elo_resets`):** Mỗi khi tạo/sửa/xóa mốc ngày reset trong `/admin` (tab **Reset Elo**), hệ thống chạy `recalculateAllPlayers` với danh sách `eloResets`. Trong timeline, sự kiện `reset` luôn chạy trước trận đấu/offline cùng ngày (`priority = 0`), đặt lại điểm về `reset_score` (mặc định `6.0`) và làm mới mảng `history` từ mốc đó. Các trận đấu/buổi chơi trước mốc reset vẫn được lưu lịch sử và cộng thống kê trận/thắng/thua nhưng không ảnh hưởng điểm Elo hiện tại.
4. **Tính lại toàn hệ thống (`recalculateAllPlayers`):** Reset mọi thành viên về `initial_score` và replay toàn bộ `matches` + các mục `offline` trong `sessions` + các mốc `eloResets` theo đúng thứ tự thời gian (`day` → `priority` → `timestamp` → `orderKey`).
5. **Top tăng Elo theo tháng (`computeMonthlyEloGains`):** Tính tổng biến động Elo thực tế (`earnedDelta` — bỏ qua bước nhảy do reset), số trận thắng/thua và số buổi offline của từng thành viên trong tháng `YYYY-MM` được chọn.
6. **Xu hướng buổi gần nhất (`computeLatestSessionTrends`):** Tìm ngày hoạt động gần nhất (từ `matches` và `sessions`, bỏ qua nếu trước mốc reset mới nhất), tính tổng biến động Elo của từng tay vợt trong riêng ngày đó; trả về `null` (hiển thị `-`) nếu tay vợt không tham gia buổi đó.

---

## 7. Tham chiếu API nội bộ (Services, Repositories, Composables)

### 7.1. Pure Services

- **`src/services/elo.ts`**:
  - `getLatestEloReset(eloResets?)`
  - `previewBatchElo(entry)`
  - `computeBatchSession(players, entries, opts)`
  - `reverseBatchSession(players, session, eloResets?)`
  - `computeMatchResult(players, winnerIds, loserIds, opts)`
  - `reverseMatchResult(players, match, context?)`
  - `recalculateAllPlayers(players, matches, sessions, eloResets?)`
  - `computeMonthlyEloGains(players, matches, sessions, monthKey, eloResets?)`
  - `computeLatestSessionTrends(players, matches, sessions, eloResets?)`
- **`src/services/format.ts`**:
  - Ngày/giờ local (tránh lệch UTC+7): `parseLocalDate`, `toLocalDateString`, `localDateToIso`, `toLocalDateTimeInput`, `formatDate`, `formatDateTime`, `formatRelativeDate`, `getQuarter`, `toLocalMonthString`, `formatMonthYear`, `shiftMonth`.
  - Avatar fallback: `getInitials(name)`, `getAvatarGradient(name)`.
- **`src/services/image.ts`**:
  - `compressAvatarToBase64(file, maxBytes?)`: tự cắt vuông trung tâm và giảm kích thước/chất lượng JPEG tuần tự (`512 → 192px`, `0.85 → 0.36`) cho đến khi nhỏ hơn `950 KB` (`< 1 MB`).

### 7.2. DataStore Contract (`src/data/types.ts`)

- `store.players`: `getAll()`, `saveAll(players)` (atomic `upsert`), `create(player)`, `update(player)`, `updateAvatar(id, avatarUrl)`, `updateProfile(id, { name, strengths, play_style })`, `remove(id)`
- `store.sessions`: `getAll()`, `add(session)`, `update(session)`, `remove(id)`
- `store.matches`: `getAll()`, `add(match)`, `update(match)`, `remove(id)`, `clearSession(sessionId)`
- `store.seasons`: `getAll()`, `create(season)`, `update(season)`, `remove(id)`
- `store.tournaments`: `getAll()`, `create(tournament)`, `update(tournament)`, `remove(id)`
- `store.eloResets`: `getAll()`, `create(reset)`, `update(reset)`, `remove(id)`

### 7.3. Composables

| Composable | Vai trò |
| :--- | :--- |
| `useLeaderboard()` | State & hành động chính cho `HomeView` và `BatchUpdateView` (tải 2 pha, ghi/hủy trận, chốt buổi, đổi avatar, đổi tên & tiểu sử, Top Tháng, xu hướng buổi gần nhất) |
| `useAdminAuth()` | Xác thực PIN 6 chữ số (`checkAdminAuth`, `login`, `logout`, `isAuthenticated`, `isDefaultPin`), hết hạn sau 24 giờ |
| `useAdminManager()` | Điều phối toàn bộ CRUD cho 6 tab trong `AdminView` + `recalculateAllElo()` kèm compensating rollback |
| `useInfiniteList(source, opts)` | Phân trang cuộn vô hạn dựa trên `IntersectionObserver` (dùng cho tab Trận đấu) |
| `usePlayersManager()` | State & CRUD tuyển thủ cho `PlayersView` |
| `useSeasonsManager()` | State & CRUD mùa giải + buổi chơi cho `SeasonsView` |

---

## 8. Hướng dẫn cài đặt, chạy dev, migration & deploy

### 8.1. NPM Scripts (`package.json`)

| Lệnh | Mô tả |
| :--- | :--- |
| `npm install` | Cài đặt toàn bộ dependencies |
| `npm run db:setup` | Khởi động Supabase Local Stack và sinh `.env.development.local` |
| `npm run db:start` / `db:stop` / `db:status` | Khởi động / dừng / xem trạng thái Supabase local |
| `npm run db:reset` | Reset DB local, chạy lại toàn bộ migration và `supabase/seed.sql` |
| `npm run db:env` | Đồng bộ lại `.env.development.local` từ trạng thái Supabase local |
| `npm run dev` | Khởi chạy Vite dev server (HMR) + Vue DevTools |
| `npm run type-check` | Kiểm tra kiểu TypeScript cho `.ts` và `.vue` bằng `vue-tsc --build` |
| `npm run build` | Chạy song song `type-check` và `vite build` ra `dist/` |
| `npm run preview` | Xem trước bản build production tại local |
| `npm run lint` | Chạy `oxlint . --fix` và `eslint . --fix --cache` |
| `npm run format` | Format code trong `src/` bằng Prettier |

### 8.2. Quy trình Migration Supabase

```sh
# 1. Tạo file migration mới (đặt timestamp lớn hơn migration mới nhất trong supabase/migrations/)
# 2. Áp dụng lên Local Supabase (không mất dữ liệu)
npx supabase migration up

# 3. Kiểm tra diff / dry-run và đẩy lên Remote Supabase (production)
npx supabase db push --remote --dry-run
npx supabase db push --remote --yes

# 4. Đối chiếu trạng thái Local & Remote
npx supabase migration list
npx supabase migration list --remote
```

### 8.3. Quy ước Code Style & Triển khai

- **Prettier:** `semi: false`, `singleQuote: true`, `printWidth: 100`.
- **TypeScript Strict Indexing:** `noUncheckedIndexedAccess: true` → luôn kiểm tra phần tử mảng trước khi sử dụng.
- **Chuyển đổi DataStore:** Đổi `createSupabaseDataStore()` ↔ `createLocalDataStore()` tại `src/main.ts` khi cần chạy hoàn toàn offline.
- **Vercel Deploy:** File `vercel.json` đã định nghĩa SPA rewrite `/(.*) -> /index.html`. Cấu hình các biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ADMIN_PIN` trong Project Settings trên Vercel.

---

## 9. Hướng dẫn mở rộng & bảo trì (How-To Guides)

### 9.1. Thay đổi quy tắc tính Elo
1. Chỉnh hằng số trong `src/domain/constants.ts` (nếu đổi hệ số `0.25`, phạt offline, hoặc bật/tắt `MIN_SCORE`/`MAX_SCORE` — hiện đang để `null` để tạm bỏ trần và sàn).
2. Nếu nâng cấp lên Elo động (K-factor theo chênh lệch điểm): cập nhật `computeMatchResult()`, `reverseMatchResult()`, `recalculateAllPlayers()` và `computeBatchSession()` trong `src/services/elo.ts` — tầng `data/` và UI không cần sửa nếu giữ nguyên chữ ký DTO.

### 9.2. Thêm cột dữ liệu mới cho một bảng (ví dụ: `players` hoặc `tournaments`)
1. Tạo migration mới trong `supabase/migrations/` (và đồng bộ vào `supabase-migration.sql`).
2. Chạy `npx supabase migration up` (local) và `npx supabase db push --remote --yes` (production).
3. Cập nhật interface trong `src/domain/types.ts`.
4. Cập nhật payload tường minh trong `src/data/supabase/supabaseDataStore.ts` và `src/data/local/localDataStore.ts`.
5. Cập nhật composable và UI tương ứng.

### 9.3. Thêm một tab/màn hình mới
1. Định nghĩa model trong `src/domain/types.ts` và logic thuần trong `src/services/`.
2. Thêm repository (nếu có bảng mới) vào `DataStore` (`src/data/types.ts` + 2 implementation).
3. Tạo composable hoặc mở rộng `useAdminManager` / `useLeaderboard`.
4. Tạo component/view và dùng `defineAsyncComponent` (hoặc lazy route trong `src/router/index.ts`) để giữ bundle khởi tạo nhỏ gọn.

---

## 10. Rủi ro, Edge Cases & Nợ kỹ thuật cần lưu ý

### Đã xử lý hoàn toàn
1. ~~Thứ tự ghi FK ngược khi tạo trận đầu tiên trong ngày~~ — **[ĐÃ XỬ LÝ]** (`session` luôn ghi trước `match`).
2. ~~Xóa buổi chơi bị chặn bởi FK từ `matches`~~ — **[ĐÃ XỬ LÝ]** (migration `ON DELETE SET NULL` + `matches.clearSession()`).
3. ~~Nút Reset dữ liệu mặc định hiển thị trên production~~ — **[ĐÃ XỬ LÝ]** (ẩn hoàn toàn ngoài môi trường `DEV`).
4. ~~Trừ điểm Offline nhiều lần khi submit Batch Update 2 lần cùng ngày~~ — **[ĐÃ XỬ LÝ]** (`computeBatchSession` idempotent).
5. ~~Ghi nhiều bảng thiếu rollback & `saveAll` gửi N request song song~~ — **[ĐÃ XỬ LÝ]** (`players.saveAll` dùng 1 `upsert` atomic + compensating rollback).
6. ~~Edge case hoàn tác trận đấu ở sàn `5.0` hoặc hủy trận cũ~~ — **[ĐÃ XỬ LÝ]** (replay timeline trong `reverseMatchResult` + `recalculateAllPlayers`).
7. ~~Sai lệch múi giờ UTC vs UTC+7~~ — **[ĐÃ XỬ LÝ]** (chuẩn hóa bằng `parseLocalDate`, `toLocalDateString`, `localDateToIso`).
8. ~~Thiếu `.order()` khi query `matches` / `tournaments`~~ — **[ĐÃ XỬ LÝ]**.
9. ~~Hardcode key Supabase & thiếu phân quyền cơ bản~~ — **[ĐÃ XỬ LÝ]** (đã chuyển sang biến môi trường `VITE_*` và thêm cổng Admin PIN 6 số 24h + route guards).
10. ~~Khó truy cập quản lý từ trang chủ~~ — **[ĐÃ XỬ LÝ]** (đã có nút **Admin** ngay trên header `HomeView` dẫn vào `/admin` quản lý toàn bộ 5 mục).

### Còn lại cần cân nhắc khi mở rộng (Mức độ trung bình / thấp)
1. **Bảo mật RLS tầng server:** Hiện tại cổng Admin PIN hoạt động ở phía client (`localStorage`), còn Supabase RLS vẫn cho phép role `anon` đọc/ghi. Nếu CLB muốn chống ghi trực tiếp qua API key từ bên ngoài, nên nâng cấp sang Supabase Auth (email/password cho Admin) và siết RLS policy theo `authenticated` + `app_metadata.role = 'admin'`.
2. **Định dạng khóa chính trên Production vs Local:** Trên Supabase Cloud hiện có sẵn cột `id` (PK cũ tạo qua Dashboard) song song với `UNIQUE (_id)`, trong khi DB Local dùng `_id` làm PK trực tiếp. Mọi truy vấn trong app đều lọc theo `_id` nên hoạt động đồng nhất, nhưng khi viết migration mới liên quan FK cần lưu ý luôn tham chiếu `_id`.
3. **Lặp lại UI Shell & Bottom Nav giữa 4 View mobile:** `HomeView`, `BatchUpdateView`, `PlayersView`, `SeasonsView` đang lặp lại khung điện thoại và thanh điều hướng; có thể tách thành component `<AppShell>` dùng chung.
4. **Dọn dẹp boilerplate & bổ sung Unit Tests:**
   - Có cả `package-lock.json` và `yarn.lock` — nên giữ 1 lockfile duy nhất.
   - Các file template dư từ `create-vue` (`src/components/{HelloWorld,TheWelcome,WelcomeItem}.vue`, `src/components/icons/*`, `src/stores/counter.ts`, `src/views/AboutView.vue`, `src/assets/logo.svg`) và `<title>` trong `index.html` có thể dọn gọn.
   - Nên thêm bộ unit test (Vitest) cho `src/services/elo.ts` (toàn bộ là pure functions).
