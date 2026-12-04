import { Injectable, signal } from '@angular/core';
import { CalendarItem, CalendarItemType } from '../models/calendar-item.model';

export interface EventModalRequest {
  date?: string;
  editItem?: CalendarItem;
  defaultType?: CalendarItemType;
  allowUnscheduled?: boolean;
  startUnscheduled?: boolean;
}

@Injectable({ providedIn: 'root' })
export class UiDialogService {
  readonly eventModalState = signal<EventModalRequest | null>(null);
  readonly searchOpen = signal<boolean>(false);
  readonly trashOpen = signal<boolean>(false);

  /** Belirli bir not ID'sini dışarıdan (ör. Global Arama veya Takvim'den) doğrudan açmak için */
  readonly pendingOpenNoteId = signal<string | null>(null);

  /** Kısa alt bildirim mesajı (ör. "Plan kaydedildi") */
  readonly toastMessage = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  openNewEvent(options: string | EventModalRequest = {}): void {
    if (typeof options === 'string') {
      this.eventModalState.set({ date: options });
      return;
    }
    this.eventModalState.set(options);
  }

  openEditEvent(editItem: CalendarItem, allowUnscheduled = true): void {
    this.eventModalState.set({
      editItem,
      date: editItem.date,
      allowUnscheduled,
      startUnscheduled: !editItem.date,
    });
  }

  closeEventModal(): void {
    this.eventModalState.set(null);
  }

  openSearch(): void {
    this.searchOpen.set(true);
  }

  closeSearch(): void {
    this.searchOpen.set(false);
  }

  openTrash(): void {
    this.trashOpen.set(true);
  }

  closeTrash(): void {
    this.trashOpen.set(false);
  }

  showToast(message: string, durationMs = 2400): void {
    this.toastMessage.set(message);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastMessage.set(null);
    }, durationMs);
  }
}
