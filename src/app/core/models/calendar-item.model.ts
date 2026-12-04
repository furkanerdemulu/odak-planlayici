export type CalendarItemType = 'event' | 'countdown';
export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type ColorTag = 'blue' | 'amber' | 'emerald' | 'rose' | 'violet';

export interface CalendarItem {
  id: string;
  title: string;
  description: string;
  /** Yerel takvim tarihi: YYYY-MM-DD veya tarihsiz görevler için boş metin '' */
  date: string;
  /** true = saatsiz genel sıralı görev / tüm gün */
  allDay: boolean;
  /** HH:mm biçiminde başlangıç saati */
  startTime?: string;
  /** HH:mm biçiminde bitiş saati */
  endTime?: string;
  /** Gün içi (veya tarihsiz liste içi) manuel sıralama indeksi */
  orderIndex: number;
  completed: boolean;
  /** ISO 8601 UTC tamamlanma zamanı */
  completedAt?: string;
  type: CalendarItemType;
  repeat: RepeatRule;
  /** Dakika cinsinden saatlik hatırlatıcı: null = kapalı, 0, 10, 60, 1440 */
  reminderMinutes?: number | null;
  /** Hedef tarihten kaç gün önce takvimde ara hatırlatma kartı çıkacağı (ör. [30, 14, 7, 3, 1]) */
  milestoneDays?: number[];
  /** Kullanıcının "Gördüm" diyerek kapattığı ara hatırlatma günleri */
  dismissedMilestones?: number[];
  colorTag?: ColorTag;
  isTrashed?: boolean;
  trashedAt?: string;
  /** Güncel bir notun linkedDate alanından dinamik yansıtıldıysa kaynak not ID'si */
  sourceNoteId?: string;
  /** Dinamik not rozeti etiketi (ör. 'Sınav', 'Ödev') */
  sourceNoteLabel?: string;
  /** Tekrar eden etkinliklerin takvim görünümündeki sanal tarih örneği */
  occurrenceDate?: string;
  /** Aşamalı ara hatırlatma kartı için sanal alanlar */
  isMilestoneReminder?: boolean;
  milestoneOffset?: number;
  milestoneLabel?: string;
  parentItemId?: string;
  targetDate?: string;
}
