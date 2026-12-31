# 香水夢遊 Parfum Tournée

香水品牌「香水夢遊」的形象網站。把畢業展的 AR 互動體驗搬進瀏覽器：跟著主角可琳走完三章故事，從慌亂的早晨走到自在的自己，再接到香水「白日慵懶」的商品頁選購。

**線上展示：** https://andychia0309.github.io/ParfumeTournee/

## 網站內容

| 頁面 | 內容 |
| --- | --- |
| 首頁 | 邀請函開場動畫（點擊開啟有聲播放、支援鍵盤、減少動態，點開後可跳過，待機時可按 Esc 離開，同分頁僅播一次）、光塵粒子（手機選單同款）、品牌故事、故事流程、角色介紹（12 個第一印象詞可複選，點選後化為飄浮文字雲）、線上互動入口、香水主視覺、關於我們 |
| 線上互動 | 三章互動故事：去背角色影片、配音與點擊、搓動、拖曳等手勢互動 |
| 選購香水 | 商品頁、3D 香水瓶檢視器（依裝置顯示操作提示、可拖曳旋轉、縮放、切換視角）、香調時間軸、顧客評論、全尺寸原頁購買 Modal（桌機雙欄、平板沿用右欄、手機直式底部固定價格／容量／數量／加購、手機橫式右欄固定，加購成功後開啟購物車抽屜） |
| 購物車 | 側邊購物車、購物車頁（勾選、數量、禮物包裝） |
| 結帳流程 | 需登入後填寫資料、選擇超商門市、確認訂單、付款彈窗、訂單成立 |
| 會員中心 | 登入、註冊、重設密碼、訂單紀錄與明細、桌機與手機補付、收件地址（新增、編輯、刪除） |

### 三章互動故事

| 章節 | 互動 | 對應香調 |
| --- | --- | --- |
| 第一章｜失控的清晨 | 碰花瓣、看時鐘、遞飲料、連點三下推開窗戶 | 前調：西瓜、薄荷、紅醋栗 |
| 第二章｜浴缸裡的泡泡 | 搓泡泡、戳泡泡、把毛巾拖給可琳、拉開毛巾 | 中調：玫瑰、月季、伯爵茶 |
| 第三章｜鏡中的自己 | 撥開鏡面霧氣、三隻 BOBO 接力傳香水、噴香水 | 後調：雪松、沉香、岩蘭草 |

## 技術特色

- **原生 HTML、CSS、JavaScript**：採用 Vite 建置原生多頁網站，檔案分類比照 Vue／React 專案
- **行動優先的響應式版面**：手機為基礎、桌機覆寫，尺寸用 `rem`，視窗高度用 `svh`
- **透明背景的角色影片**：Chromium 播放 WebM（VP9），Safari／iPhone 播放透明 HEVC；影片可精準停在指定影格，並處理 iOS 的播放限制
- **配音與動畫同步**：以 Web Audio 對齊影片時間軸，手勢互動時配音跟著進度播放
- **3D 檢視器**：Three.js 呈現香水瓶；程式以低優先提早下載，首屏完成後才建立 3D，不拖慢首屏
- **完整的購物流程**：購物車、結帳與會員資料存在瀏覽器 storage，不需要後端即可操作（前端示意，不會真的扣款）
- **無障礙**：所有點擊、拖曳、滑動互動都有可用鍵盤操作的按鈕替代，並尊重「減少動態」偏好；頁首捲動時自動收合，鍵盤焦點進入時會展開

## 目錄結構

```
index.html              首頁
favicon.ico             網站圖示（由品牌「香」字轉出，15 頁共用）
pages/                  其他頁面（story、shop、checkout、member）
src/
  styles/               全站基礎樣式：設計變數、重設樣式、無障礙、login-notice.css 會員登入切換帳號提示
  lib/                  共用工具（網站路徑、storage、格式化）
  stores/               購物車資料
  layouts/              每頁共用的字型與基礎樣式（base）、分享資訊（head）、跳到主要內容連結（skip）
  components/           共用元件，每個元件的 JS、CSS 與 HTML 模板放在同一個資料夾
  views/                各頁面的 JS 與 CSS；<組>/partials/ 放該組共用的 HTML 片段
assets/                 圖片、圖示、影片、配音
vendors/                Three.js、MonteCarlo 字型
scripts/                建置組頁（render.mjs）、輸出檢查（check.mjs）、截圖（screens.mjs）
tests/
  unit/                 Vitest 單元測試
  e2e/                  Playwright 測試（Chromium、WebKit）
```

