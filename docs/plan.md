# Uygulama Planı

Tasarım: `docs/design.md`. Sıra, her adımın çıktısı ve bitti sayılma ölçütü.

## 1. İskelet ve bağımlılıklar

Vite + React 19 + TypeScript + Vitest; fontlar `@fontsource/*` ile pakete gömülü (CDN yok).
**Bitti:** `package.json`, `tsconfig.json`, `vite.config.ts` (`base: './'`), `index.html`, `netlify.toml`, GitHub Pages Actions dosyası hazır; `npm install` temiz.

## 2. Çekirdek kütüphaneler (saf, test edilebilir)

- `src/settings/defaults.ts` — tipler, kağıt/mürekkep/font/süs/ses tanımları, varsayılanlar, `sanitizeSettings`.
- `src/lib/wordcount.ts` — kelime sayımı.
- `src/lib/fileFormat.ts` — `#!daktilo v1` kodla/çöz, başlık, dosya adı, düz metin ayrımı, bozuk dosya hataları.
- `src/lib/stats.ts` — toplam kelime, gün listesi, seri (güncel/en uzun), kelime kilometre taşları, yazma izleyicisi (akış, silmeden ilerleme, gece/erken, ilk gün).
- `src/lib/storage.ts` — `DraftStore` arayüzü + `LocalStore` (localStorage, bellek yedeği, kota/engel tespiti).
- `src/lib/colors.ts`, `src/lib/download.ts`, `src/lib/files.ts` (okuma).
**Bitti:** her modül için vitest dosyası yeşil; `tsc --noEmit` temiz.

## 3. Ses motoru ve dil

- `src/audio/engine.ts` — Web Audio: tuş, boşluk, silme, engellendi, zil, satırbaşı; ortamlar (sessizlik, şömine, doğa, yağmur); ses seviyesi/susturma; ilk kullanıcı hareketinde uyanma.
- `src/i18n/` — `tr.ts`, `en.ts`, `index.ts` (`t`, `detectLang`, parametre değişimi).
**Bitti:** motor tarayıcıda hatasız; tüm arayüz metinleri iki dilde.

## 4. Editör

- `src/editor/Editor.tsx` + `useTypewriter.ts` + `useCaret.ts` — oda, yaprak (düz/kıvrık), kağıt dokuları, süsler (SVG), lamba, textarea + ayna ölçümü, otomatik kaydırma, girdi kuralları (forward only, zil, ses tetikleri, yapıştırma), imleç konumu.
- `src/components/Ornament.tsx` — 5 özgün SVG süs + veri URI'si.
- `src/components/BurnOverlay.tsx` — yak düğmesi, onay, canvas alev + maske animasyonu.
**Bitti:** yazma, silme, ilerleme, zil, lamba takibi, kıvrık yaprak, süsler, yakma çalışıyor.

## 5. Kabuk

- `src/components/Toolbar.tsx` — logo, ayarlar, ses, tam ekran, Forward only, kayıt durumu, içe aktar, dışa aktar menüsü, çıkış.
- `src/components/SettingsSheet.tsx` — 4 sekme + dil.
- `src/components/ExitModal.tsx`, `Toasts.tsx`, `ImportDrop.tsx`, `icons.tsx`.
- `src/App.tsx` — durum, otomatik kaydetme, dışa/içe aktarma, çıkış akışı, `beforeunload`, kilometre taşları.
**Bitti:** tüm akışlar bağlı; klavye ile gezilebilir; `aria` etiketleri yerinde.

## 6. Stiller

`src/styles/global.css`, `papers.css`, `editor.css`, `chrome.css` — tasarım token'ları, kağıt dokuları, lamba, panel, modal, mobil uyum (360px+), `prefers-reduced-motion`.
**Bitti:** dört kağıt ve gece modu niyetli görünüyor; taşma yok.

## 7. Doğrulama

`npm test`, `npm run typecheck`, `npm run build`; gerçek Chrome'da uçtan uca senaryolar (yazma, yenileme, ayarlar, forward only, ses, export → import gidiş-dönüşü, düz metin, çıkış modalı + beforeunload, yakma, mobil). Konsolda hata yok.

## 8. Teslim

`README.md` (çalıştırma, Netlify sürükle-bırak, GitHub Pages, dosya formatı), `dist/` üretimi.
