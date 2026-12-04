export interface MonthGridCell {
  dateKey: string;
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_WEEKDAYS_LONG = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

const TURKISH_WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

/** Yerel saat dilimine göre YYYY-MM-DD anahtarı üretir (UTC kayması olmaz). */
export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD metnini yerel gece yarısı Date nesnesine çevirir. */
export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/** İki tarih anahtarı arasındaki tam gün farkını döner (target - base). */
export function diffDays(targetKey: string, baseKey: string): number {
  const t = parseLocalDateKey(targetKey).getTime();
  const b = parseLocalDateKey(baseKey).getTime();
  return Math.round((t - b) / 86_400_000);
}

/** Güne gün ekleyerek yeni YYYY-MM-DD anahtarı üretir. */
export function addDaysToKey(dateKey: string, days: number): string {
  const dt = parseLocalDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return toLocalDateKey(dt);
}

/** "Bugün", "Yarın", "3 gün içinde", "2 gün önce" biçiminde göreceli etiket üretir. */
export function getRelativeDayLabel(targetKey: string, todayKey: string = toLocalDateKey()): string {
  const delta = diffDays(targetKey, todayKey);
  if (delta === 0) return 'Bugün';
  if (delta === 1) return 'Yarın';
  if (delta === -1) return 'Dün';
  if (delta > 1) return `${delta} gün içinde`;
  return `${Math.abs(delta)} gün önce`;
}

/** Pazartesi başlangıçlı aylık takvim ızgarası (35 veya 42 hücre) oluşturur. */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  todayKey: string = toLocalDateKey(),
): MonthGridCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Pazartesi = 0 ... Pazar = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: MonthGridCell[] = [];
  const startDate = new Date(year, monthIndex, 1 - startOffset);

  for (let i = 0; i < totalCells; i++) {
    const cur = new Date(startDate);
    cur.setDate(startDate.getDate() + i);
    const key = toLocalDateKey(cur);
    cells.push({
      dateKey: key,
      day: cur.getDate(),
      inCurrentMonth: cur.getMonth() === monthIndex,
      isToday: key === todayKey,
    });
  }
  return cells;
}

/** Seçili günün içinde bulunduğu Pazartesi–Pazar haftasının 7 tarih anahtarını döner. */
export function buildWeekDates(selectedKey: string): string[] {
  const dt = parseLocalDateKey(selectedKey);
  const mondayOffset = (dt.getDay() + 6) % 7;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() - mondayOffset);

  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    result.push(toLocalDateKey(d));
  }
  return result;
}

export function getTurkishMonthName(monthIndex: number): string {
  return TURKISH_MONTHS[monthIndex] ?? '';
}

export function getTurkishWeekdayLong(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return TURKISH_WEEKDAYS_LONG[dt.getDay()] ?? '';
}

export function getTurkishWeekdayShort(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return TURKISH_WEEKDAYS_SHORT[dt.getDay()] ?? '';
}

export function formatTurkishDateLong(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return `${dt.getDate()} ${TURKISH_MONTHS[dt.getMonth()]} ${TURKISH_WEEKDAYS_LONG[dt.getDay()]}`;
}

export function formatShortDayMonth(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return `${dt.getDate()} ${TURKISH_MONTHS[dt.getMonth()].slice(0, 3)}`;
}

export function formatRelativeUpdatedAt(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const todayKey = toLocalDateKey();
  const targetKey = toLocalDateKey(date);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  if (targetKey === todayKey) return `Bugün ${hh}:${mm}`;
  if (diffDays(targetKey, todayKey) === -1) return `Dün ${hh}:${mm}`;
  return `${date.getDate()} ${TURKISH_MONTHS[date.getMonth()].slice(0, 3)} ${hh}:${mm}`;
}

/** Türkçe karakter duyarlı (İ/i, I/ı) küçük harf normalizasyonu. */
export function turkishNormalize(text: string): string {
  return (text || '').toLocaleLowerCase('tr').trim();
}
