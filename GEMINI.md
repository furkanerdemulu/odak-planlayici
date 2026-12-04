# Proje Anayasası — Kare (Takvim, Notlar & Görevler)

Bu proje, tamamen tarayıcıda çalışan (backend'siz), Angular 22 standalone + Signals + Tailwind CSS + GSAP + LZ-String sıkıştırma mimarisiyle hazırlanmış kişisel takvim, not ve uzun vadeli görev uygulamasıdır.

## 1. Klasör Yapısı
- `src/app/core/config/brand.config.ts`: Uygulama adı ve özel geometrik SVG logo tanımı (tek yerden güncellenir).
- `src/app/core/models/`: TypeScript veri modelleri (`calendar-item.model.ts`, `note.model.ts`, `weather.model.ts`).
- `src/app/core/services/`: Signals tabanlı tüm iş mantığı ve kalıcı depolama (`storage.service.ts`, `image-compression.service.ts`, `notes.service.ts`, `calendar.service.ts`, `weather.service.ts`, `theme.service.ts`, `ui-dialog.service.ts`).
- `src/app/shared/`: Ortak SVG ikon bileşeni (`app-icon`), yerel tarih yardımcıları (`date.utils.ts`) ve native `<dialog>` pencereleri (`event-modal`, `search-dialog`, `trash-dialog`).
- `src/app/features/`: Üç ana sekme (`calendar/`, `notes/`, `tasks/`).

## 2. Görsel Tasarım ve Animasyon Kuralları
- **Renk Sistemi (Açık & Koyu Mod):**
  - Açık mod: `--bg-app: #F6F7F9`, `--bg-surface: #FFFFFF`, `--bg-subtle: #EEF1F5`, `--border-subtle: #E5E7EB`, `--text-main: #111827`, `--text-muted: #6B7280`, `--accent: #2563EB`.
  - Koyu mod: `--bg-app: #0E1116`, `--bg-surface: #171B22`, `--bg-subtle: #1F2530`, `--border-subtle: #262C36`, `--text-main: #F3F4F6`, `--text-muted: #9CA3AF`, `--accent: #3B82F6`.
  - Hazır LLM klişeleri ve **tüm emojiler kesinlikle yasaktır**. Tüm ikonlar `<app-icon>` SVG bileşeninden gelir.
- **Animasyonlar & Dialoglar:** Geçişlerde `cubic-bezier(0.22, 1, 0.36, 1)` ve `gsap` kullanılır; `prefers-reduced-motion: reduce` saygı görür. Tüm açılır pencereler native `<dialog closedby="any">` ve `showModal()` ile açılır.

## 3. Kullanıcı Deneyimi (UX) ve Veri Sıkıştırma
- **Otomatik Kayıt:** Birleşik `Notlar` ekranında "Kaydet" butonu bulunmaz. Her değişiklik anında `NotesService` ile `localStorage`'a yazılır; notlar sabitlenebilir (`pinned`), arşivlenebilir (`archived`), klasörlenebilir ve takvim tarihine bağlanabilir.
- **Aşamalı Hatırlatmalar:** Uzun vadeli sınav/randevularda (`1 ay`, `2 hafta`, `1 hafta`, `3 gün`, `1 gün kala`) seçilen durak günlerinde takvimde otomatik ara hatırlatma kartı çıkar.
- **5 MB Sınırına Karşı Çift Katmanlı Sıkıştırma:** `StorageService` (`LZString.compressToUTF16`) + `ImageCompressionService` (`<canvas>` WebP/JPEG sıkıştırma).
