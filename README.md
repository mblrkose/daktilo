# Daktilo

Sessiz saatler için bir yazı makinesi. Tam ekran kâğıt, daktilo sesleri, imleci izleyen lamba; her şey tarayıcıda çalışır, hiçbir sunucuya bir şey göndermez.

## Çalıştırma

Gereken: Node 20+ (Node 22 önerilir).

```bash
npm install
npm run dev        # http://localhost:5173 — geliştirme
npm test           # birim testleri
npm run build      # tip kontrolü + üretim derlemesi → dist/
npm run preview    # dist/ klasörünü yerelde sunar
```

## Yayınlama (sunucu gerekmez)

**Netlify**

- Sürükle-bırak: [app.netlify.com/drop](https://app.netlify.com/drop) sayfasında `dist/` klasörünü bırak.
- Ya da repoyu Netlify'a bağla: `netlify.toml` hazır (`npm run build`, yayın klasörü `dist`), güvenlik başlıkları da tanımlı.

**GitHub Pages**

1. Repoyu GitHub'a it (`main` dalı).
2. Settings → Pages → Source: **GitHub Actions**.
3. `.github/workflows/deploy.yml` her push'ta test + derleme yapar ve `dist/` klasörünü yayınlar (`https://kullanici.github.io/repo/`).

Derleme `base: './'` ile göreli yollar kullanır; aynı çıktı kökte (Netlify) ve alt dizinde (GitHub Pages) çalışır. Yönlendirici yoktur, tek sayfalık statik bir uygulamadır.

## Ne var

- **Yazma odası:** tam ekran kâğıt, daktilo tuş sesleri (Web Audio ile sentez, ses dosyası yok), imlecin satırına oturan lamba (sıcaklık, parlaklık, hale), kelime sayacı.
- **Ayarlar:** 4 kâğıt (Bond, Vélin, Vintage, Nuit), 3 mürekkep (Siyah, İris, Gül), 3 yazı tipi (Courier Prime, Special Elite, Cutive Mono), 7 punto, 6 kenar süsü, düz/kıvrık yaprak, 4 ortam sesi (sessizlik, şömine, doğa, yağmur), ses seviyesi, zil, satırbaşı, imla denetimi, arayüz dili (TR/EN).
- **Sadece ileri:** ilk ziyarette açık gelir; silme, geri alma, ok tuşları ve seçim engellenir.
- **Kilometre taşları:** 100 · 272 · 1.000 · 5.000 · 10.000 · 25.000 · 50.000 kelime; 300 kelime hiç silmeden; 20 dakika akış; gece yarısı; sabah erken; 2/7/30 gün seri.
- **Yak:** onaydan sonra alev animasyonu sayfayı siler. Geri alınamaz.
- **Yerel depolama:** her değişiklik `localStorage`'a yazılır (`daktilo:v1:draft`), sekme kapanırken de kaydedilir; yenileyince kaldığın yerden devam.
- **Çıkış:** araç çubuğundaki çıkış "Kaydetmek ister misin?" penceresini açar (dosyayı indir ve çık / kaydetmeden çık / vazgeç). Yazı son export/import'tan beri değiştiyse tarayıcının kendi "Sayfadan ayrılmak istiyor musun?" uyarısı da çıkar.
- **İçe aktarma:** dosyayı pencerenin herhangi bir yerine sürükle ya da araç çubuğundan seç. Düz metin dosyaları yazı olarak alınır.

## Tek dosyalık `daktilo` formatı

Dışa aktarılan dosya `.txt` uzantılı düz metindir; ilk satırı dosyanın ne olduğunu söyler:

```
#!daktilo v1
#meta {"title":"İlk satır…","savedAt":"2026-12-24T14:00:00.000Z","lang":"tr","settings":{…},"stats":{"totalWords":1234,"days":["2026-12-23","2026-12-24"]}}
#yazı
Yazının kendisi buradan başlar; satır sonları ve boş satırlar birebir korunur.
```

- İlk satır `#!daktilo v1` ise site dosyayı kendi formatı olarak tanır: ayarlar, yazı, dil ve istatistikler aynen geri gelir.
- `#meta` satırı JSON'dur; eksik ya da bozuk alanlar varsayılana düşer. Biçim bozuksa dosya reddedilir, mevcut sayfaya dokunulmaz.
- `#yazı` satırından sonrası hiç değiştirilmeden yazıya yüklenir (dosya sonundaki satır sonu dahil).
- Sihirli satır yoksa dosya düz metin sayılır.

## Kaynak düzeni

```
src/
  main.tsx, App.tsx        uygulama durumu, kaydetme, dışa/içe aktarma, çıkış akışı
  editor/Editor.tsx        yazma yüzeyi: imleç ölçümü, sayfa kaydırma, lamba, girdi kuralları
  editor/BurnOverlay.tsx   yak düğmesi, onay, alev animasyonu
  audio/engine.ts          Web Audio daktilo ve ortam sesleri
  components/              araç çubuğu, ayar paneli, çıkış penceresi, bildirimler, ikonlar, süsler
  lib/                     dosya formatı, kelime sayımı, istatistik, kilometre taşları, depolama
  settings/                kâğıt/mürekkep/font tanımları ve varsayılanlar
  i18n/                    TR/EN sözlükler
  styles/                  global, editör ve arayüz stilleri
```

Depolama `lib/storage.ts` içindeki `Store` arayüzünün arkasındadır; ileride çevrimiçi bir depo aynı arayüzü uygulayarak eklenebilir.

## Kapsam dışı (şimdilik)

Hesap, bulut senkronu, ödeme, PDF/Word dışa aktarma.
