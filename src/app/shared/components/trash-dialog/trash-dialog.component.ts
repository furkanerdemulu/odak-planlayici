import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import gsap from 'gsap';
import { CalendarItem } from '../../../core/models/calendar-item.model';
import { Note } from '../../../core/models/note.model';
import { CalendarService } from '../../../core/services/calendar.service';
import { NotesService } from '../../../core/services/notes.service';
import { UiDialogService } from '../../../core/services/ui-dialog.service';
import { formatRelativeUpdatedAt, formatShortDayMonth } from '../../utils/date.utils';
import { attachDialogLightDismissFallback } from '../../utils/dialog.utils';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-trash-dialog',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogEl
      [attr.closedby]="'any'"
      aria-labelledby="trash-dialog-title"
      (close)="onNativeClose()"
      class="m-auto w-[min(38rem,calc(100vw-1.5rem))] rounded-3xl overflow-visible"
    >
      <div
        #panelEl
        class="flex flex-col max-h-[min(86dvh,44rem)] rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-dock)] overflow-hidden"
      >
        <header
          class="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="w-9 h-9 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center shrink-0"
            >
              <app-icon name="trash-2" [size]="18" />
            </span>
            <div class="min-w-0">
              <h1
                id="trash-dialog-title"
                class="text-base font-semibold tracking-tight text-[var(--text-main)] truncate"
              >
                Çöp Kutusu
              </h1>
              <p class="text-xs text-[var(--text-muted)]">
                {{ totalTrashed() }} öğe
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            @if (totalTrashed() > 0) {
              @if (!confirmingEmpty()) {
                <button
                  type="button"
                  (click)="requestEmptyConfirm()"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)] hover:brightness-95 transition-all ease-hyper cursor-pointer"
                >
                  <app-icon name="trash-2" [size]="14" />
                  <span>Çöpü Boşalt</span>
                </button>
              } @else {
                <div class="flex items-center gap-1.5" role="group" aria-label="Çöp kutusunu boşaltmayı onayla">
                  <button
                    type="button"
                    (click)="confirmEmptyTrash()"
                    class="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--danger)] text-white hover:brightness-95 transition-all ease-hyper cursor-pointer"
                  >
                    Onayla
                  </button>
                  <button
                    #cancelEmptyBtn
                    type="button"
                    (click)="cancelEmptyConfirm()"
                    class="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] hover:bg-[var(--border-subtle)] transition-colors ease-hyper cursor-pointer"
                  >
                    İptal
                  </button>
                </div>
              }
            }

            <button
              type="button"
              autofocus
              (click)="close()"
              aria-label="Kapat"
              class="inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors ease-hyper cursor-pointer"
            >
              <app-icon name="x" [size]="19" />
            </button>
          </div>
        </header>

        <!-- Silinmiş öğe listesi -->
        <div class="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          @if (totalTrashed() === 0) {
            <div class="py-14 px-4 text-center space-y-2.5">
              <div
                class="mx-auto w-12 h-12 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center"
              >
                <app-icon name="trash-2" [size]="22" />
              </div>
              <p class="text-sm font-medium text-[var(--text-main)]">
                Çöp kutusu boş
              </p>
              <p class="text-xs text-[var(--text-muted)]">
                Silinen takvim planları, görevler ve notlar burada görünür.
              </p>
            </div>
          } @else {
            <!-- Takvim & Görev Öğeleri -->
            @if (calendarService.trashedItems().length > 0) {
              <section aria-labelledby="trash-group-calendar" class="space-y-2">
                <h2
                  id="trash-group-calendar"
                  class="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Takvim &amp; Görevler ({{ calendarService.trashedItems().length }})
                </h2>
                <div
                  class="rounded-2xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden"
                >
                  @for (item of calendarService.trashedItems(); track item.id) {
                    <div class="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <span
                          class="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0"
                        >
                          <app-icon [name]="item.date ? 'calendar' : 'list-checks'" [size]="15" />
                        </span>
                        <div class="min-w-0">
                          <p class="text-sm font-medium text-[var(--text-main)] truncate">
                            {{ item.title }}
                          </p>
                          <p class="text-xs text-[var(--text-muted)] truncate">
                            {{ item.date ? formatShortDate(item.date) : 'Tarihsiz' }}
                            @if (item.trashedAt) {
                              <span> · Silindi: {{ formatTrashedAt(item.trashedAt) }}</span>
                            }
                          </p>
                        </div>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          (click)="restoreCalendarItem(item)"
                          aria-label="Geri Yükle"
                          title="Geri Yükle"
                          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors ease-hyper cursor-pointer"
                        >
                          <app-icon name="rotate-ccw" [size]="14" />
                          <span class="hidden sm:inline">Geri Yükle</span>
                        </button>
                        <button
                          type="button"
                          (click)="deleteCalendarItemPermanently(item)"
                          aria-label="Kalıcı Sil"
                          title="Kalıcı Sil"
                          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)] hover:brightness-95 transition-all ease-hyper cursor-pointer"
                        >
                          <app-icon name="trash-2" [size]="14" />
                          <span class="hidden sm:inline">Kalıcı Sil</span>
                        </button>
                      </div>
                    </div>
                  }
                </div>
              </section>
            }

            <!-- Notlar -->
            @if (notesService.trashedNotes().length > 0) {
              <section aria-labelledby="trash-group-notes" class="space-y-2">
                <h2
                  id="trash-group-notes"
                  class="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Notlar ({{ notesService.trashedNotes().length }})
                </h2>
                <div
                  class="rounded-2xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden"
                >
                  @for (note of notesService.trashedNotes(); track note.id) {
                    <div class="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <span
                          class="w-8 h-8 rounded-xl bg-[var(--amber-soft)] text-[var(--amber)] flex items-center justify-center shrink-0"
                        >
                          <app-icon name="file-text" [size]="15" />
                        </span>
                        <div class="min-w-0">
                          <p class="text-sm font-medium text-[var(--text-main)] truncate">
                            {{ note.title || 'İsimsiz Not' }}
                          </p>
                          <p class="text-xs text-[var(--text-muted)] truncate">
                            {{ note.folder }}
                            @if (note.trashedAt) {
                              <span> · Silindi: {{ formatTrashedAt(note.trashedAt) }}</span>
                            }
                          </p>
                        </div>
                      </div>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          (click)="restoreNote(note)"
                          aria-label="Geri Yükle"
                          title="Geri Yükle"
                          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)] text-[var(--text-main)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors ease-hyper cursor-pointer"
                        >
                          <app-icon name="rotate-ccw" [size]="14" />
                          <span class="hidden sm:inline">Geri Yükle</span>
                        </button>
                        <button
                          type="button"
                          (click)="deleteNotePermanently(note)"
                          aria-label="Kalıcı Sil"
                          title="Kalıcı Sil"
                          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)] hover:brightness-95 transition-all ease-hyper cursor-pointer"
                        >
                          <app-icon name="trash-2" [size]="14" />
                          <span class="hidden sm:inline">Kalıcı Sil</span>
                        </button>
                      </div>
                    </div>
                  }
                </div>
              </section>
            }
          }
        </div>
      </div>
    </dialog>
  `,
})
export class TrashDialogComponent implements AfterViewInit, OnDestroy {
  readonly calendarService = inject(CalendarService);
  readonly notesService = inject(NotesService);
  private readonly uiDialog = inject(UiDialogService);

  private readonly dialogEl = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');
  private readonly panelEl = viewChild<ElementRef<HTMLDivElement>>('panelEl');
  private readonly cancelEmptyBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelEmptyBtn');

  readonly confirmingEmpty = signal(false);

  readonly totalTrashed = computed(
    () => this.calendarService.trashedItems().length + this.notesService.trashedNotes().length,
  );

  private cleanupDismiss: (() => void) | null = null;

  constructor() {
    effect(() => {
      const open = this.uiDialog.trashOpen();
      const dialog = this.dialogEl()?.nativeElement;
      if (!dialog) return;

      if (open) {
        untracked(() => this.confirmingEmpty.set(false));
        if (!dialog.open) {
          dialog.showModal();
          this.animateEntrance();
        }
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  ngAfterViewInit(): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog) {
      this.cleanupDismiss = attachDialogLightDismissFallback(dialog);
    }
  }

  ngOnDestroy(): void {
    this.cleanupDismiss?.();
    this.cleanupDismiss = null;
  }

  requestEmptyConfirm(): void {
    this.confirmingEmpty.set(true);
    queueMicrotask(() => this.cancelEmptyBtn()?.nativeElement.focus());
  }

  cancelEmptyConfirm(): void {
    this.confirmingEmpty.set(false);
  }

  confirmEmptyTrash(): void {
    this.calendarService.emptyCalendarTrash();
    this.notesService.emptyNotesTrash();
    this.confirmingEmpty.set(false);
    this.uiDialog.showToast('Çöp kutusu boşaltıldı');
  }

  restoreCalendarItem(item: CalendarItem): void {
    this.calendarService.restore(item.id);
    this.uiDialog.showToast('Plan geri yüklendi');
  }

  deleteCalendarItemPermanently(item: CalendarItem): void {
    this.calendarService.hardDelete(item.id);
    this.uiDialog.showToast('Kalıcı olarak silindi');
  }

  restoreNote(note: Note): void {
    this.notesService.restoreNote(note.id);
    this.uiDialog.showToast('Not geri yüklendi');
  }

  deleteNotePermanently(note: Note): void {
    this.notesService.hardDeleteNote(note.id);
    this.uiDialog.showToast('Kalıcı olarak silindi');
  }

  formatShortDate(dateKey: string): string {
    return formatShortDayMonth(dateKey);
  }

  formatTrashedAt(isoString: string): string {
    return formatRelativeUpdatedAt(isoString);
  }

  close(): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    } else {
      this.uiDialog.closeTrash();
    }
  }

  onNativeClose(): void {
    this.confirmingEmpty.set(false);
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog) {
      dialog.returnValue = '';
    }
    if (this.uiDialog.trashOpen()) {
      this.uiDialog.closeTrash();
    }
  }

  private animateEntrance(): void {
    const panel = this.panelEl()?.nativeElement;
    if (!panel || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    gsap.fromTo(
      panel,
      { opacity: 0, y: 12, scale: 0.985 },
      { opacity: 1, y: 0, scale: 1, duration: 0.2, ease: 'power3.out' },
    );
  }
}
