# Kare — Takvim, Notlar ve Uzun Vadeli Görevler

Tamamen tarayıcıda çalışan (sunucu/backend gerektirmeyen), **Angular 22 + Standalone + Signals + Tailwind CSS + GSAP + LZ-String** mimarisiyle hazırlanmış kişisel planlama ve not uygulaması.

## Özellikler
- **Takvim (`Ay | Hafta | Gün`)**:
  - **Ay & Hafta**: Tam aylık ferah ızgara, okunaklı haftalık ajanda kartları, saatli görevler + manuel sıralanabilir saatsiz görevler.
  - **Gün**: **Open-Meteo API** üzerinden canlı hava durumu (sıcaklık, yağış `%`, nem `%`, rüzgar `km/s`) ve havaya uygun 36 fotoğraflı doğa manzara kartı (kaydırdıkça yumuşakça daralır).
  - **Aşamalı Ara Hatırlatmalar**: Uzun vadeli hedefler için seçilen ara günlerde (`1 ay`, `2 hafta`, `1 hafta`, `3 gün`, `1 gün kala`) takvim listesinde otomatik hatırlatma kartı çıkar; `"Gördüm"` dendiğinde asıl hedef silinmeden sadece o ara uyarı kapanır.
- **Notlar (Birleşik Merkez)**:
  - Üstte **Sabitlenenler**, özelleştirilebilir yatay **Klasörler** (`Genel`, `Kişisel` + özel klasör ekleme/silme), **Arşiv** filtresi ve **"Kaydet" butonu olmadan anında otomatik kayıt**.
  - `<canvas>` ile sıkıştırılan ders tahtası fotoğrafları + tam ekran Lightbox + kontrol listeleri + takvime sınav/teslim tarihi bağlama.
- **Görevler & Geri Sayım (Sağ Sekme)**:
  - İleri tarihli sınav, randevu ve ödevler için canlı gün geri sayımı (`40 gün`, `60 gün`...).
  - Tarihsiz ("bir ara yapılacak") görev listesi ve tek tıkla **"Tarih Ver"**.
  - Açılır-kapanır **Tamamlananlar** arşivi.
- **5 MB `localStorage` Sıkıştırma Mimarisi**:
  - `StorageService`: Tüm JSON verilerini `LZString.compressToUTF16()` ile sıkıştırır.
  - `ImageCompressionService`: Fotoğrafları tarayıcı içinde `max 1280px` ve `WebP` (`0.72` kalite) olarak sıkıştırır.
- **Global Arama (`Ctrl+K`)**, **Çöp Kutusu (Geri Yükleme / Kalıcı Silme)** ve **Açık/Koyu Tema**.

## Kurulum ve Komutlar
```bash
npm install
npm start       # http://localhost:4200
npm test        # Vitest birim testleri
npm run build   # Üretim derlemesi
```

## Klasör Yapısı
- `src/app/core/` — Veri modelleri (`models/`), marka ayarı (`config/brand.config.ts`) ve Signals tabanlı servisler (`services/`).
- `src/app/features/` — `calendar/`, `notes/`, `tasks/` sayfa bileşenleri.
- `src/app/shared/` — Ortak SVG ikon bileşeni (`icon/`), yerel tarih yardımcıları (`date.utils.ts`) ve native `<dialog>` pencereleri (`event-modal/`, `search-dialog/`, `trash-dialog/`).
