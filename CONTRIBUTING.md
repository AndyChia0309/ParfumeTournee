# 開發規範

前半是版本管理（分支、commit、版號、操作步驟），後半是[程式風格](#程式風格)與[測試](#測試)。

## 分支

| 分支 | 用途 | 內容從哪裡來 | tag |
| --- | --- | --- | --- |
| `develop` | 開發：完成的修改都集中在這裡 | 壓成 1 筆的 `feature/`、`fix/` 分支；小改動可以直接 commit | 不加 |
| `testing` | 測試：準備上線的版本 | 只從 `develop` 合併 | `v0.2.0-rc.1` |
| `main` | 上線：測試通過的版本 | 只從 `testing` 或 `hotfix/` 合併 | `v0.2.0` |

```
feature/、fix/
   │ 壓成 1 筆（squash）
   ▼
develop ──合併──▶ testing ──測試通過──▶ main
   ▲                                     │
   └────────── hotfix 修完同步回來 ◀──────┘
```

開發時從 `develop` 開短期分支，合併後刪除。名稱用英文小寫與連字號：

- `feature/order-filter`：新功能，從 `develop` 開
- `fix/cart-drawer-scroll`：修正問題，從 `develop` 開
- `hotfix/payment-button`：上線版本的緊急修正，從 `main` 開

短期分支的規則：

- 分支上可以有多筆小 commit，前綴同樣照 `develop` 的規則
- 功能、測試和文件都完成後，才壓成 1 筆合併到 `develop`
- 不同功能分開開分支、分開合併，不要把整個版本壓成 1 筆
- 一行錯字這類一筆就能完成的小改動，可以直接 commit 到 `develop`

## Commit 命名

格式：`前綴(範圍): 說明`。冒號用半形，後面空一格；說明用中文，一次 commit 只做一件事。

- 需要內文時，標題後空一行再寫；不加 `Co-Authored-By` 等署名行
- 暫存只用明確路徑（`git add -- <路徑>`），不用 `git add .` 或 `git add -A`，避免混進別人的修改

### develop（開發）

範圍寫頁面或區塊，例如：首頁、選購香水、購物車、結帳流程、會員中心、線上互動、共用元件、基礎樣式。

`test` 只用在 `testing`。在 `develop` 只補測試時，修偶發失敗用 `fix`，其他用 `chore`。

| 前綴 | 內容類型 | 範例 |
| --- | --- | --- |
| `feat` | 新增功能或內容 | `feat(會員中心): 訂單紀錄新增狀態篩選` |
| `fix` | 修正錯誤 | `fix(購物車): 修正側欄無法捲動` |
| `style` | 版面與視覺調整 | `style(首頁): 調整手機 Hero 間距` |
| `refactor` | 整理程式，功能與畫面不變 | `refactor(結帳流程): 抽出共用表單驗證` |
| `assets` | 圖片、影片、音檔、字型 | `assets(線上互動): 畫框圖改為 AVIF` |
| `docs` | 說明文件 | `docs(版本管理): 補充 tag 規則` |
| `chore` | 設定、工具與其他雜項 | `chore(專案): 更新 .gitignore` |

### testing（測試）

範圍寫測試版號。這裡只放合併紀錄，測出的問題回 `develop` 用 `fix` 修正，再合併一次並把 rc 加 1。

| 前綴 | 內容類型 | 範例 |
| --- | --- | --- |
| `test` | 一個新的測試版本 | `test(v0.2.0-rc.1): 測試訂單篩選` |

### main（上線）

範圍寫正式版號。

| 前綴 | 內容類型 | 範例 |
| --- | --- | --- |
| `release` | 測試通過，正式上線 | `release(v0.2.0): 訂單紀錄篩選` |
| `hotfix` | 上線版本的緊急修正 | `hotfix(v0.2.1): 修正付款按鈕無法點擊` |

## 自動檢查與分支保護

推送到 GitHub 後，Actions 會依分支檢查 commit 前綴，結果顯示在 commit 旁邊（綠勾通過，紅叉不符合）。

- 檢查在推送後才執行，會提醒但不會擋下推送
- 第一筆 commit（建立專案）不檢查
- 合併 `feature/`、`fix/` 到 `develop` 時用 `git merge --squash`；在 GitHub 網頁合併 PR 時選「Squash and merge」
- `testing` 與 `main` 合併時要用 `--no-ff` 並寫上規定的訊息，不用 squash；在 GitHub 網頁合併 PR 時選「Create a merge commit」
- 在 GitHub 網頁合併 PR 時，都要把預設標題改成規定的格式
- `main` 與 `testing` 不能強制覆寫（force push），也不能刪除

最新一筆 commit 的前綴寫錯時，**還沒推送**可以直接改：

```
git commit --amend -m "fix(購物車): 修正側欄無法捲動"
```

已經推送就保留原樣，下一筆寫對即可。所以推送到 `develop` 前，先把 commit 整理好。

## 版號

`v主版號.次版號.修訂號`

- 主版號：重大改版；第一次正式對外上線時使用 `v1.0.0`
- 次版號：新增功能或一批改版
- 修訂號：`hotfix` 修正

## 操作步驟

以下以 `v0.2.0` 為例。

**1. 開發**

```
git switch develop
git pull
git switch -c feature/order-filter
git add src/views/member/
git commit -m "feat(會員中心): 新增狀態篩選按鈕"
```

分支上可以繼續加 commit。功能、測試和文件都完成後，壓成 1 筆合併到 `develop`：

```
git switch develop
git pull
git merge --squash feature/order-filter
git commit -m "feat(會員中心): 訂單紀錄新增狀態篩選"
git push
git branch -D feature/order-filter
```

squash 後 Git 不會把短期分支視為已合併，所以刪除時要用 `-D`；刪除前先確認內容都已進 `develop`。分支推送過的話，再用 `git push origin --delete feature/order-filter` 刪除遠端分支。

**2. 送測試**

```
git switch testing
git pull
git merge --no-ff develop -m "test(v0.2.0-rc.1): 測試訂單篩選"
git tag -a v0.2.0-rc.1 -m "測試訂單篩選"
git push origin testing v0.2.0-rc.1
```

**3. 上線**

```
git switch main
git pull
git merge --no-ff testing -m "release(v0.2.0): 訂單紀錄篩選"
git tag -a v0.2.0 -m "訂單紀錄篩選"
git push origin main v0.2.0
```

送測試和上線都維持 `--no-ff`，不用 squash。squash 會讓 Git 不知道 `develop` 的內容已經合併過，之後再合併容易衝突。

**4. 上線後同步文件**

上線後要更新的文件集中成 1 筆，不要每份文件各 commit 一次。

```
git switch develop
git pull
git add README.md 專案開發規格.md
git commit -m "docs(專案): 同步 v0.2.0 上線紀錄"
git push
```

只加入這次要更新的文件。

**5. 緊急修正**（只在上線版本出問題時）

```
git switch main
git pull
git switch -c hotfix/payment-button
git add src/components/payment-dialog/
git commit -m "fix(結帳流程): 修正付款按鈕無法點擊"
git switch main
git merge --no-ff hotfix/payment-button -m "hotfix(v0.2.1): 修正付款按鈕無法點擊"
git tag -a v0.2.1 -m "修正付款按鈕無法點擊"
git push origin main v0.2.1
git switch develop
git pull
git merge --no-ff main -m "chore(同步): 合併 v0.2.1 緊急修正"
git push
```

## 程式風格

適用 `index.html`、`pages/`、`src/`、`scripts/`、`tests/`。`vendors/`、`viewer.js`、`viewer.html` 內含已壓縮的程式，不套用也不重新格式化。

新程式與改到的段落要符合規範；沒碰到的舊程式不必順手改，要整理就另開一筆。不對 `src/` 整批跑 Prettier。標「自動」的項目由 `npm run lint`、`npm test` 或 `npm run check` 檢查，CI 也會跑，其餘在審查時看。既有違規以逐處豁免或待整理清單為基線，只減不增。

### JavaScript

- **IIFE＋`window.PT`**（自動）：每檔包在 `(() => { … })()`，要共用的才掛到 `PT`，不用 ES module。唯一例外是 `viewer.js`。
- **嚴格模式**：新的 IIFE 在函式內第一行寫 `'use strict'`，已有的保留。舊檔要補時逐檔處理，先確認沒有依賴 `this` 指向 `window` 或未宣告就賦值；參數有預設值、解構或其餘參數的函式，不能在函式內加這行。ESLint 以 script 解析，不代表執行時就是嚴格模式。
- **載入順序**（自動）：`src/lib/site.js` 先於所有使用 `PT` 的程式。不使用 `PT` 的首屏腳本可以更早，但要登記到 `scripts/check.mjs`。
- **路徑**：JS 產生的連結用 `PT.page()`，圖片與素材用 `PT.url()`，備用圖也一樣。
- **檔頭註解**（自動）：第一行寫用途，有載入順序限制時一併寫。註解用繁體中文，只寫「為什麼」與不明顯的限制。
- **儲存**（自動）：一律用 `PT.store`，不直接呼叫 `localStorage`、`sessionStorage`；要用 `sessionStorage` 時傳給 `area` 參數。key 以 `pt-` 開頭，不存密碼與卡號。`PT.store.set()` 回傳 `true` 才能顯示「已儲存」。
- **讀出的資料要驗證**：storage 的內容可能損壞，先檢查型別與每個項目，固定選項用白名單，不合就退回預設。
- **輸出文字**（自動，只警告）：純文字用 `textContent`。需要 HTML 樣板時，每個動態資料都要經 `PT.esc`。`PT.esc` 擋不住 `javascript:` 網址，來自 storage 的網址要另外驗證。
- **表單**（HTML 部分自動）：寫 `method="dialog"`，欄位不加 `name`，避免 JS 沒載入時個資進到網址。只有需要互斥的 radio 可以有 `name`，白名單在 `scripts/check.mjs`。
- **事件與計時器**：不用輪詢同步狀態，改用事件；`setInterval` 會被擋下（自動）。重設計時器前先清舊的，元件移除時清掉計時器、`requestAnimationFrame`、觀察器與全域監聽。倒數以截止時間計算，不累減。
- **`matchMedia`**：流程要往下走時讀當下的 `matches`，不要只等 `change` 事件。
- **綁定元素**：新程式以 `data-*` 或表單 `id` 找元素，class 只給樣式與 `is-*` 狀態。

```js
PT.store.set('pt-checkout-items', items, sessionStorage); // 正
sessionStorage.setItem('pt-checkout-items', '[]');        // 反：會被 lint 擋下

ul.innerHTML = `<li>${PT.esc(item.name)}</li>`;           // 可接受
ul.innerHTML = `<li>${item.name}</li>`;                   // 反：資料會被當成 HTML
```

真的需要例外時，在同一行停用該規則並寫明理由：

```js
timer = window.setInterval(tick, 100); // eslint-disable-line no-restricted-properties -- 配音循環排程，stopLoop 會清除
```

### CSS

- **Mobile-First**（自動）：手機是基礎樣式，寬度用 `min-width` 覆寫。可用的斷點與唯一允許的 `max-width` 條件見 `tests/unit/breakpoints.test.js`。
- **單位**：尺寸與間距用 `rem`，視窗高用 `svh`；`px` 只用在細線、斷點、遮罩細節與 `--min-*` 下限。
- **點擊區**：真正可互動的目標用 `var(--min-tap)` 設最小寬高，不寫 `44px` 或 `2.75rem`；桌機根字級縮到 14px 時，`2.75rem` 只有 38.5px。舊的 `2.75rem` 不可全站直接換算：先確認是互動目標而非表格格子等排版高度，再驗相鄰目標、排版與實際命中區。
- **顏色與動態**：用 `src/styles/tokens.css` 的變數。半透明與深淺用 `color-mix` 從變數衍生，不寫死色碼；`mask` 裡只代表透明度的黑白除外。
- **整理重複色票**：同名覆寫先確認繼承結果再移除，異名變數先遷移引用再移除。用途不同的變數即使同色也不合併，例如欄框與細線。停用、錯誤這類共用語意可升為 token；單頁狀態色先留在該頁，跨頁共用時再提取。改動後要驗對比。
- **動畫**：新的 `@keyframes` 只動 `transform` 類屬性與 `opacity`；hover、focus 的短暫變色可以用 `transition`，時間用 `--duration-hover`；不對寬高、位置等版面屬性做轉場。要尊重 `prefers-reduced-motion`，無限循環的動畫離開畫面或分頁隱藏時要暫停。
- **既有動畫**：下列四處不照上一條，不要當成新程式的範例。改動時都要驗減少動態與實機。
  - 例外：`intro-glow`（開場文字光暈）、`text-reveal`（文字遮罩）。
  - 待改：`exhibition-pan`（展圖平移）先補離開畫面與分頁隱藏時暫停，驗證裁切後再改用 `transform`；`chapter-hotspot-pulse`（熱點光圈）可改成偽元素縮放加淡出。
- **WebKit 位移**：寬度會變又有動畫的元素，不用 `translate: -50%` 置中，WebKit 會沿用舊寬度算位移而跳動。改用固定寬度，或由外層 grid／flex 置中，並在 iPhone 真機確認。
- **`!important`**：只用於減少動態、`[hidden]` 與報讀專用樣式；其他情況要註明蓋過哪條規則。移除舊的之前，先人工確認它的用途。

```css
box-shadow: 0 2px 6px color-mix(in srgb, var(--color-burgundy) 18%, transparent); /* 正 */
box-shadow: 0 2px 6px rgb(97 19 23 / 18%);                                        /* 反 */
```

### HTML 與素材

- 共用元件的 HTML、CSS、JS 放在同一個 `src/components/<名稱>/`；新模板要登記到 `scripts/render.mjs` 的 `partials`（自動）。
- `<img>` 要有 `alt`、`width`、`height`（HTML 部分自動）。裝飾圖寫 `alt=""` 即可；內嵌 SVG 與裝飾容器加 `aria-hidden="true"`。
- 點陣圖用 `<picture>` 提供 AVIF，`<source>` 要寫 `type`；AVIF 從原圖重新輸出，不可只改副檔名。首屏以外的圖加 `loading="lazy"`。
- 故事影片同時提供 `.webm` 與透明 HEVC `.mp4`。
- 刪除素材前先搜尋整個專案，包含由程式組出的檔名；字型與函式庫的授權檔要保留。
- 運費、折扣碼、主導覽與社群連結只寫在 `site.js`，商品價格只寫在 `cart-store.js`。

## 測試

| 時機 | 執行 |
| --- | --- |
| 日常修改與複驗 | `npm run lint`、`npm test`、受影響的 E2E（Chromium 與 WebKit） |
| 推送 `develop` | CI 自動跑完整 Chromium |
| 正式發佈前 | 本機跑一次完整雙引擎 |

改到 HTML、素材或建置流程時，加跑 `npm run build && npm run check`。

- **負對照**：新功能與修正都要有「把程式改壞就會失敗」的測試，並在專案外的複本實際改壞確認一次。斷言前不要先做會讓結果成立的操作。
- **不用固定等待**（自動）：不用 `waitForTimeout`。等條件用 `expect` 或 `expect.poll`，等時間用 `page.clock`。只有確認「這段時間內沒有發生」且無法用 `clock` 時可以例外，並在同一行寫理由。
- **單元測試**：用 `runInNewContext` 載入 IIFE，不為了測試改成 ES module。
- **外部請求**：E2E 一開始就擋下外部網址，不依賴網路。
- **換頁**：改登入狀態或 storage 後再換頁前，先等 `page.waitForLoadState()`。
- **偶發失敗**：先找出原因並用固定時序重現，不可只加長等待或重試。
