import { Injectable, computed, inject, signal } from '@angular/core';
import { CalendarItem, RepeatRule } from '../models/calendar-item.model';
import { StorageService } from './storage.service';
import { NotesService } from './notes.service';
import {
  diffDays,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../shared/utils/date.utils';

export type CalendarViewMode = 'month' | 'week' | 'day';

const CALENDAR_ITEMS_KEY = 'kare_calendar_items';

export function formatMilestoneOffsetLabel(days: number): string {
  if (days === 30) return '1 ay kaldı';
  if (days === 14) return '2 hafta kaldı';
  if (days === 7) return '1 hafta kaldı';
  if (days === 1) return 'Yarın (1 gün kaldı)';
  return `${days} gün kaldı`;
}

@Injectable({ providedIn: 'root' })
export class CalendarService {
  private readonly storage = inject(StorageService);
  private readonly notesService = inject(NotesService);

  private readonly _items = signal<CalendarItem[]>([]);

  /** Seçili tarih (YYYY-MM-DD) */
  readonly selectedDate = signal<string>(toLocalDateKey());

  /** Takvim görünümü: İlk açılışta 'month' (Ay) */
  readonly viewMode = signal<CalendarViewMode>('month');

  /** Notlarda linkedDate ayarlanmış aktif notları otomatik takvim öğesine dönüştürür */
  readonly linkedNoteItems = computed<CalendarItem[]>(() =>
    this.notesService
      .activeNotes()
      .filter((n) => !!n.linkedDate)
      .map((n, index) => ({
        id: `note-link:${n.id}`,
        title: n.title.trim() || 'İsimsiz Not',
        description: n.folder,
        date: n.linkedDate!,
        allDay: true,
        orderIndex: 900 + index,
        completed: false,
        type: 'countdown' as const,
        repeat: 'none' as const,
        colorTag: 'amber' as const,
        sourceNoteId: n.id,
        sourceNoteLabel: n.linkedLabel || 'Not Tarihi',
      })),
  );

  readonly activeItems = computed(() =>
    this._items().filter((item) => !item.isTrashed),
  );

  readonly trashedItems = computed(() =>
    this._items().filter((item) => item.isTrashed),
  );

  /** Tarihsiz ("bir ara yapılacak") aktif görevler */
  readonly unscheduledTasks = computed(() =>
    this.activeItems()
      .filter((item) => !item.date && !item.completed)
      .sort((a, b) => a.orderIndex - b.orderIndex),
  );

  /** Uzun vadeli geri sayımlar ve ileri tarihli yaklaşan planlar (Görevler sekmesi için) */
  readonly upcomingHorizonItems = computed(() => {
    const todayKey = toLocalDateKey();
    const regular = this.activeItems().filter(
      (item) =>
        !!item.date &&
        !item.completed &&
        item.date >= todayKey &&
        (item.type === 'countdown' ||
          (item.milestoneDays?.length ?? 0) > 0 ||
          diffDays(item.date, todayKey) > 1),
    );
    const linked = this.linkedNoteItems().filter((item) => item.date >= todayKey);
    return [...regular, ...linked].sort((a, b) => a.date.localeCompare(b.date));
  });

  /** Tamamlanan planlar & görevler */
  readonly completedItems = computed(() =>
    this.activeItems()
      .filter((item) => item.completed)
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')),
  );

  constructor() {
    this.loadFromStorage();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === CALENDAR_ITEMS_KEY) {
          this.loadFromStorage();
        }
      });
    }
  }

  private loadFromStorage(): void {
    if (!this.storage.hasKey(CALENDAR_ITEMS_KEY)) {
      const seeds = this.createInitialSeeds();
      this._items.set(seeds);
      this.storage.set(CALENDAR_ITEMS_KEY, seeds);
    } else {
      const stored = this.storage.get<CalendarItem[]>(CALENDAR_ITEMS_KEY, []);
      const cleaned = stored.filter((item) => !item.id.startsWith('seed-cal-'));
      if (cleaned.length !== stored.length) {
        this.storage.set(CALENDAR_ITEMS_KEY, cleaned);
      }
      this._items.set(cleaned);
    }
  }

  /** Belirli bir tarih (YYYY-MM-DD) için görevleri, tekrarlayanları, bağlı notları ve ara hatırlatmaları döner. */
  getItemsForDate(dateKey: string): CalendarItem[] {
    const directAndRecurring = this.activeItems()
      .filter((item) => this.matchesDate(item, dateKey))
      .map((item) => ({ ...item, occurrenceDate: dateKey }));

    const fromNotes = this.linkedNoteItems().filter((item) => item.date === dateKey);
    const milestones = this.getMilestonesForDate(dateKey);

    return [...milestones, ...directAndRecurring, ...fromNotes].sort((a, b) => {
      if (Boolean(a.isMilestoneReminder) !== Boolean(b.isMilestoneReminder)) {
        return a.isMilestoneReminder ? -1 : 1;
      }
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (!a.allDay && !b.allDay) {
        const cmp = (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99');
        if (cmp !== 0) return cmp;
      }
      if (a.allDay !== b.allDay) return a.allDay ? 1 : -1;
      return a.orderIndex - b.orderIndex;
    });
  }

  /** Verilen ay/gün hücrelerinde nokta göstermek için o tarihte öğe veya ara hatırlatma olup olmadığını döner. */
  hasItemsOnDate(dateKey: string): boolean {
    return (
      this.activeItems().some((item) => this.matchesDate(item, dateKey)) ||
      this.linkedNoteItems().some((item) => item.date === dateKey) ||
      this.getMilestonesForDate(dateKey).length > 0
    );
  }

  getCountdownCountOnDate(dateKey: string): number {
    const itemsCount = this.activeItems().filter(
      (item) => item.type === 'countdown' && this.matchesDate(item, dateKey),
    ).length;
    const notesCount = this.linkedNoteItems().filter((item) => item.date === dateKey).length;
    const milestoneCount = this.getMilestonesForDate(dateKey).length;
    return itemsCount + notesCount + milestoneCount;
  }

  getItemById(id: string): CalendarItem | undefined {
    return this._items().find((item) => item.id === id && !item.isTrashed);
  }

  addItem(
    input: Omit<CalendarItem, 'id' | 'orderIndex' | 'completed' | 'isTrashed'>,
  ): CalendarItem {
    const sameBucketCount = this.activeItems().filter((i) => i.date === input.date).length;
    const item: CalendarItem = {
      ...input,
      id: crypto.randomUUID(),
      orderIndex: sameBucketCount,
      completed: false,
      isTrashed: false,
    };
    const next = [...this._items(), item];
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
    return item;
  }

  updateItem(id: string, patch: Partial<CalendarItem>): void {
    const next = this._items().map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    );
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  toggleComplete(id: string): void {
    const next = this._items().map((item) => {
      if (item.id !== id) return item;
      const completed = !item.completed;
      return {
        ...item,
        completed,
        completedAt: completed ? new Date().toISOString() : undefined,
      };
    });
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  /** Sadece ilgili günün ara hatırlatmasını "görüldü" yapar; asıl ileri tarihli hedefe dokunmaz. */
  dismissMilestone(parentItemId: string, offsetDays: number): void {
    const next = this._items().map((item) => {
      if (item.id !== parentItemId) return item;
      const existing = item.dismissedMilestones ?? [];
      if (existing.includes(offsetDays)) return item;
      return {
        ...item,
        dismissedMilestones: [...existing, offsetDays],
      };
    });
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  /** Aynı gündeki (veya tarihsiz listedeki) görevlerin manuel sırasını yukarı/aşağı kaydırır. */
  moveOrder(dateKey: string, id: string, direction: 'up' | 'down'): void {
    const dayItems = this.activeItems()
      .filter((item) => item.date === dateKey && !item.completed)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    const idx = dayItems.findIndex((item) => item.id === id);
    if (idx === -1) return;

    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= dayItems.length) return;

    const reordered = [...dayItems];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const newOrderMap = new Map<string, number>();
    reordered.forEach((item, index) => newOrderMap.set(item.id, index));

    const next = this._items().map((item) =>
      newOrderMap.has(item.id) ? { ...item, orderIndex: newOrderMap.get(item.id)! } : item,
    );
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  moveToTrash(id: string): void {
    const now = new Date().toISOString();
    const next = this._items().map((item) =>
      item.id === id ? { ...item, isTrashed: true, trashedAt: now } : item,
    );
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  restore(id: string): void {
    const next = this._items().map((item) =>
      item.id === id ? { ...item, isTrashed: false, trashedAt: undefined } : item,
    );
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  hardDelete(id: string): void {
    const next = this._items().filter((item) => item.id !== id);
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  emptyCalendarTrash(): void {
    const next = this._items().filter((item) => !item.isTrashed);
    this._items.set(next);
    this.storage.set(CALENDAR_ITEMS_KEY, next);
  }

  private getMilestonesForDate(dateKey: string): CalendarItem[] {
    const reminders: CalendarItem[] = [];

    for (const item of this.activeItems()) {
      if (!item.date || item.completed || !item.milestoneDays?.length) continue;
      if (item.date <= dateKey) continue;

      const daysLeft = diffDays(item.date, dateKey);
      if (
        item.milestoneDays.includes(daysLeft) &&
        !(item.dismissedMilestones ?? []).includes(daysLeft)
      ) {
        reminders.push({
          id: `milestone:${item.id}:${daysLeft}`,
          title: item.title,
          description: item.description,
          date: dateKey,
          allDay: true,
          orderIndex: -10,
          completed: false,
          type: 'countdown',
          repeat: 'none',
          colorTag: 'violet',
          isMilestoneReminder: true,
          milestoneOffset: daysLeft,
          milestoneLabel: formatMilestoneOffsetLabel(daysLeft),
          parentItemId: item.id,
          targetDate: item.date,
        });
      }
    }

    return reminders;
  }

  private matchesDate(item: CalendarItem, targetKey: string): boolean {
    if (!item.date) return false;
    if (item.date === targetKey) return true;
    if (item.repeat === 'none' || targetKey < item.date) return false;

    const start = parseLocalDateKey(item.date);
    const target = parseLocalDateKey(targetKey);
    const rule: RepeatRule = item.repeat;

    if (rule === 'daily') return true;
    if (rule === 'weekdays') {
      const day = target.getDay();
      return day >= 1 && day <= 5;
    }
    if (rule === 'weekly') {
      return start.getDay() === target.getDay();
    }
    if (rule === 'monthly') {
      return start.getDate() === target.getDate();
    }
    return false;
  }

  private createInitialSeeds(): CalendarItem[] {
    return [];
  }
}