## 本機預覽

使用 Node.js 24，首次執行 `npm ci`。開發時用 `npm run dev`，修改 partial 後重新整理。原始 HTML 含建置標記，直接開檔或用靜態伺服器提供原始碼會缺少共用內容。

```sh
npm run lint
npm test
npm run build
npm run check
npm run e2e
npm run preview -- --host 127.0.0.1 --port 4173 --base=/ParfumeTournee/
```

[本機預覽](http://127.0.0.1:4173/ParfumeTournee/) 使用 dist。E2E 本機跑 Chromium（Google Chrome）與 WebKit，CI 只跑 Chromium（日常、推送 develop 與正式發佈前的測試分級見 [專案開發規格 §9](專案開發規格.md#release)）。要重拍兩種尺寸，可建立 .local 目錄並在預覽執行時跑 `node scripts/screens.mjs after http://127.0.0.1:4173/ParfumeTournee/`。截圖測試阻擋外部字型，使用減少動態設定。

## 開發說明

參閱 [專案開發規格](專案開發規格.md)。

- 15 個入口維持原網址。頁面內的 `<!-- @header -->` 等標記由 scripts/render.mjs 的 `partials` 白名單對應到 src/layouts、src/components、src/views/<組>/partials 的模板，並產生相對路徑、導覽狀態、結帳變體與分享資訊。新增標記時要登記白名單，check 會擋下未登記的標記與被複製進 dist 的模板。新增入口時更新檢查數量和描述。
- site.js 提供 PT 路徑和儲存工具，也集中維護運費、折扣碼、主導覽與社群連結（建置時代入各頁），PT.signIn 統一登入，PT.sortOrders 保留同日訂單順序。結帳以 sessionStorage 的 pt-checkout-items 保存本分頁選品快照。購物車沿用 pt-cart 商品 ID。會員、門市、付款、優惠和重設皆為前端示範，請只用測試資料。故事由各章資料與 player.js 控制。
- MonteCarlo 採用 vendors/fonts/montecarlo 內附 OFL 字型。中文採用本機源流明體、Google Fonts 的 Noto Serif TC 或系統襯線字，未散布額外中文字型。
- 一般 CI 做檢查，Pages 工作流程只接受手動觸發，發佈對象為 dist。切換網站網址時同步調整 scripts/render.mjs 的 site 與預覽路徑。

### 購物資料流

```mermaid
flowchart TD
    cart["購物車（localStorage：pt-cart）"]
    snapshot["結帳快照（sessionStorage：pt-checkout-items）"]
    info["填寫／確認（sessionStorage：pt-checkout-info）"]
    order["建立訂單：待付款（pt-orders／pt-checkout-order）"]
    paid["付款成功：處理中／已付款（更新 pt-orders、扣已購數量、清草稿）"]
    member["會員中心（讀取 pt-orders、待付款可補付）"]

    cart -->|勾選前往結帳| snapshot
    snapshot -->|填寫資料| info
    info -->|確認送出| order
    order -->|完成付款| paid
    order -->|查詢或待付款補付| member
    member -->|補付成功| paid
```

- **`localStorage`（跨分頁持久）**：`pt-cart` 與 `pt-orders` 在關閉分頁或重新整理後仍會保留；會員中心會讀取 `pt-orders` 並跨分頁同步，待付款訂單也能在此補付。
- **`sessionStorage`（僅限本分頁）**：`pt-checkout-items`、`pt-checkout-info` 與 `pt-checkout-order` 只保留在當下結帳分頁；付款成功且符合本分頁草稿時，會清除草稿並從 `pt-cart` 扣除已購數量（付款失敗或取消則維持「待付款」）。
- **為什麼多一層快照**：購物車可只勾選部分商品結帳，先將本次選品寫入 `pt-checkout-items`，即使在別的分頁改動購物車，也不會誤結未勾選的商品。
- **首頁第一印象紀錄**：`pt-colleen-words`（最近 20 筆選詞）與 `pt-colleen-last-sent`（各詞最後點選時間戳，單詞冷卻 3 秒）皆存在 `localStorage`，僅保留於使用者的瀏覽器。

## 開發流程

分支、commit 命名與版本規則見 [CONTRIBUTING.md](CONTRIBUTING.md)。
