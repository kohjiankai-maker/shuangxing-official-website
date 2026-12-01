# 雙星 Vintage & OUTLET 網站

二手與過季商品的型錄網站。客人逛商品、私訊下單，不用線上付款。
全部用免費方案：Cloudflare Pages（網站）＋ Supabase（資料和照片）＋ Gemini（AI 上架）＋ tawk.to（網站聊天）。

- 網站：`/`（首頁）、`/product.html?id=…`（商品頁）
- 後台：`/admin`（只有你能登入）

---

## 上線步驟（大約 30 分鐘，只要做一次）

### 1. Supabase：放商品資料和照片
1. 到 <https://supabase.com> 註冊，按 **New project**。地區選 **Northeast Asia (Tokyo)** 或 **Southeast Asia (Singapore)**，資料庫密碼自己設一個記下來。
2. 專案建好後，左邊點 **SQL Editor** → **New query**，把 `supabase/schema.sql` 整份貼上，按 **Run**。
3. 左邊點 **Authentication** → **Users** → **Add user** → **Create new user**，填你的 Email 和後台密碼，勾選 **Auto Confirm User**。
4. 回到 **SQL Editor**，跑這一行（email 換成你剛剛填的）：
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = '你的email@gmail.com';
   ```
5. 建議：**Authentication** → **Sign In / Providers**，把 **Allow new users to sign up** 關掉，別人就不能自己註冊。
6. 左邊點 **Project Settings** → **API**（或 **Data API**），記下兩個值：
   - **Project URL**（像 `https://abcd1234.supabase.co`）
   - **anon public** key（或 **Publishable key**）

### 2. Gemini：AI 上架用的免費金鑰
1. 到 <https://aistudio.google.com/apikey>，用 Google 帳號登入。
2. 按 **Create API key**，複製起來。

### 3. GitHub：放程式碼
1. 到 GitHub 按 **New repository**，名稱例如 `shuangxing`，選 **Private** 也可以。
2. 建好後點 **uploading an existing file**，把這個資料夾裡**所有檔案和資料夾**拖進去（不是拖整個資料夾本身），按 **Commit changes**。

### 4. Cloudflare Pages：讓網站上線
1. 到 <https://dash.cloudflare.com> 註冊。
2. 左邊 **Workers & Pages** → **Create** → 選 **Pages** → **Connect to Git** → 連 GitHub，選 `shuangxing`。
3. 設定：
   - Framework preset：**None**
   - Build command：留空
   - Build output directory：`/`
4. 展開 **Environment variables**，加三個：

   | 名稱 | 值 |
   |---|---|
   | `SUPABASE_URL` | 第 1 步的 Project URL |
   | `SUPABASE_ANON_KEY` | 第 1 步的 anon / publishable key |
   | `GEMINI_API_KEY` | 第 2 步的金鑰 |

5. 按 **Save and Deploy**。完成後會給你網址，像 `https://shuangxing.pages.dev`。

> 之後改了環境變數，要到 **Deployments** 按 **Retry deployment** 才會生效。

### 5. tawk.to：網站聊天
1. 到 <https://www.tawk.to> 註冊，建立一個 Property（網站名稱填雙星）。
2. 到 **Administration** → **Chat Widget**，在 Widget Code 裡找到 `s1.src='https://embed.tawk.to/……'`，複製引號裡的網址。
3. 手機裝 tawk.to App，客人傳訊息就會跳通知。

### 6. 進後台設定
1. 打開 `你的網址/admin`，用第 1 步的 Email 和密碼登入。
2. **網站設定**：填 IG 網址、LINE 網址、貼上 tawk.to 網址，按儲存。
3. **上架**：拍照 → 拖進來 → 按「AI 幫我填寫」→ 填售價 → 上架。

---

## 平常怎麼用

| 想做的事 | 在哪裡 |
|---|---|
| 看本月業績、哪件最多人看、哪件放最久 | 後台 → 總覽 |
| 上架新商品 | 後台 → 上架 |
| 有人要了、先保留 | 後台 → 商品 → 狀態改「保留中」 |
| 賣掉了 | 狀態改「已售出」，填實際成交價，就會算進本月業績（商品留在網站上顯示已售出，排到最後） |
| 寄新品通知 | 後台 → 訂閱名單 → 複製 Email，貼到 Gmail 的**密件副本（BCC）**，或下載 CSV |
| 寄生日優惠 | 後台 → 訂閱名單 → 篩選「這個月生日」→ 複製 Email |
| 備份 | 後台 → 網站設定 → 下載備份檔（每月一次） |
| 客人要刪除資料 | 後台 → 訂閱名單 → 刪除 |
| 不想顯示 | 狀態改「隱藏」 |
| 改跑馬燈活動 | 後台 → 網站設定 → 跑馬燈（一行一則） |
| 換 Logo、店名、主色 | 後台 → 網站設定 |

客人可以把好幾件加進**想要清單**，再一次私訊你，網站會把編號和合計金額整理好。
客人按「我想要這件」時，網站會幫他複製一段訊息，裡面有**商品編號**（例如 #12），私訊時你一看就知道是哪件。

## 只有你能登入後台
- 後台的每個動作都會檢查帳號在不在管理員名單（第 1 步第 4 點加的那一行），不在名單上的帳號什麼都改不了。
- 第 1 步第 5 點把「允許註冊」關掉，別人連帳號都開不了。
- 業績、成交價和瀏覽數只有登入後台才看得到，一般訪客看不到。

## 資料存在哪、會不會不見
- 商品、照片、訂閱名單都存在 Supabase（伺服器在日本東京）。
- 免費版一週沒人使用會「暫停」，資料還在，到 Supabase 按 **Resume project** 就恢復。repository 裡的 `.github/workflows/keep-alive.yml` 會每 3 天自動打開網站一次，避免暫停。要啟用的話：GitHub repository → **Settings** → **Secrets and variables** → **Actions** → **Variables** → **New repository variable**，名稱 `SITE_URL`，值填你的網址。
- 免費版沒有自動備份，請**每個月到後台 → 網站設定 → 下載備份檔**一次，存到雲端硬碟。
- 上傳到 GitHub 時，如果看不到 `.github` 資料夾（電腦預設會隱藏點開頭的資料夾），沒關係，這只是防暫停用的，可以之後再補。

## 寄新品通知
用 Gmail 寄的話，收件人一定要放**密件副本（BCC）**，客人才不會看到彼此的 Email。人數多了（一天超過幾百封），可以改用免費的電子報工具，把後台下載的 CSV 匯入。

## 免費額度大概多少
- Cloudflare Pages：網站流量免費、不限量。
- Supabase 免費版：資料庫 500 MB、照片 1 GB。照片上傳時會自動壓縮成一張約 150–300 KB，大約可以放 4,000 張以上。
  一週都沒有人打開網站的話專案會暫停，到 Supabase 按一下 **Restore** 就好。
- Gemini 免費版：每天有使用上限，一天上架幾十件不會碰到。用完了當天就先手動填。注意：免費版的內容 Google 可能拿去改進產品，商品照片沒關係，但不要上傳私人資料。

## 以後想換成自己的網址
買好網域（例如在 Cloudflare 買），到 Cloudflare Pages 專案 → **Custom domains** 加上去就好。

## 本機預覽
在這個資料夾執行 `python3 -m http.server`，打開 <http://localhost:8000>。沒有連 Supabase 時會自動顯示示範商品，後台也能點看看，但不會儲存。
