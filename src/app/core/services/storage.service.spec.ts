import { TestBed } from '@angular/core/testing';
import { StorageService } from './storage.service';

describe('StorageService (LZ-String UTF-16 Sıkıştırma)', () => {
  let service: StorageService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(StorageService);
  });

  it('Türkçe karakterli büyük veriyi sıkıştırıp kayıpsız geri açar', () => {
    const sample = Array.from({ length: 25 }, (_, i) => ({
      id: `not-${i}`,
      title: `Analiz 3 Hafta ${i + 1} — Çok Katlı İntegraller ve Şeker Yönetimi`,
      content: 'Öğrenci çalışma planı: ğüşiöçİĞÜŞÖÇ tekrar eden cümleler '.repeat(6),
    }));

    const ok = service.set('test_notes', sample);
    expect(ok).toBe(true);

    const rawStored = localStorage.getItem('test_notes')!;
    expect(rawStored.startsWith('lz1:')).toBe(true);

    const stats = service.getCompressionStats(['test_notes']);
    expect(stats.totalCompressedChars).toBeLessThan(stats.totalRawChars);
    expect(stats.savedPercent).toBeGreaterThan(30);

    const restored = service.get<typeof sample>('test_notes', []);
    expect(restored).toEqual(sample);
  });

  it('sıkıştırılmamış eski düz JSON verisini sorunsuz okur (migration)', () => {
    const legacy = [{ id: '1', title: 'Eski kayıt' }];
    localStorage.setItem('legacy_key', JSON.stringify(legacy));

    const result = service.get<typeof legacy>('legacy_key', []);
    expect(result).toEqual(legacy);
  });

  it('anahtar yoksa fallback döner', () => {
    expect(service.get('olmayan_anahtar', ['varsayılan'])).toEqual(['varsayılan']);
  });
});
