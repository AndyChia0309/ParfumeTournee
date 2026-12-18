# 版本管理規範

## 分支

| 分支 | 用途 | 內容從哪裡來 | tag |
| --- | --- | --- | --- |
| `develop` | 開發：日常修改都在這裡 | 直接 commit，或合併 `feature/`、`fix/` 分支 | 不加 |
| `testing` | 測試：準備上線的版本 | 只從 `develop` 合併 | `v0.2.0-rc.1` |
| `main` | 上線：測試通過的版本 | 只從 `testing` 或 `hotfix/` 合併 | `v0.2.0` |

```
develop ──合併──▶ testing ──測試通過──▶ main
   ▲                                     │
   └────────── hotfix 修完同步回來 ◀──────┘
```

較大的修改可以另開短期分支，合併後刪除。名稱用英文小寫與連字號：

- `feature/order-filter`：新功能，從 `develop` 開
- `fix/cart-drawer-scroll`：修正問題，從 `develop` 開
- `hotfix/payment-button`：上線版本的緊急修正，從 `main` 開

## Commit 命名

格式：`前綴(範圍): 說明`。冒號用半形，後面空一格；說明用中文，一次 commit 只做一件事。

### develop（開發）

範圍寫頁面或區塊，例如：首頁、選購香水、購物車、結帳流程、會員中心、線上互動、共用元件、基礎樣式。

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
- `testing` 與 `main` 合併時要用 `--no-ff` 並寫上規定的訊息；在 GitHub 網頁合併 PR 時，也要把預設標題改成規定的格式
- 合併 `feature/`、`fix/` 到 `develop` 時，可以保留 Git 自動產生的 `Merge branch ...`
- `main` 與 `testing` 不能強制覆寫（force push），也不能刪除

最新一筆 commit 的前綴寫錯時，**還沒推送**可以直接改：

```
git commit --amend -m "fix(購物車): 修正側欄無法捲動"
```

已經推送就保留原樣，下一筆寫對即可。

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
git add .
git commit -m "feat(會員中心): 訂單紀錄新增狀態篩選"
git push
```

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

**4. 緊急修正**（只在上線版本出問題時）

```
git switch main
git pull
git switch -c hotfix/payment-button
git add .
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
