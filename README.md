# 個人資產總額紀錄與趨勢查詢（雲端會員版）

本系統提供個人於手機 Safari 或電腦瀏覽器登錄每日各金融項目與卡費金額、查詢區間趨勢長條圖與次座標軸折線圖，並將會員帳號與歷史帳目保存在 Cloudflare D1 雲端資料庫，解決單機瀏覽器儲存容易因更換裝置、無痕模式或瀏覽器清理快取而遺失的問題。

本專案僅供個人自用設計；若未來有計畫作為機關對外服務或供不特定人使用，請先依臺北市政府資通安全管理規定洽請機關資訊單位介入評估。

---

## 一、使用技術與套件

- 執行環境：Cloudflare Workers（ES Modules）
- 雲端資料庫：Cloudflare D1（SQLite）
- 前端介面：原生 HTML5、CSS3（沿用臺北市政府共用樣式 `tp.css` 並以 `app.css` 延伸手機版型）、原生 JavaScript（無外部前端框架、無外部 CDN 資源、無第三方追蹤碼）
- 部署工具：Wrangler CLI（透過 `npx wrangler` 執行，無須預先全域安裝）
- 本機系統需求：Node.js 20 以上（實測環境為 Node.js 26）

---

## 二、專案檔案結構

- `wrangler.jsonc`：Cloudflare Workers 與 D1 資料庫綁定設定檔
- `schema.sql`：D1 資料庫資料表建立語法參考（系統首次收到請求時也會自動建立不存在的資料表）
- `src/auth.js`：獨立會員驗證與安全模組（帳號格式檢核、重複帳號推薦、PBKDF2-SHA256 雜湊、失敗鎖定、Session Cookie、CSRF 驗證、操作紀錄）
- `src/worker.js`：後端 API 路由、跨帳號權限隔離、輸入檢查、安全標頭與靜態資源回應
- `public/index.html`：前端單頁畫面（會員登入、註冊、忘記密碼重設、填寫紀錄、查詢圖表、紀錄與備份）
- `public/assets/tp.css`、`public/assets/app.css`：樣式表
- `public/assets/app.js`：前端操作、備忘錄文字解析、雙軸 SVG 圖表繪製與雲端同步程式
- `public/manifest.json`、`public/sw.js`、`public/assets/icon-*.png`：iPhone Safari 加入主畫面 PWA 設定（Service Worker 僅快取靜態檔，絕不快取 `/api/*`）
- `deploy-helper.mjs`、`部署到Cloudflare.bat`：Windows 互動式部署輔助工具

---

## 三、安裝、部署、更新與停止

### 方式 A：在 Windows 直接使用部署輔助工具

1. 開啟專案資料夾 `asset-cloud`。
2. 在 `部署到Cloudflare.bat` 上按兩下。
3. 依畫面指示於瀏覽器完成 Cloudflare 登入授權後，工具會自動建立 D1 資料庫 `personal-asset-db`、將資料庫識別碼寫入 `wrangler.jsonc`，並完成部署。
4. 部署完成後，終端機畫面會顯示專屬網址（格式為 `https://personal-asset-cloud.<您的子網域>.workers.dev`）。

### 方式 B：使用 PowerShell 指令手動操作

```powershell
cd c:\Users\vz3690\Downloads\websitecheck\asset-cloud

# 1. 登入 Cloudflare 帳號（會開啟瀏覽器授權）
npx wrangler login

# 2. 建立免費的 Cloudflare D1 雲端資料庫（只需做一次）
npx wrangler d1 create personal-asset-db
```

執行第 2 步後，畫面會顯示一組 `database_id`（例如 `"xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"`）。請打開 `wrangler.jsonc`，將 `REPLACE_WITH_YOUR_D1_DATABASE_ID` 替換為該組識別碼並存檔，接著執行部署：

```powershell
# 3. 部署至 Cloudflare Workers
npx wrangler deploy
```

### 日常更新與本機預覽

- **更新程式**：修改檔案後，再執行一次 `npx wrangler deploy`（或再次點開 `部署到Cloudflare.bat`），既有 D1 資料庫裡的會員帳號與歷史紀錄皆會完整保留。
- **本機預覽開發**：執行 `npm run dev`（即 `npx wrangler dev`）。
- **停止對外服務**：登入 Cloudflare Dashboard（`https://dash.cloudflare.com`）→ 左側選單「Workers & Pages」→ 點進 `personal-asset-cloud` →「設定」即可停用路由或刪除 Worker（刪除 Worker 不會自動刪除 D1 資料庫，可另於「Storage & Databases」→「D1 SQL Database」管理）。

