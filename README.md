# Exotic Ragdoll HK 異國布偶島 — 傳統多頁靜態網站

本網站採用純 HTML5、CSS3 與原生 JavaScript（不含 React），4 個頁面均可獨立修改更新，並已針對 Vercel 部署與 SEO 做好設定。

## 檔案結構

```text
exotic-ragdoll-hk/
├── index.html          # 首頁
├── about.html          # 自我介紹（三貓一龜背景與 IG/FB/Threads 連結）
├── wiki.html           # 毛孩小百科（老貓安寧照護與香港養貓筆記）
├── vet-map.html        # 實時香港獸醫診所地圖（185 間診所 + OpenStreetMap）
├── css/
│   └── style.css       # 共用樣式表
├── js/
│   ├── main.js         # 共用選單互動 + GTM dataLayer whatsapp_click 事件
│   ├── vet-data.js     # 全港 185 間獸醫診所資料庫（可獨立更新）
│   └── vet-map.js      # 實時營業判斷 + 區域篩選 + OpenStreetMap 地圖同步
├── images/
│   ├── hero-family.jpg
│   ├── palliative-care.jpg
│   └── og-banner.jpg
├── sitemap.xml
├── robots.txt
└── vercel.json
```

## 上線前 3 個快速設定

1. **替換自訂網域**：將全部 HTML、`sitemap.xml` 與 `robots.txt` 中的 `https://exoticragdollhk.com` 替換為你的實際網域。
2. **接駁 GTM 與 GA4**：將 4 個 HTML 頁面中的 `GTM-XXXXXXX` 替換為你的 Google Tag Manager 容器 ID，並在 GTM 建立「自訂事件」觸發條件（事件名稱：`whatsapp_click`）連結至你的 GA4 事件代碼。
3. **替換 WhatsApp 聯絡號碼**：將 4 個 HTML 頁面中 `https://wa.me/85200000000` 換成你的實際 WhatsApp 號碼。

## 部署至 Vercel

1. 將整個 `exotic-ragdoll-hk` 資料夾上傳至 GitHub 儲存庫（或直接使用 Vercel CLI 執行 `vercel`）。
2. 於 Vercel 匯入該專案，Framework Preset 選擇 **Other**，Build Command 留空，Output Directory 留空（`.`）。
3. 部署完成後，在 Vercel Project Settings → Domains 綁定你的自訂網域即可。
