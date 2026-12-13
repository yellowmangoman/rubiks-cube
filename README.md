# 魔術方塊解題教練

手機用的網頁 App，支援 2×2、3×3、4×4、5×5 魔術方塊：

- 讀出方塊：拍照掃描六面、手動塗色（AI 隨意拍只能在 Claude 裡開啟時使用）
- 選解法：新手層先法、CFOP、Roux、ZZ、最少步數；4×4／5×5 降階法
- 3D 一步一步示範
- 教學課程、公式表、公式小測驗、轉動記號說明、解法介紹
- 轉出花樣

整個 App 就是一個 `index.html`，不用編譯。three.js 從 cdnjs 載入。

## 部署

Vercel 匯入這個 repo 即可（Framework Preset 選 Other，不用 build 指令），推到 `main` 就會自動更新。

## Vercel 上的檔案（`vercel/` 資料夾是備份）

- 殼 `index.html`：從 jsDelivr 讀這個 repo 某個 commit 的 `index.html`。
- `api/vision.js`：AI 照片辨識，伺服器端呼叫 Gemini。金鑰放在 Vercel 環境變數 `GEMINI_API_KEY`，不在程式碼裡。
