import {
  addDaysToKey,
  buildMonthGrid,
  buildWeekDates,
  getRelativeDayLabel,
  toLocalDateKey,
  turkishNormalize,
} from './date.utils';

describe('date.utils', () => {
  it('yerel tarih anahtarını UTC kayması olmadan üretir', () => {
    // Yerel saatle 00:15 (UTC'de bir önceki güne düşebilir)
    const d = new Date(2026, 11, 4, 0, 15, 0);
    expect(toLocalDateKey(d)).toBe('2026-12-04');
  });

  it('Aralık 2026 için Pazartesi başlangıçlı tam aylık ızgara oluşturur', () => {
    const grid = buildMonthGrid(2026, 11, '2026-12-03');
    expect(grid.length).toBe(35);
    expect(grid[0].dateKey).toBe('2026-11-30');
    expect(grid[0].inCurrentMonth).toBe(false);
    expect(grid[1].dateKey).toBe('2026-12-01');
    expect(grid[1].inCurrentMonth).toBe(true);
    const todayCell = grid.find((c) => c.dateKey === '2026-12-03');
    expect(todayCell?.isToday).toBe(true);
  });

  it('seçili tarihin Pazartesi–Pazar haftasını döner', () => {
    const week = buildWeekDates('2026-12-03'); // Perşembe
    expect(week).toHaveLength(7);
    expect(week[0]).toBe('2026-11-30'); // Pazartesi
    expect(week[6]).toBe('2026-12-06'); // Pazar
  });

  it('göreceli gün etiketlerini doğru üretir', () => {
    expect(getRelativeDayLabel('2026-12-03', '2026-12-03')).toBe('Bugün');
    expect(getRelativeDayLabel('2026-12-04', '2026-12-03')).toBe('Yarın');
    expect(getRelativeDayLabel(addDaysToKey('2026-12-03', 5), '2026-12-03')).toBe('5 gün içinde');
  });

  it('Türkçe karakterlerde büyük/küçük harf duyarsız arama normalizasyonu yapar', () => {
    expect(turkishNormalize('İSTANBUL')).toBe('istanbul');
    expect(turkishNormalize('IĞDIR')).toBe('ığdır');
  });
});
