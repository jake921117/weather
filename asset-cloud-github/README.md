# 個人資產總額紀錄與趨勢儀表板（雲端會員版）

本系統提供個人於手機 Safari 或電腦瀏覽器登錄每日各金融項目與卡費金額、查詢區間趨勢長條圖與次座標軸折線圖，並將會員帳號與歷史帳目保存在 Cloudflare D1 雲端資料庫，解決單機瀏覽器儲存容易因更換裝置、無痕模式或瀏覽器清理快取而遺失的問題。

---

## 一、使用技術與介面風格

- 執行環境：Cloudflare Workers（ES Modules）
- 雲端資料庫：Cloudflare D1（SQLite）
- 前端介面：純原生 HTML5、CSS3（獨立設計之明亮多色財富風格，搭配分類圖示、多色漸層摘要卡與互動雙軸圖表）、原生 JavaScript（無外部前端框架、無外部 CDN 資源、無第三方追蹤碼）
- 部署工具：Wrangler CLI（透過 `npx wrangler` 執行）
- 本機系統需求：Node.js 20 以上（實測環境為 Node.js 26）

---

## 二、專案檔案結構

- `wrangler.jsonc`：Cloudflare Workers 與 D1 資料庫綁定設定檔
- `schema.sql`：D1 資料庫資料表建立語法參考（首次請求時也會自動建立與補齊新欄位）
- `src/auth.js`：獨立會員驗證與安全模組（唯一帳號與推薦、PBKDF2-SHA256 雜湊、6 碼即時動態驗證碼、階梯式封鎖與自動註銷、Session Cookie、CSRF 驗證、操作紀錄）
- `src/worker.js`：後端 API 路由、跨帳號權限隔離、輸入檢查、安全標頭與靜態資源回應
- `public/index.html`：前端單頁畫面（紫白雙分頁封面、動態驗證碼登入、填寫紀錄、查詢圖表、紀錄與備份）
- `public/assets/app.css`：獨立樣式表（紫白登入封面＋明亮多色財富儀表板，支援 `prefers-reduced-motion`）
- `public/assets/app.js`：前端互動、備忘錄文字解析、雙軸漸層 SVG 圖表與雲端同步程式
- `public/manifest.json`、`public/sw.js`、`public/assets/icon-*.png`：iPhone Safari 加入主畫面 PWA 設定（Service Worker 僅快取靜態檔，絕不快取 `/api/*`）
- `deploy-helper.mjs`、`部署到Cloudflare.bat`：Windows 互動式部署輔助工具（自動以 Chrome 開啟 Cloudflare 授權頁）

---

## 三、部署與日常更新

### 方式 A：在 Windows 直接點兩下部署

1. 開啟專案資料夾 `asset-cloud`。
2. 在 `部署到Cloudflare.bat` 上按兩下。
3. 首次使用會自動以 Chrome 開啟 Cloudflare 授權頁，按下同意授權後即自動建立 D1 資料庫並完成部署。
4. 日後修改程式後再點兩下即可更新線上版本，既有會員帳號與歷史紀錄皆完整保留。

### 方式 B：使用 PowerShell 指令手動操作

```powershell
cd c:\Users\vz3690\Downloads\websitecheck\asset-cloud
npx wrangler login
npx wrangler d1 create personal-asset-db --location apac
# 將回傳的 database_id 填入 wrangler.jsonc 後執行：
npx wrangler deploy
```

---

## 四、帳號、權限與防暴力破解安全設計

- **帳號唯一性與推薦**：每個帳號不分大小寫限一位使用者註冊；重複時由後端查詢資料庫排除已用名稱，推薦最類似且可用的帳號。
- **本機記住帳號（不儲存密碼）**：登入頁提供「記住帳號」選項，僅在該裝置瀏覽器儲存帳號名稱，密碼絕不留存於本機。
- **即時 6 碼動態驗證碼**：每次開啟登入頁由伺服器簽發 6 碼動態驗證碼（於資料庫雜湊保存），限時 120 秒且嚴格單次有效，送出即作廢以防重放。
- **階梯式暴力破解封鎖與自動註銷**：
  - 第 1 次連續輸錯密碼 3 次 → 封鎖 5 分鐘。
  - 解除後若再連續輸錯 3 次 → 封鎖 10 分鐘。
  - 再連續輸錯 3 次 → 封鎖 30 分鐘。
  - 再連續輸錯 3 次 → 封鎖 60 分鐘，並彈出嚴重警告視窗提醒「再錯將自動註銷帳號」。
  - 60 分鐘解除後若再度輸錯密碼 → 自動註銷該帳號，立即清除所有登入憑證與帳目資料並封存該帳號（無法再登入或重設密碼）。
  - 正常登入成功或於註銷前以 8 碼西元生日成功重設密碼時，累積階段即自動歸零。
- **單向雜湊與隔離**：密碼與 8 碼西元生日採 `PBKDF2-SHA256`（100,000 次迭代）加隨機鹽值保存；所有資料 API 皆強制驗證 Session Cookie、CSRF Token 與 `WHERE user_id = ?` 跨帳號隔離。

---

## 五、資料備份與還原

- **前端備份**：於「紀錄與備份」分頁點選「匯出備份檔」下載 `.json` 檔案，或複製全部備份文字另存；還原時支援合併或取代模式。
- **資料庫匯出**：`npx wrangler d1 export personal-asset-db --remote --output=backup-d1.sql`