---

## 四、設定檔與資料表說明

設定檔為 `wrangler.jsonc`，不需設定額外密碼或環境變數；資料庫透過 Cloudflare 原生 Binding 名稱 `DB` 綁定。

D1 資料庫包含五張資料表（見 `schema.sql`）：

1. `users`：會員帳號、小寫唯一索引（`username_lower UNIQUE`）、密碼雜湊（`password_hash`）、8 碼西元生日雜湊（`birthday_hash`）、自訂品項欄位清單（`field_defs_json`）。
2. `sessions`：伺服器端登入憑證雜湊（`token_hash`）、對應會員編號、每條連線獨立的 `csrf_token`、到期時間（7 天）。
3. `records`：每日資產紀錄，以 `UNIQUE(user_id, record_date)` 確保每位會員每天最多一筆紀錄。
4. `auth_attempts`：登入與忘記密碼重設之失敗次數與鎖定到期時間。
5. `audit_logs`：關鍵操作紀錄（註冊、登入成功/失敗、登出、密碼重設、變更密碼、儲存/匯入/刪除紀錄），不記載明文密碼、明文生日或完整金額明細。

---

## 五、帳號、權限與安全設計

- **帳號唯一性與推薦**：每個帳號不分大小寫限一位使用者註冊；重複時由後端產生最接近的候選名稱，查詢資料庫排除已使用名稱後回傳推薦清單。
- **單向雜湊保存**：密碼與 8 碼西元生日皆使用 Web Crypto API 的 `PBKDF2-SHA256`（100,000 次迭代，Cloudflare Workers 上限）搭配隨機 16 位元組鹽值保存，資料庫與紀錄皆無明文。
- **跨帳號資料隔離**：所有資料讀寫 API 皆於伺服器端驗證 Session Cookie 並強制帶入 `WHERE user_id = ?`，使用者無法讀取或刪除其他帳號的紀錄。
- **跨站偽造防護與登出失效**：所有寫入與刪除請求皆須於標頭夾帶該次 Session 對應的 `X-CSRF-Token`；登出或重設密碼時立即從資料庫刪除對應 Session，舊憑證即刻失效。
- **暴力嘗試鎖定**：登入與忘記密碼重設若連續輸入錯誤達 5 次，鎖定該來源 15 分鐘（回傳 HTTP 429）。
- **安全回應標頭**：所有回應皆附加 `Content-Security-Policy`（禁止內嵌 script 與 style）、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: strict-origin-when-cross-origin`；HTTPS 連線附加 HSTS；`/api/*` 回應附加 `Cache-Control: no-store`。

---

## 六、資料備份與還原

### 前端操作（推薦日常使用）

1. 登入後點選「紀錄與備份」分頁。
2. 點選「匯出備份檔」下載 `.json` 檔案，或點選「複製全部備份文字」另存於個人備忘錄。
3. 需要還原時，於同一頁選擇「與現有紀錄合併」或「取代目前全部紀錄」匯入該備份檔即可。

### 資料庫層級備份（管理維護用）

```powershell
# 匯出整個 Cloudflare D1 雲端資料庫為 SQL 檔
npx wrangler d1 export personal-asset-db --remote --output=backup-d1.sql
```

建議正式使用前先執行一次匯出與還原測試，確認備份檔可正常復原。

---

## 七、已知限制與注意事項

1. **以 8 碼西元生日重設密碼的風險**：本功能依使用者指定需求實作。若熟知帳號與個人生日的第三方取得網址，仍存在猜測重設密碼的風險。已採取 PBKDF2 雜湊、連續錯誤 5 次鎖定 15 分鐘與重設後強制登出所有舊裝置作為緩解措施，仍建議帳號名稱避免使用真實姓名或公開常用的 ID。
2. **Cloudflare 免費額度**：Cloudflare Workers 與 D1 免費方案每日讀寫額度極充裕，足以負荷個人與少數親友日常記帳；若日後流量大幅增加，請於 Cloudflare 控制台檢視用量。
3. **非機關正式上線系統**：本系統未經機關資訊單位弱點掃描、未經數位發展部無障礙檢測（Freego），且未接入市府單一簽入或臺北通。若未來欲轉為機關業務或對外民眾服務使用，須先由機關資訊單位進行資安防護分級、個資告知與檢測程序。
