# Daktilo — tasarım notları

## Amaç

Sessiz saatlerde, dikkati dağıtmayan bir yazı yüzeyi: karanlık bir oda, ortada
kağıt, üstünde bir ray ve ray üzerinde hareket eden bir şaryo. Şaryodan çıkan
küçük bir ışık huzmesi imleci izler; yazdıkça sayfa daktilodaki gibi yukarı
kayar, ışık satırın üzerinde kalır.

Kaynak fikir benzeri deneyimlerden esinlenir; marka, metinler ve görsel
varlıklar bize aittir.

## Kapsam

- Ücretsiz, sınırsız, tamamen tarayıcıda; sunucu gerekmez.
- Yazı ve ayarlar tarayıcının yerel deposunda tutulur.
- Çıkışta tarayıcının uyarısı ve kendi kaydetme modalımız.
- Tek `.txt` dosyası ile dışa/içe aktarma: üstte ayarlar, altta yazı.

## Yerleşim

- Oda (`room`) → yaprak (`sheet`) → vinyet, ışık huzmesi, kağıt dokusu,
  metin sahnesi (`stage`), kıvrık kenar bantları (`curl-stage`), gölge (`curl`).
- Ray, kılavuz ve şaryo odanın içinde, sahnenin üstünde konumlanır.
- Masaüstü araç çubuğu üstte; ayarlar sağdan açılan bir panel; yakma düğmesi
  sağ altta.

## Ölçü ve hareket

- On karakterlik bir ölçek (`gauge`) ile karakter genişliği bulunur; sütun
  genişliği en fazla 64 karakter, kenar boşluğu 48 px.
- Görünmez bir ayna (`mirror`) içindeki sıfır genişlikli işaretçi imlecin
  konumunu verir.
- Sayfanın dikey konumu ve şaryonun yatay konumu yay fiziğiyle (spring)
  hedefe yaklaşır; satır değişiminde dikey yay daha serttir.
- `prefers-reduced-motion` açıkken hareket anında oturur.
- Tekerlek veya dokunmatik kaydırma okuma modunu açar: ışık, şaryo ve ray
  kaybolur, metin serbestçe kayar; yazmaya başlayınca kapanır.

## Görsel varlıklar

Tüm dokular (kağıt grenliği, lekeler, mürekkep maskesi, ışık huzmesi) çalışma
anında canvas ile üretilir; indirilen görsel yoktur.

## Dosya biçimi

`#!daktilo v1` başlığı, `#meta` satırı (JSON) ve `#yazı` ayırıcısından sonra
düz metin. Düz metin dosyaları da içe aktarılabilir.
