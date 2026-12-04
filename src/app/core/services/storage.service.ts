import { Injectable } from '@angular/core';
import LZString from 'lz-string';

const LZ_PREFIX = 'lz1:';

export interface StorageCompressionStats {
  totalRawChars: number;
  totalCompressedChars: number;
  savedPercent: number;
}

@Injectable({ providedIn: 'root' })
export class StorageService {
  /** Anahtar localStorage'da varsa veriyi açıp döner; yoksa fallback döner. */
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;

      const json = raw.startsWith(LZ_PREFIX)
        ? LZString.decompressFromUTF16(raw.slice(LZ_PREFIX.length))
        : raw;

      if (!json) return fallback;
      return JSON.parse(json) as T;
    } catch {
      return fallback;
    }
  }

  /** Veriyi LZ-String UTF-16 ile sıkıştırıp localStorage'a yazar. */
  set<T>(key: string, value: T): boolean {
    try {
      const json = JSON.stringify(value);
      const compressed = LZ_PREFIX + LZString.compressToUTF16(json);
      // Eğer çok küçük bir değer sıkıştırılınca uzarsa yine tutarlı biçimde saklar
      localStorage.setItem(key, compressed);
      return true;
    } catch {
      return false;
    }
  }

  hasKey(key: string): boolean {
    try {
      return localStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  }

  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Depolama erişimi kısıtlıysa sessizce yoksay
    }
  }

  /** Tüm uygulama anahtarlarındaki sıkıştırma verimliliğini hesaplar. */
  getCompressionStats(keys: string[]): StorageCompressionStats {
    let totalRawChars = 0;
    let totalCompressedChars = 0;

    for (const key of keys) {
      try {
        const stored = localStorage.getItem(key);
        if (!stored) continue;
        totalCompressedChars += stored.length;
        if (stored.startsWith(LZ_PREFIX)) {
          const decompressed = LZString.decompressFromUTF16(stored.slice(LZ_PREFIX.length));
          totalRawChars += decompressed ? decompressed.length : stored.length;
        } else {
          totalRawChars += stored.length;
        }
      } catch {
        // yoksay
      }
    }

    const savedPercent =
      totalRawChars > 0
        ? Math.max(0, Math.round(((totalRawChars - totalCompressedChars) / totalRawChars) * 100))
        : 0;

    return { totalRawChars, totalCompressedChars, savedPercent };
  }
}
