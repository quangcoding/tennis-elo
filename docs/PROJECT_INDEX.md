# Tài Liệu Kỹ Thuật & Chỉ Mục Dự Án — `tennis-elo`

> **Ứng dụng:** BangLang Tennis Club — Quản lý Bảng Xếp Hạng & Điểm Elo Tennis
> **Phiên bản tài liệu:** Cập nhật theo commit `55ef0d4` (nhánh `main`)
> **Mục đích:** Tài liệu tham chiếu toàn diện phục vụ việc phát triển tính năng mới, onboarding, debug và bảo trì lâu dài.

---

## Mục Lục

1. [Tổng quan dự án &amp; Tech Stack](#1-tổng-quan-dự-án--tech-stack)
2. [Cấu trúc thư mục &amp; Chỉ mục file](#2-cấu-trúc-thư-mục--chỉ-mục-file)
3. [Kiến trúc hệ thống &amp; Dependency Injection](#3-kiến-trúc-hệ-thống--dependency-injection)
4. [Bản đồ Route, Màn hình &amp; Luồng người dùng](#4-bản-đồ-route-màn-hình--luồng-người-dùng)
5. [Mô hình dữ liệu &amp; Cơ sở dữ liệu (Supabase / LocalStorage)](#5-mô-hình-dữ-liệu--cơ-sở-dữ-liệu-supabase--localstorage)
6. [Nghiệp vụ &amp; Công thức tính Elo](#6-nghiệp-vụ--công-thức-tính-elo)
7. [Tham chiếu API nội bộ (Services, Repositories, Composables)](#7-tham-chiếu-api-nội-bộ-services-repositories-composables)
8. [Hướng dẫn cài đặt, chạy dev &amp; kiểm thử chất lượng](#8-hướng-dẫn-cài-đặt-chạy-dev--kiểm-thử-chất-lượng)
9. [Hướng dẫn mở rộng &amp; bảo trì (How-To Guides)](#9-hướng-dẫn-mở-rộng--bảo-trì-how-to-guides)
10. [Rủi ro, Edge Cases &amp; Nợ kỹ thuật cần lưu ý](#10-rủi-ro-edge-cases--nợ-kỹ-thuật-cần-lưu-ý)

---

## 1. Tổng quan dự án & Tech Stack

### 1.1. Mục tiêu sản phẩm

`tennis-elo` là ứng dụng web **mobile-first** (hiển thị khung điện thoại căn giữa trên desktop, toàn màn hình trên mobile, giao diện dark-mode Slate + Lime) giúp câu lạc bộ **BangLang Tennis Club** quản lý:

- **Bảng xếp hạng Elo (Leaderboard):** Tìm kiếm, lọc theo phân hạng (`Top` / `Trung` / `F0`), sắp xếp, xem hồ sơ chi tiết và biểu đồ lịch sử biến động Elo (SVG thuần).
- **Ghi nhận trận đấu (Match Recording):** Hỗ trợ cả **đánh đơn (1v1)** và **đánh đôi (2v2)**, hỗ trợ người chơi **vãng lai (Guest)** không ảnh hưởng Elo, ghi nhận tỷ số và tự động cập nhật Elo + phiên chơi theo ngày, hỗ trợ hủy/hoàn tác trận đấu.
- **Chốt buổi chơi (Batch Update):** Tổng hợp số trận thắng/thua trong ngày, gán vào mùa giải, đánh dấu người nghỉ (`Offline -0.25 Elo`), tự động lưu bản nháp vào `localStorage` (hết hạn sau 24 giờ).
- **Quản lý mùa giải (Seasons):** CRUD mùa giải, xem danh sách buổi chơi thuộc từng mùa, sửa metadata buổi chơi và xóa buổi chơi (có hoàn tác điểm phạt offline).
- **Quản lý tuyển thủ (Players):** CRUD thành viên CLB (thêm mới, sửa tên/Elo ban đầu/Elo hiện tại, xóa thành viên).

### 1.2. Tech Stack

| Nhóm                 | Công nghệ                         | Phiên bản (`package.json`)      | Ghi chú                                                       |
| :------------------- | :-------------------------------- | :------------------------------ | :------------------------------------------------------------ |
| **Framework UI**     | Vue 3 (`<script setup>`)          | `^3.5.38`                       | Composition API                                               |
| **Ngôn ngữ**         | TypeScript                        | `~6.0.0`                        | Bật `noUncheckedIndexedAccess: true`                          |
| **Build Tool**       | Vite                              | `^8.0.16`                       | Kèm `vite-plugin-vue-devtools`                                |
| **Routing**          | Vue Router                        | `^5.1.0`                        | HTML5 History mode (`createWebHistory`)                       |
| **Styling**          | Tailwind CSS v4                   | `^4.3.2`                        | Tích hợp qua `@tailwindcss/vite`                              |
| **Database / BaaS**  | Supabase JS                       | `^2.110.0`                      | PostgreSQL + PostgREST client                                 |
| **State Management** | Vue Composables + DI              | —                               | Pinia `^3.0.4` đã cài & đăng ký nhưng chưa dùng cho nghiệp vụ |
| **Lint & Format**    | Oxlint + ESLint 10 + Prettier 3.8 | `~1.69.0` / `^10.5.0` / `3.8.4` | Không dùng dấu `;`, single quotes, `printWidth: 100`          |
| **Runtime**          | Node.js                           | `^22.18.0 \|\| >=24.12.0`       | Theo `engines` trong `package.json`                           |

---

## 2. Cấu trúc thư mục & Chỉ mục file

```text
tennis-elo/
├── index.html                          # Entry HTML (mount #app)
├── package.json                        # Scripts & dependencies
├── vite.config.ts                      # Cấu hình Vite, Vue, DevTools, Tailwind v4, alias '@'
├── tsconfig.json                       # Project references (app + node)
├── tsconfig.app.json                   # TS config cho src/ (noUncheckedIndexedAccess)
├── tsconfig.node.json                  # TS config cho file cấu hình Node/Vite
├── env.d.ts                            # Vite client types
├── eslint.config.ts                    # ESLint flat config + Vue + TS + Oxlint + Prettier
├── .oxlintrc.json                      # Quy tắc Oxlint (correctness: error)
├── .prettierrc.json                    # Quy tắc format code
├── .editorconfig                       # Quy chuẩn editor
├── supabase-migration.sql              # SQL tạo/cập nhật bảng seasons, sessions, matches trên Supabase
├── README.md                           # README mặc định của Vite template
├── PROJECT_INDEX.md                    # Tài liệu kỹ thuật & chỉ mục dự án (file này)
├── public/
│   └── favicon.ico                     # Favicon trình duyệt
└── src/
    ├── main.ts                         # Khởi tạo app, Pinia, Router, Inject DataStore (Supabase)
    ├── App.vue                         # Root shell (<RouterView /> + scrollbar CSS)
    ├── assets/
    │   ├── main.css                    # Import Tailwind v4 + base.css + nền #020617
    │   ├── base.css                    # CSS variables & reset từ Vue template
    │   └── logo.svg                    # (Boilerplate chưa dùng)
    ├── domain/                         # Tầng Domain thuần (không phụ thuộc Vue/DB)
    │   ├── types.ts                    # Toàn bộ TypeScript interfaces nghiệp vụ
    │   └── constants.ts                # Hằng số Elo, khóa LocalStorage, Guest helpers, DEFAULT_PLAYERS
    ├── utils/
    │   └── supabase.ts                 # Khởi tạo Supabase client singleton
    ├── data/                           # Tầng Persistence (Repository Pattern + DI)
    │   ├── types.ts                    # Interfaces DataStore & 4 Repositories + InjectionKey
    │   ├── provider.ts                 # provideDataStore() / useDataStore()
    │   ├── supabase/
    │   │   └── supabaseDataStore.ts    # Triển khai DataStore bằng Supabase (ĐANG DÙNG)
    │   └── local/
    │       └── localDataStore.ts       # Triển khai DataStore bằng localStorage (dự phòng/dev)
    ├── services/                       # Tầng Business Logic thuần (Pure Functions)
    │   ├── elo.ts                      # Tính/hoàn tác Elo cho trận đơn lẻ & buổi chơi
    │   └── format.ts                   # Format ngày, quý, avatar initials & gradient
    ├── composables/                    # Tầng Application State & Orchestration
    │   ├── useLeaderboard.ts           # State & nghiệp vụ cho HomeView & BatchUpdateView
    │   ├── usePlayersManager.ts        # State & CRUD tuyển thủ cho PlayersView
    │   └── useSeasonsManager.ts        # State & CRUD mùa giải + buổi chơi cho SeasonsView
    ├── router/
    │   └── index.ts                    # Khai báo 5 routes (/, /about, /players, /seasons, /batch-update)
    ├── views/                          # Tầng Presentation (Pages)
    │   ├── HomeView.vue                # Trang chủ: BXH, Lịch sử trận, Ghi nhận nhanh, Chi tiết tay vợt
    │   ├── BatchUpdateView.vue         # Trang chốt buổi chơi & phạt offline theo ngày
    │   ├── SeasonsView.vue             # Trang quản lý Mùa giải & danh sách Buổi chơi
    │   ├── PlayersView.vue             # Trang quản lý Tuyển thủ (CRUD)
    │   └── AboutView.vue               # (Boilerplate chưa dùng)
    ├── stores/
    │   └── counter.ts                  # (Boilerplate Pinia chưa dùng)
    └── components/                     # (Boilerplate Vue template chưa dùng)
        ├── HelloWorld.vue
        ├── TheWelcome.vue
        ├── WelcomeItem.vue
        └── icons/                      # 5 icon SVG mặc định của template
```

### Bảng phân loại trạng thái các module

| Trạng thái                   | File / Thư mục                                                                                                                   | Vai trò                                                                                 |
| :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| **Core Active**              | `src/domain/*`, `src/services/*`, `src/data/types.ts`, `src/data/provider.ts`, `src/data/supabase/*`, `src/utils/supabase.ts`    | Lõi nghiệp vụ & tầng lưu trữ chính đang chạy production                                 |
| **Core Active (UI)**         | `src/composables/*`, `src/views/{Home,BatchUpdate,Seasons,Players}View.vue`, `src/router/index.ts`, `src/App.vue`, `src/main.ts` | Các màn hình và luồng người dùng đang hoạt động                                         |
| **Standby / Swappable**      | `src/data/local/localDataStore.ts`                                                                                               | Implementation `localStorage` giữ lại để dễ dàng hoán đổi qua DI khi test offline/local |
| **Boilerplate (Có thể dọn)** | `src/components/*`, `src/stores/counter.ts`, `src/views/AboutView.vue`, `src/assets/logo.svg`                                    | File sinh tự động từ `create-vue`, không được màn hình nào sử dụng                      |

---

## 3. Kiến trúc hệ thống & Dependency Injection

Dự án đã được refactor (từ commit `616808b`) theo mô hình **Clean Layered Architecture** kết hợp **Dependency Injection (Vue `provide`/`inject`)** để tách biệt hoàn toàn UI, nghiệp vụ tính Elo và tầng cơ sở dữ liệu.

```mermaid
flowchart TD
    subgraph UI["Presentation Layer (src/views)"]
        HV["HomeView.vue"]
        BV["BatchUpdateView.vue"]
        SV["SeasonsView.vue"]
        PV["PlayersView.vue"]
    end

    subgraph APP["Application State Layer (src/composables)"]
        UL["useLeaderboard()"]
        US["useSeasonsManager()"]
        UP["usePlayersManager()"]
    end

    subgraph CORE["Pure Logic & Domain Layer"]
        SVC["src/services/elo.ts & format.ts"]
        DOM["src/domain/types.ts & constants.ts"]
    end

    subgraph DATA["Data / Persistence Layer (src/data)"]
        PROV["provider.ts (DataStoreKey DI)"]
        IFACE["DataStore Interface (types.ts)"]
        SUPA["supabaseDataStore.ts (Active)"]
        LOCAL["localDataStore.ts (Fallback)"]
    end

    subgraph EXT["Storage Backends"]
        PG[("Supabase PostgreSQL")]
        LS[("Browser localStorage")]
    end

    HV --> UL
    BV --> UL
    SV --> US
    PV --> UP

    UL --> SVC
    US --> SVC
    UL --> PROV
    US --> PROV
    UP --> PROV

    SVC --> DOM
    PROV --> IFACE
    IFACE -.-> SUPA
    IFACE -.-> LOCAL

    SUPA --> PG
    LOCAL --> LS
    UL -. "Batch draft 24h" .-> LS
```

### Quy tắc phụ thuộc giữa các tầng (Dependency Rules)

1. **`src/domain/`**: Không import từ bất kỳ tầng nào khác. Chỉ chứa interface và hằng số.
2. **`src/services/`**: Chỉ import từ `src/domain/` hoặc các file khác trong `src/services/`. Toàn bộ là **pure functions** (clone dữ liệu trước khi sửa, không gọi API, không chạm Vue reactivity).
3. **`src/data/`**: Định nghĩa contract (`DataStore`) và triển khai cụ thể. Injection được đăng ký **tại một điểm duy nhất** là `src/main.ts`:
   ```ts
   provideDataStore(app, createSupabaseDataStore())
   ```
4. **`src/composables/`**: Nhận `DataStore` qua `useDataStore()`, điều phối trạng thái reactive (`ref`, `computed`, `watch`), gọi pure functions từ `src/services/` và ghi xuống `store.*`.
5. **`src/views/`**: Chỉ giữ UI-local state (trạng thái đóng/mở modal, toast, form tạm, hover biểu đồ SVG) và gọi actions từ composables.

> **Lưu ý về chia sẻ state:** Các composable (`useLeaderboard`, `usePlayersManager`, `useSeasonsManager`) tạo `ref` **bên trong hàm** (không phải singleton toàn cục). Mỗi khi chuyển route sang view mới, view đó gọi `init()` hoặc `load()` trong `onMounted` để tải dữ liệu mới nhất từ `DataStore`.

---

## 4. Bản đồ Route, Màn hình & Luồng người dùng

### 4.1. Danh sách Route (`src/router/index.ts`)

| Path            | Route Name     | Component             | Loading | Query Params hỗ trợ                       |
| :-------------- | :------------- | :-------------------- | :------ | :---------------------------------------- |
| `/`             | `home`         | `HomeView.vue`        | Eager   | `?tab=leaderboard` hoặc `?tab=matches`    |
| `/batch-update` | `batch-update` | `BatchUpdateView.vue` | Lazy    | `?season=<season_id>` (chọn sẵn mùa giải) |
| `/seasons`      | `seasons`      | `SeasonsView.vue`     | Lazy    | —                                         |
| `/players`      | `players`      | `PlayersView.vue`     | Lazy    | —                                         |
| `/about`        | `about`        | `AboutView.vue`       | Lazy    | _(Template dư, không có nút dẫn vào)_     |

### 4.2. Sơ đồ điều hướng thực tế giữa các màn hình

```mermaid
flowchart LR
    HOME["/ (HomeView)<br/>Tab: Hạng | Tab: Trận đấu"]
    BATCH["/batch-update<br/>(BatchUpdateView)"]
    SEASONS["/seasons<br/>(SeasonsView)"]
    PLAYERS["/players<br/>(PlayersView)"]

    HOME -- "Header: Icon Batch" --> BATCH
    HOME -- "FAB (+) -> Ghi nhận nhanh<br/>-> Ghi nhận trận đấu" --> HOME
    BATCH -- "Header Back / Hoàn tất / Bottom Bar: Hạng" --> HOME
    BATCH -- "Bottom Bar: Tuyển thủ" --> PLAYERS
    BATCH -- "Bottom Bar: Mùa giải" --> SEASONS
    SEASONS -- "Chi tiết mùa -> + Buổi chơi (?season=id)" --> BATCH
    SEASONS -- "Bottom Bar: Hạng" --> HOME
    SEASONS -- "Bottom Bar: Tuyển thủ" --> PLAYERS
    PLAYERS -- "Header: Icon Calendar" --> SEASONS
    PLAYERS -- "Bottom Bar: Hạng / Trận đấu" --> HOME
```

> **Ghi chú UX hiện tại:** Từ commit `9df6385`, trang quản lý tuyển thủ đã được ẩn khỏi bottom bar của `HomeView`. Hiện tại trên `HomeView`, người dùng chỉ thấy nút header đi tới `/batch-update` và nút Reset DB; để vào `/seasons` hoặc `/players`, cần đi qua `/batch-update` (thanh điều hướng dưới cùng) hoặc truy cập trực tiếp URL.

### 4.3. Chi tiết các màn hình & Modal

#### A. `HomeView.vue` (`/`)

- **Header:** Logo CLB ("BangLang Tennis Club - Since 2024"), nút chuyển sang `/batch-update`, nút **Reset dữ liệu mặc định** (`resetToDefault`).
- **Hero Stats Card:** Tổng số tay vợt, Elo trung bình (`avgElo`), Tổng số trận (`matches.length`).
- **Tab `leaderboard` (Hạng):**
  - Thanh tìm kiếm theo tên.
  - Bộ lọc phân hạng Elo:
    - `Tất cả` (`all`)
    - `Top` (`high`: `current_score >= 7.0`)
    - `Trung` (`mid`: `6.0 <= current_score < 7.0`)
    - `F0` (`low`: `current_score < 6.0`)
  - Sắp xếp: Hạng cao nhất (`rank_desc`), Hạng thấp nhất (`rank_asc`), Tên A-Z (`name`, theo locale `vi`), Tiến bộ tốt nhất (`improvement`: `current_score - initial_score`).
  - Nhấn vào một dòng tay vợt mở **Modal Chi tiết Tay Vợt**.
- **Tab `matches` (Trận đấu):** Danh sách toàn bộ trận đấu gom nhóm theo từng ngày (`matchesByDay`), mới nhất lên trên.
- **Bottom Bar & FAB (+):**
  - Chuyển giữa 2 tab `Hạng` / `Trận đấu`.
  - Nút **FAB (+)** mở **Modal Ghi nhận nhanh (Quick Add Sheet)**:
    - Chọn `Ngày diễn ra` (`matchDate`) và `Mùa giải` (`matchSeasonId` — tự động nhận diện theo ngày).
    - Nút **Ghi nhận trận đấu** mở **Modal Add Match Sheet**.
    - **Thống kê buổi:** Hiển thị số trận / thắng / thua trong ngày của từng tay vợt.
    - **Lịch sử trận đấu hôm nay:** Liệt kê các trận trong ngày kèm nút `✕` để **Hủy bỏ trận đấu** (`cancelMatch`).
    - Nút **Xác nhận cập nhật Elo:** Gọi `submitMatchDayUpdate()` để chốt `BatchSession` cho ngày đã chọn.
- **Modal 1 — Add Match Sheet (`showAddMatchModal`):**
  - Chọn ngày, tự động nhận diện `Đánh đơn` (1v1) hoặc `Đánh đôi` (2v2).
  - Chọn tối đa 2 người cho Đội Thắng và Đội Thua (không trùng người giữa 2 đội), có nút `+ Vãng lai` cho khách.
  - Chọn tỷ số nhanh: `6-4`, `6-3`, `6-2`, `6-1`, `6-0`, `7-5`, `7-6`.
  - Màn hình kết quả sau khi lưu hiển thị biến động `oldElo → newElo` của từng thành viên.
- **Modal 2 — Player Profile Details (`showDetailModal`):**
  - Thông tin tổng quan (hạng hiện tại, ngày gia nhập, Elo hiện tại/khởi đầu, Thắng-Thua, Tỷ lệ thắng, Hiệu số).
  - **Biểu đồ Elo SVG tùy chỉnh** (`viewBox="0 0 400 150"`, hover điểm xem giá trị từng mốc).
  - 5 trận đấu gần nhất của tay vợt (`playerMatchHistory.slice(0, 5)`).

#### B. `BatchUpdateView.vue` (`/batch-update`)

- Chọn ngày (`batchDate`), ghi chú (`batchNote`), hiển thị Quý (`YYYY-Q#`), chọn mùa giải (`batchSeasonId` — ưu tiên query `?season=...` nếu có, hoặc tự tìm mùa đang hoạt động theo ngày).
- Bảng tổng hợp từng thành viên (số Trận / Thắng / Thua **chỉ đọc**, tính tự động từ bảng `matches` của ngày đó) + công tắc **Off** để đánh dấu người nghỉ (`-0.25 Elo`).
- Hiển thị preview biến động Elo theo thời gian thực.
- **Tự động lưu nháp (`localStorage`):** Mỗi khi đổi ghi chú hoặc toggle `Off`, lưu vào key `tennis_elo_batch_draft_v1_<YYYY-MM-DD>` (tự động hết hạn sau 24 giờ).

#### C. `SeasonsView.vue` (`/seasons`)

- **Chế độ danh sách mùa giải:** Sắp xếp theo `start_date` giảm dần, hiển thị số buổi chơi trong mỗi mùa. Modal Thêm / Sửa mùa giải. Không cho xóa mùa giải nếu vẫn còn buổi chơi thuộc mùa đó.
- **Chế độ chi tiết mùa giải:** Xem danh sách `BatchSession` thuộc mùa, tóm tắt biến động Elo từng người, nút `+ Buổi chơi` dẫn sang `/batch-update?season=<id>`.
- **Sửa buổi chơi:** Chỉ cho sửa metadata (`date`, `note`, `season_id`).
- **Xóa buổi chơi:** Hoàn tác điểm phạt `offline` qua `reverseBatchSession()` rồi xóa bản ghi session.

#### D. `PlayersView.vue` (`/players`)

- Tìm kiếm, sắp xếp (`name`, `elo_desc`, `elo_asc`, `matches_desc`).
- Modal thêm tuyển thủ mới (validate trùng tên không phân biệt hoa thường, `initial_score >= 0`, mặc định `6.0`).
- Modal sửa tuyển thủ (tên, `initial_score`, `current_score`; nếu đổi `initial_score` sẽ cập nhật luôn `history[0]`).
- Xóa tuyển thủ (có hộp thoại cảnh báo nếu đã tham gia trận đấu).

---

## 5. Mô hình dữ liệu & Cơ sở dữ liệu (Supabase / LocalStorage)

### 5.1. Sơ đồ quan hệ thực thể (ER Diagram)

```mermaid
erDiagram
    SEASONS ||--o{ SESSIONS : "season_id (nullable)"
    SESSIONS ||--o{ MATCHES : "session_id (nullable)"
    PLAYERS }o..o{ MATCHES : "winner_ids / loser_ids (JSONB array, no FK)"
    PLAYERS }o..o{ SESSIONS : "changes[].member_id (JSONB array, no FK)"

    PLAYERS {
        text _id PK "p01..p08 hoặc p_<timestamp>"
        text name "Tên tuyển thủ"
        numeric current_score "Elo hiện tại (sàn 5.0)"
        numeric initial_score "Elo ban đầu (mặc định 6.0)"
        timestamptz created_at "ISO timestamp"
        int matches_played "Tổng trận đã đấu"
        int wins "Số trận thắng"
        int losses "Số trận thua"
        jsonb history "Mảng number[] lịch sử điểm Elo"
    }

    SEASONS {
        text _id PK "season_<timestamp>"
        text name "Tên mùa giải"
        date start_date "YYYY-MM-DD"
        date end_date "YYYY-MM-DD"
        text description "Mô tả (tùy chọn)"
        timestamptz created_at "ISO timestamp"
    }

    SESSIONS {
        text _id PK "session_<timestamp>"
        timestamptz date "ISO ngày buổi chơi"
        text quarter "VD: 2026-Q3"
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
        numeric elo_change "Hiện tại luôn là 0.25"
        timestamptz played_at "ISO timestamp"
        text session_id FK "Tham chiếu sessions._id"
        text winner_id "Legacy compat (nullable)"
        text winner_name "Legacy compat (nullable)"
        text loser_id "Legacy compat (nullable)"
        text loser_name "Legacy compat (nullable)"
    }
```

### 5.2. TypeScript Domain Models (`src/domain/types.ts`)

| Interface            | Mô tả                                       | Ghi chú quan trọng                                                                                                                             |
| :------------------- | :------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| `Player`             | Hồ sơ & thống kê tay vợt                    | Khóa chính là `_id` (không phải `id`). `history` luôn khởi tạo là `[initial_score]`.                                                           |
| `MatchRecord`        | Bản ghi 1 trận đơn hoặc đôi                 | Khóa chính là `id` (khác với `_id` của 3 bảng còn lại!). Có thêm 4 field optional `winner_id/name`, `loser_id/name` để tương thích dữ liệu cũ. |
| `BatchSession`       | Bản ghi tổng kết 1 buổi chơi theo ngày      | `changes: BatchSessionChange[]` lưu snapshot điểm tăng/giảm và trạng thái `offline` của từng thành viên.                                       |
| `BatchSessionChange` | Chi tiết biến động của 1 người trong 1 buổi | Gồm `member_id`, `name`, `games_played`, `wins`, `offline`, `elo_gain`, `elo_after`.                                                           |
| `Season`             | Mùa giải của CLB                            | `start_date` và `end_date` lưu dạng chuỗi `YYYY-MM-DD` để so sánh lexicographical trực tiếp (`start_date <= date && date <= end_date`).        |
| `BatchPlayerEntry`   | Input trung gian cho form Batch Update      | Tính toán động từ `matches` của ngày đó + tập `batchOfflineIds`.                                                                               |
| `PlayerEloChange`    | DTO hiển thị sau khi ghi nhận trận          | `{ name, oldElo, newElo }`.                                                                                                                    |

### 5.3. Cấu hình Supabase & Migration

- **Client:** Khởi tạo tại `src/utils/supabase.ts` (`createClient(supabaseUrl, supabaseAnonKey)`).
- **Migration SQL:** Nằm tại `supabase-migration.sql` (an toàn khi chạy lại nhờ `IF NOT EXISTS`). File này tạo bảng `seasons`, bảng `matches`, và thêm cột `sessions.season_id`, `matches.session_id`.
- **Hai bảng `players` và `sessions`:** Đã được tạo sẵn trước đó trên Supabase Dashboard (không nằm trong `CREATE TABLE` của `supabase-migration.sql`). Khi dựng mới một project Supabase từ đầu, cần tạo thêm 2 bảng `players` và `sessions` theo đúng cột ở mục 5.1 trước khi chạy `supabase-migration.sql`.
- **Row Level Security (RLS):** Hiện ứng dụng không có đăng nhập (dùng role `anon`). Các bảng cần bật RLS và cấu hình policy cho phép `select/insert/update/delete` phù hợp (xem ghi chú dòng 36–42 trong `supabase-migration.sql`).

### 5.4. Danh sách khóa `localStorage` (`src/domain/constants.ts`)

| Hằng số                      | Key trong `localStorage`                 | Khi nào được sử dụng                                                                                                 |
| :--------------------------- | :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `LOCAL_STORAGE_PLAYERS_KEY`  | `tennis_elo_players_v1`                  | Chỉ dùng khi inject `createLocalDataStore()`                                                                         |
| `LOCAL_STORAGE_MATCHES_KEY`  | `tennis_elo_matches_v1`                  | Chỉ dùng khi inject `createLocalDataStore()`                                                                         |
| `LOCAL_STORAGE_SESSIONS_KEY` | `tennis_elo_sessions_v1`                 | Chỉ dùng khi inject `createLocalDataStore()`                                                                         |
| `LOCAL_STORAGE_SEASONS_KEY`  | `tennis_elo_seasons_v1`                  | Chỉ dùng khi inject `createLocalDataStore()`                                                                         |
| `LOCAL_STORAGE_DRAFT_KEY`    | `tennis_elo_batch_draft_v1_<YYYY-MM-DD>` | **Luôn dùng** (ngay cả khi chạy Supabase) để lưu bản nháp `note` và `offlineIds` trên `BatchUpdateView` trong 24 giờ |

---

## 6. Nghiệp vụ & Công thức tính Elo

Toàn bộ luật tính điểm nằm tập trung tại `src/domain/constants.ts` và `src/services/elo.ts`.

### 6.1. Các hằng số cốt lõi (`src/domain/constants.ts`)

```ts
export const ELO_PER_MATCH = 0.25 // Điểm cộng/trừ cố định mỗi trận
export const OFFLINE_PENALTY = 0.25 // Điểm phạt nghỉ 1 buổi
export const MIN_SCORE = 5.0 // Sàn điểm Elo (không bao giờ tụt thấp hơn 5.0)
export const GUEST_ID_PREFIX = 'guest_'
export const GUEST_NAME = 'Vãng lai'
```

- **Điểm khởi tạo mặc định:** `6.0` (cho cả 8 thành viên seed trong `DEFAULT_PLAYERS`: Quang, Tuyển, Khánh, Hoàng, Hiếu, Giang, Tùng, Long và form thêm thành viên mới).
- **Làm tròn:** Tất cả phép tính Elo đều làm tròn 2 chữ số thập phân bằng `round2(n) = Math.round(n * 100) / 100`.

### 6.2. Luật ghi nhận trận đấu (`computeMatchResult`)

- **Điều kiện hợp lệ (`useLeaderboard.ts:submitMatch`):**
  1. Mỗi đội có 1 hoặc 2 người, và `winnerIds.length === loserIds.length`.
  2. Không có thành viên nào xuất hiện ở cả hai đội.
  3. Mọi ID phải là `guest_*` hoặc tồn tại trong danh sách `players`.
- **Cập nhật điểm (áp dụng NGAY LẬP TỨC khi lưu trận):**
  - **Mỗi người thắng** (cả đánh đơn và đánh đôi — **không chia đôi điểm**):
    - `current_score = round2(current_score + 0.25)`
    - `matches_played += 1`, `wins += 1`
    - `history.push(newScore)`
  - **Mỗi người thua**:
    - `current_score = round2(Math.max(5.0, current_score - 0.25))`
    - `matches_played += 1`, `losses += 1`
    - `history.push(newScore)`
  - **Khách "Vãng lai" (`guest_*`):** Được lưu tên `'Vãng lai'` vào `match.winner_names`/`loser_names` để hiển thị lịch sử, nhưng không tìm thấy trong `players` nên **không tính Elo và không ghi thống kê**.
- **Đồng bộ với `BatchSession` trong ngày:**
  - Nếu ngày đó chưa có session → tự động khởi tạo một `BatchSession` mới và gán `match.session_id = session._id`.
  - Cập nhật lại mảng `session.changes` cho các thành viên vừa tham gia trận đó dựa trên tổng thống kê trong ngày (`computeDayStats`).

### 6.3. Luật chốt buổi chơi (`computeBatchSession` & chống Double-Counting)

Đây là **nguyên tắc thiết kế quan trọng nhất** khi bảo trì code Elo:

```mermaid
sequenceDiagram
    participant U as Người dùng
    participant M as submitMatch()
    participant B as submitBatchUpdate()
    participant DB as DataStore (Supabase)

    U->>M: Ghi nhận từng trận trong ngày
    Note over M: Cộng/trừ ±0.25 Elo & lưu stats NGAY LẬP TỨC
    M->>DB: matches.add + players.saveAll + sessions.add/update

    U->>B: Cuối buổi vào /batch-update, tích "Off" cho người nghỉ
    Note over B: Người CÓ đánh: chỉ chụp snapshot (KHÔNG cộng/trừ lại Elo)<br/>Người OFFLINE: trừ phẳng -0.25 Elo (sàn 5.0) & push history
    B->>DB: sessions.update/add + players.saveAll
```

- **Người tham gia đánh (`offline: false`):** Điểm và số trận thắng/thua đã được cộng/trừ theo từng trận ở bước `submitMatch()`. Do đó `computeBatchSession` chỉ tính `elo_gain = (wins - losses) * 0.25` để ghi snapshot vào `session.changes` và **không biến đổi `player` nữa**.
- **Người nghỉ (`offline: true`):** Không có bản ghi trong `matches`, nên `computeBatchSession` mới trực tiếp trừ `-0.25` (sàn `5.0`) và `push` mốc mới vào `player.history`.

### 6.4. Luật hoàn tác (Rollback)

1. **Hủy 1 trận đấu (`cancelMatch` → `reverseMatchResult`):**
   - Người thắng: `current_score -= match.elo_change`, `matches_played -= 1`, `wins -= 1`, xóa mốc điểm khỏi `history`.
   - Người thua: `current_score += match.elo_change`, `matches_played -= 1`, `losses -= 1`, xóa mốc điểm khỏi `history`.
   - Cập nhật lại `session.changes` của buổi tương ứng; nếu `session.changes.length === 0` thì xóa luôn session đó.
2. **Xóa 1 buổi chơi (`deleteSession` → `reverseBatchSession`):**
   - **Chỉ hoàn tác các mục `change.offline === true`**: `current_score = max(5.0, current_score - change.elo_gain)` và xóa `change.elo_after` khỏi `history`.
   - Các trận đấu thực tế (`offline: false`) thuộc buổi đó **không bị hoàn tác** bởi `reverseBatchSession` (vì trận đấu tự quản lý vòng đời qua `cancelMatch`).

---

## 7. Tham chiếu API nội bộ (Services, Repositories, Composables)

### 7.1. Pure Services

#### `src/services/elo.ts`

| Hàm                                                      | Input                                                                | Output                        | Mô tả                                                                             |
| :------------------------------------------------------- | :------------------------------------------------------------------- | :---------------------------- | :-------------------------------------------------------------------------------- |
| `previewBatchElo(entry)`                                 | `BatchPlayerEntry`                                                   | `number`                      | Tính trước delta Elo (`-0.25` nếu offline, ngược lại `(wins - losses) * 0.25`).   |
| `computeBatchSession(players, entries, opts)`            | `Player[]`, `BatchPlayerEntry[]`, `{ date, note?, seasonId? }`       | `{ session, updatedPlayers }` | Tạo `BatchSession` và clone `Player[]` (chỉ mutate người `offline`).              |
| `reverseBatchSession(players, session)`                  | `Player[]`, `BatchSession`                                           | `Player[]`                    | Hoàn tác điểm phạt cho các entry `offline` trong session.                         |
| `computeMatchResult(players, winnerIds, loserIds, opts)` | `Player[]`, `string[]`, `string[]`, `{ score, playedAt, sessionId }` | `MatchComputation`            | Tạo `MatchRecord`, clone & cập nhật Elo/stats cho thành viên thật (bỏ qua guest). |
| `reverseMatchResult(players, match)`                     | `Player[]`, `MatchRecord`                                            | `Player[]`                    | Hoàn tác Elo/stats và xóa 1 mốc history cho các thành viên thật trong trận.       |

#### `src/services/format.ts`

| Hàm                             | Output mẫu                                                                      | Mô tả                                           |
| :------------------------------ | :------------------------------------------------------------------------------ | :---------------------------------------------- |
| `getInitials(name)`             | `"Nguyễn Văn Hùng"` → `"NVH"`, `"Quang"` → `"QU"`                               | Lấy chữ cái viết tắt cho avatar.                |
| `getAvatarGradient(name)`       | `'from-emerald-500 to-teal-600'`                                                | Hash tên để chọn màu gradient cố định từ 6 mẫu. |
| `formatDate(isoString)`         | `"04/12/2026"`                                                                  | Định dạng `dd/mm/yyyy` theo giờ local.          |
| `formatRelativeDate(isoString)` | `"Vừa xong"`, `"2 giờ trước"`, `"Hôm qua"`, `"3 ngày trước"`, hoặc `dd/mm/yyyy` | Thời gian tương đối cho danh sách trận đấu.     |
| `getQuarter(dateStr)`           | `"2026-Q4"`                                                                     | Tính nhãn quý từ chuỗi ngày.                    |

### 7.2. DataStore Contract (`src/data/types.ts`)

- `store.players`: `getAll()`, `saveAll(players)`, `create(player)`, `update(player)`, `remove(id)`
- `store.sessions`: `getAll()`, `add(session)`, `update(session)`, `remove(id)`
- `store.matches`: `getAll()`, `add(match)`, `remove(id)`
- `store.seasons`: `getAll()`, `create(season)`, `update(season)`, `remove(id)`

### 7.3. Composables

#### `useLeaderboard()` (`src/composables/useLeaderboard.ts`)

- **State chính:** `players`, `matches`, `seasons`, `sessions`, `currentTab`, `searchQuery`, `filterGroup`, `sortBy`, `matchDate`, `matchSeasonId`, `matchUpdateLoading`, `matchUpdateError`, `batchNote`, `batchDate`, `batchSeasonId`, `batchSuccessData`, `batchError`.
- **Computed:** `statsHero`, `filteredPlayers`, `matchesByDay`, `batchEntries`, `matchDayEntries`, `matchDayHistory`, `getPlayerRank(playerId)`.
- **Actions:** `init()`, `openAddMatch()`, `openBatch()`, `resetBatchResult()`, `resetToDefault()`, `toggleBatchOffline(playerId)`, `submitMatch(winnerIds, loserIds, setScore)`, `cancelMatch(matchId)`, `submitMatchDayUpdate()`, `submitBatchUpdate()`.

#### `usePlayersManager()` (`src/composables/usePlayersManager.ts`)

- **State/Computed:** `players`, `searchQuery`, `sortBy`, `filteredPlayers`.
- **Actions:** `load()`, `createPlayer({ name, initial_score })`, `updatePlayer({ _id, name, initial_score, current_score })`, `deletePlayer(id)`.

#### `useSeasonsManager()` (`src/composables/useSeasonsManager.ts`)

- **State:** `seasons`, `sessions`, `players`.
- **Actions:** `load()`, `sessionsForSeason(seasonId)`, `createSeason(...)`, `updateSeason(...)`, `deleteSeason(id)`, `updateSessionMeta(...)`, `deleteSession(id)`.

---

## 8. Hướng dẫn cài đặt, chạy dev & kiểm thử chất lượng

### 8.1. Yêu cầu môi trường

- Node.js `^22.18.0` hoặc `>=24.12.0` (khuyến nghị thống nhất dùng **npm** hoặc **yarn**, không trộn lẫn vì hiện repo đang có cả `package-lock.json` và `yarn.lock`).

### 8.2. Các lệnh NPM Scripts (`package.json`)

| Lệnh                 | Mô tả                                                                                     |
| :------------------- | :---------------------------------------------------------------------------------------- |
| `npm install`        | Cài đặt toàn bộ dependencies                                                              |
| `npm run dev`        | Khởi chạy Vite dev server (HMR) + Vue DevTools                                            |
| `npm run type-check` | Kiểm tra kiểu TypeScript cho `.ts` và `.vue` bằng `vue-tsc --build`                       |
| `npm run build`      | Chạy song song `type-check` và `vite build` ra thư mục `dist/`                            |
| `npm run preview`    | Xem trước bản build production tại local                                                  |
| `npm run lint`       | Chạy tuần tự `lint:oxlint` (`oxlint . --fix`) và `lint:eslint` (`eslint . --fix --cache`) |
| `npm run format`     | Format code trong `src/` bằng Prettier                                                    |

### 8.3. Quy ước Code Style & Lưu ý đặc biệt

- **Prettier (`.prettierrc.json`):** Không dấu chấm phẩy (`semi: false`), nháy đơn (`singleQuote: true`), độ rộng dòng `100`.
- **Template inline handlers:** Tránh viết nhiều câu lệnh trong 1 handler inline trên template Vue (từng gây lỗi parse sau khi Prettier tách dòng — xem commit `b584ed8`); nên tách thành hàm trong `<script setup>`.
- **TypeScript Strict Indexing:** `tsconfig.app.json` bật `"noUncheckedIndexedAccess": true` → truy cập phần tử mảng (`arr[0]`) luôn có kiểu `T | undefined`, cần kiểm tra trước khi dùng.

### 8.4. Chuyển đổi nhanh giữa Supabase và LocalStorage

Mở `src/main.ts` và đổi dòng 18:

```ts
// Production (mặc định hiện tại):
import { createSupabaseDataStore } from './data/supabase/supabaseDataStore'
provideDataStore(app, createSupabaseDataStore())

// Phát triển offline / test không chạm DB thật:
import { createLocalDataStore } from './data/local/localDataStore'
provideDataStore(app, createLocalDataStore())
```

---

## 9. Hướng dẫn mở rộng & bảo trì (How-To Guides)

### 9.1. Thay đổi quy tắc tính Elo (ví dụ: Elo động theo chênh lệch điểm)

1. Chỉnh các hằng số trong `src/domain/constants.ts` (nếu chỉ đổi hệ số `0.25`, mức phạt offline, hoặc sàn `5.0`).
2. Nếu nâng cấp sang công thức Elo thực sự (K-factor theo `winnerAvgElo - loserAvgElo`):
   - Sửa `computeMatchResult()` trong `src/services/elo.ts` để tính `eloChange` động và lưu `elo_change` chính xác vào `MatchRecord`.
   - Cập nhật lại `previewBatchElo()` và `computeBatchSession()` để tổng hợp `elo_gain` từ `match.elo_change` thực tế trong ngày thay vì nhân cố định `ELO_PER_MATCH`.
   - Không cần sửa tầng `data/` hoặc UI nếu vẫn giữ nguyên chữ ký trả về `MatchComputation`.

### 9.2. Thêm một trường dữ liệu mới (ví dụ: `phone` hoặc `avatar_url` cho `Player`)

1. Thêm field vào `Player` trong `src/domain/types.ts` và `makeDefaultPlayer()` trong `src/domain/constants.ts`.
2. Thêm cột tương ứng trên Supabase (viết lệnh `ALTER TABLE players ADD COLUMN IF NOT EXISTS ...` vào `supabase-migration.sql`).
3. Cập nhật payload `update()` / `saveAll()` trong `src/data/supabase/supabaseDataStore.ts` (lưu ý: `supabaseDataStore.ts` liệt kê tường minh các cột khi `update`, không tự động gửi toàn bộ object!).
4. Cập nhật form và validation trong `src/composables/usePlayersManager.ts` và `src/views/PlayersView.vue`.

### 9.3. Thêm màn hình/chức năng mới (ví dụ: Thống kê đối đầu Head-to-Head hoặc BXH theo Mùa giải)

1. Định nghĩa DTO/kiểu dữ liệu mới (nếu có) trong `src/domain/types.ts`.
2. Viết logic tính toán thuần trong `src/services/` (rất dễ viết unit test sau này).
3. Tạo composable mới trong `src/composables/` gọi `useDataStore()`.
4. Tạo view mới trong `src/views/` và đăng ký lazy route trong `src/router/index.ts`.
5. Thêm nút điều hướng vào Bottom Tab Bar hoặc Header (cân nhắc tách một component `<AppShell>` / `<BottomNav>` dùng chung vì hiện tại khung điện thoại & thanh điều hướng đang bị lặp lại ở cả 4 view).

### 9.4. Tích hợp backend khác (REST API / Firebase)

1. Tạo thư mục mới `src/data/<backend>/` triển khai đầy đủ interface `DataStore` từ `src/data/types.ts`.
2. Đổi hàm factory truyền vào `provideDataStore()` trong `src/main.ts`. Toàn bộ views, composables và services giữ nguyên.

---

## 10. Rủi ro, Edge Cases & Nợ kỹ thuật cần lưu ý

Dưới đây là các vấn đề thực tế phát hiện được qua việc đọc toàn bộ mã nguồn, được sắp xếp theo mức độ ưu tiên để bạn chủ động xử lý khi phát triển tiếp:

### Mức độ CAO (Có thể gây lỗi dữ liệu hoặc lỗi runtime trên Production) — ĐÃ XỬ LÝ

1. ~~**Thứ tự ghi FK bị ngược khi tạo trận đầu tiên trong ngày (`src/composables/useLeaderboard.ts`)**~~ — **[ĐÃ XỬ LÝ]**

   - `submitMatch` đã đảo thứ tự ghi: tạo/cập nhật `session` **trước** `store.matches.add(match)` rồi mới gọi `store.players.saveAll()`.

2. ~~**Xóa buổi chơi có thể bị chặn bởi khóa ngoại từ `matches` (`src/composables/useSeasonsManager.ts`)**~~ — **[ĐÃ XỬ LÝ]**

   - Đã thêm migration `supabase/migrations/20261204160458_matches_session_fk_on_delete_set_null.sql` (và cập nhật `supabase-migration.sql`) chuyển FK `matches.session_id` sang `ON DELETE SET NULL`.
   - Ở tầng ứng dụng, `MatchRepository.clearSession(sessionId)` tách `session_id = null` trước khi gọi `store.sessions.remove(id)` rồi mới lưu lại điểm hoàn tác của `players`, giúp an toàn ngay cả trên DB chưa chạy migration mới.

3. ~~**Nút "Đặt lại dữ liệu mặc định" ngay trên Header trang chủ (`src/views/HomeView.vue`, `src/composables/useLeaderboard.ts`)**~~ — **[ĐÃ XỬ LÝ]**

   - Đã ẩn nút Reset trên `HomeView.vue` bằng `v-if="isDev"` (`import.meta.env.DEV`) và chặn thêm trong `resetToDefault()`.

4. ~~**Nguy cơ trừ điểm Offline nhiều lần nếu submit Batch Update 2 lần cho cùng 1 ngày (`src/services/elo.ts`, `src/composables/useLeaderboard.ts`)**~~ — **[ĐÃ XỬ LÝ]**

   - `computeBatchSession` nhận thêm `existingSession` để tính idempotent: giữ nguyên nếu người đó đã bị phạt `offline` trong ngày, hoàn tác nếu bỏ tích `offline`, và dùng delta thực tế để không làm sai điểm ở sàn `MIN_SCORE = 5.0`.
   - `submitMatchDayUpdate` giữ nguyên trạng thái `offline` đã lưu của người không đánh trận nào trong ngày; `loadDraft` tự nạp lại trạng thái session đã lưu nếu chưa có draft mới.

5. ~~**Các thao tác ghi nhiều bảng chưa có cơ chế rollback / transaction**~~ — **[ĐÃ XỬ LÝ]**

   - `supabaseDataStore.players.saveAll` đã chuyển từ N request `update` song song sang 1 lệnh `upsert` atomic duy nhất.
   - `submitMatch`, `cancelMatch`, `commitDaySession`, `deleteSession` (và các thao tác CRUD trong `useSeasonsManager`, `usePlayersManager`) không mutate reactive state trước khi ghi DB thành công; khi một bước giữa chừng lỗi sẽ chạy compensating rollback (best-effort), reload lại dữ liệu chuẩn từ DB (`init()` / `load()`) và trả lỗi về UI.

### Mức độ TRUNG BÌNH (Lệch logic ở trường hợp biên & bảo mật)

6. ~~**Edge case khi hoàn tác trận đấu (`src/services/elo.ts`)**~~ — **[ĐÃ XỬ LÝ]**

   - `reverseMatchResult` nhận thêm `context?: { remainingMatches, sessions }` để replay lại toàn bộ timeline từ `initial_score` (hoặc replay phần hậu tố từ `scoreBefore` đối với người chơi có dữ liệu legacy/sửa tay).
   - Xử lý chính xác cả 2 trường hợp biên: người thua chạm sàn `MIN_SCORE = 5.0` (không cộng dư lên `5.25`) và hủy trận cũ không phải trận mới nhất (xóa đúng mốc và dịch chuyển toàn bộ `history` đứng sau).

7. ~~**Sai lệch múi giờ UTC vs UTC+7 (`Asia/Ho_Chi_Minh`)**~~ — **[ĐÃ XỬ LÝ]**

   - Đã thêm `parseLocalDate`, `toLocalDateString`, `localDateToIso` trong `src/services/format.ts` và thay thế toàn bộ `.toISOString().slice(0, 10)` / `.slice(0, 10)` trên `useLeaderboard.ts`, `useSeasonsManager.ts`, `SeasonsView.vue`, `elo.ts`, `format.ts`.

8. ~~**Thiếu `.order()` khi query danh sách trận đấu từ Supabase (`src/data/supabase/supabaseDataStore.ts`)**~~ — **[ĐÃ XỬ LÝ]**

   - Đã thêm `.order('played_at', { ascending: false })` trong `supabaseDataStore.matches.getAll()` (và sort tương ứng trong `localDataStore.matches.getAll()`).

9. **Hiệu năng `players.saveAll` (`src/data/supabase/supabaseDataStore.ts:18-34`)**

   - Mỗi lần ghi nhận 1 trận, `useLeaderboard` truyền toàn bộ `players.value` vào `saveAll()`, gửi N request `UPDATE` song song dù chỉ có 2–4 người thay đổi điểm.
   - **Cách sửa:** Chỉ truyền `updatedPlayers` vào `store.players.saveAll(updatedPlayers)` hoặc dùng `upsert`.

10. **Cấu hình Supabase hardcode & chưa có phân quyền (`src/utils/supabase.ts`)**

    - URL và publishable key đang viết cứng trong mã nguồn; nên đưa ra biến môi trường `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (`.env` / biến môi trường trên nền tảng deploy) và cân nhắc thêm cơ chế xác thực (ít nhất là PIN/Auth cho thao tác ghi/xóa) vì app đã dùng thực tế.

### Mức độ THẤP (Dọn dẹp & cải thiện khả năng bảo trì)

11. **Class Tailwind không tồn tại trong thang màu mặc định:**
    - Một số class như `to-indigo-750`, `to-orange-605` (trong `src/services/format.ts`), `text-slate-350`, `text-slate-450`, `placeholder-slate-650`, `from-slate-850`, `hover:bg-slate-855`, `text-2xs`, `z-35`, `z-55`, `rounded-3xs` không có trong scale mặc định của Tailwind v4 nên không sinh CSS.
12. **Lặp lại UI Shell & Bottom Nav giữa 4 View:**
    - Khung điện thoại, status bar mockup `9:41`, toast notification và bottom navigation bar đang copy-paste ở `HomeView`, `BatchUpdateView`, `PlayersView`, `SeasonsView`. Nên tách thành các component dùng chung trong `src/components/`.
13. **Khó truy cập `/seasons` và `/players` từ `HomeView`:**
    - Hiện tại từ `HomeView` không có nút trực tiếp mở `SeasonsView` hoặc `PlayersView`.
14. **File boilerplate & metadata chưa cập nhật:**
    - `index.html` vẫn để `<title>Vite App</title>` và `<html lang="">` (nên đổi thành `vi` và tên CLB).
    - Có cả `package-lock.json` và `yarn.lock` — nên chọn 1 package manager và xóa file lock còn lại.
    - Các file template không dùng (`src/components/*`, `src/stores/counter.ts`, `src/views/AboutView.vue`, `src/assets/logo.svg`) và thiếu bộ unit test (có thể thêm Vitest cho `src/services/elo.ts` vì toàn bộ là pure functions, rất dễ test).
