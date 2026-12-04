import { Injectable } from '@angular/core';
import { NoteImage } from '../models/note.model';

@Injectable({ providedIn: 'root' })
export class ImageCompressionService {
  /**
   * Seçilen ders tahtası / galeri fotoğrafını tarayıcı içinde `<canvas>` ile yeniden
   * boyutlandırıp WebP (desteklenmezse JPEG) biçimine sıkıştırır.
   * Örn. 4–5 MB bir telefon fotoğrafını ~50–90 KB boyutuna indirir.
   */
  async compressImageFile(
    file: File,
    maxDimension = 1280,
    quality = 0.72,
  ): Promise<NoteImage> {
    const img = await this.loadImageFromFile(file);
    const { width, height } = this.fitDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDimension);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Görsel sıkıştırma bağlamı başlatılamadı.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    const base64Part = dataUrl.split(',')[1] ?? '';
    const sizeBytes = Math.round((base64Part.length * 3) / 4);

    return {
      id: crypto.randomUUID(),
      dataUrl,
      width,
      height,
      sizeBytes,
      createdAt: new Date().toISOString(),
    };
  }

  private fitDimensions(srcW: number, srcH: number, maxDim: number): { width: number; height: number } {
    if (!srcW || !srcH) return { width: maxDim, height: maxDim };
    if (srcW <= maxDim && srcH <= maxDim) {
      return { width: srcW, height: srcH };
    }
    const ratio = Math.min(maxDim / srcW, maxDim / srcH);
    return {
      width: Math.max(1, Math.round(srcW * ratio)),
      height: Math.max(1, Math.round(srcH * ratio)),
    };
  }

  private loadImageFromFile(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Dosya okunamadı.'));
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Görsel çözümlenemedi.'));
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }
}
