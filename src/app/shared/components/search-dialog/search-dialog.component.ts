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
import { Router } from '@angular/router';
import gsap from 'gsap';
import { CalendarItem } from '../../../core/models/calendar-item.model';
import { Note } from '../../../core/models/note.model';
import { CalendarService } from '../../../core/services/calendar.service';
import { NotesService } from '../../../core/services/notes.service';
import { UiDialogService } from '../../../core/services/ui-dialog.service';
import { formatShortDayMonth, turkishNormalize } from '../../utils/date.utils';
import { attachDialogLightDismissFallback } from '../../utils/dialog.utils';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-search-dialog',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogEl
      [attr.closedby]="'any'"
      aria-labelledby="search-dialog-title"
      (close)="onNativeClose()"
      class="mx-auto mt-[min(12dvh,5rem)] mb-auto w-[min(38rem,calc(100vw-1.5rem))] rounded-3xl overflow-visible"
    >
      <div
        #panelEl
        class="flex flex-col max-h-[min(76dvh,38rem)] rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-dock)] overflow-hidden"
      >
        <h1 id="search-dialog-title" class="sr-only">Genel Arama</h1>

        <!-- Spotlight arama çubuğu -->
        <div
          class="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]"
        >
          <span class="text-[var(--text-muted)] shrink-0">
            <app-icon name="search" [size]="19" />
          </span>

          <label for="global-search-input" class="sr-only">
            Takvim, notlar ve görevlerde ara
          </label>
          <input
            #searchInput
            id="global-search-input"
            type="search"
            autofocus
            [value]="query()"
            (input)="query.set($any($event.target).value)"
            placeholder="Etkinlik, görev veya not ara..."
            autocomplete="off"
            class="flex-1 min-w-0 bg-transparent text-sm sm:text-base text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />

          @if (query()) {
            <button
              type="button"
              (click)="clearQuery()"
              aria-label="Aramayı temizle"
              class="inline-flex items-center justify-center px-2 py-1 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors ease-hyper cursor-pointer"
            >
              Temizle
            </button>
          }

          <button
            type="button"
            (click)="close()"
            aria-label="Kapat"
            class="inline-flex items-center justify-center w-8 h-8 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors ease-hyper cursor-pointer"
          >
            <app-icon name="x" [size]="18" />
          </button>
        </div>

        <!-- Sonuç alanı -->
        <div class="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          @if (!normalizedQuery()) {
            <div class="py-10 px-4 text-center space-y-2">
              <div
                class="mx-auto w-10 h-10 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center"
              >
                <app-icon name="search" [size]="19" />
              </div>
              <p class="text-sm font-medium text-[var(--text-main)]">
                Tüm planlar, notlar ve görevler arasında anında arayın
              </p>
              <p class="text-xs text-[var(--text-muted)]">
                {{ calendarService.activeItems().length }} plan/görev ve
                {{ notesService.allNonTrashedNotes().length }} not taranır.
              </p>
            </div>
          } @else if (totalResults() === 0) {
            <div class="py-10 px-4 text-center space-y-2">
              <div
                class="mx-auto w-10 h-10 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center"
              >
                <app-icon name="alert-circle" [size]="19" />
              </div>
              <p class="text-sm font-medium text-[var(--text-main)]">
                Sonuç bulunamadı
              </p>
              <p class="text-xs text-[var(--text-muted)]">
                Farklı bir anahtar kelime deneyin.
              </p>
            </div>
          } @else {
            <!-- Takvim & Görevler -->
            @if (matchedCalendarItems().length > 0) {
              <section aria-labelledby="search-group-calendar" class="space-y-1">
                <h2
                  id="search-group-calendar"
                  class="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Takvim &amp; Görevler ({{ matchedCalendarItems().length }})
                </h2>
                <div class="space-y-1">
                  @for (item of matchedCalendarItems(); track item.id) {
                    <button
                      type="button"
                      (click)="selectCalendarItem(item)"
                      class="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors ease-hyper cursor-pointer"
                    >
                      <span
                        class="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0"
                      >
                        <app-icon [name]="item.date ? 'calendar' : 'list-checks'" [size]="16" />
                      </span>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2">
                          <span class="text-sm font-medium text-[var(--text-main)] truncate">
                            {{ item.title }}
                          </span>
                          @if (item.completed) {
                            <span
                              class="text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] font-medium shrink-0"
                            >
                              Tamamlandı
                            </span>
                          }
                        </div>
                        <p class="text-xs text-[var(--text-muted)] truncate">
                          {{ item.date ? formatDate(item.date) : 'Tarihsiz Görev' }}
                          @if (!item.allDay && item.startTime) {
                            <span> · {{ item.startTime }}</span>
                          }
                          @if (item.description) {
                            <span> · {{ item.description }}</span>
                          }
                        </p>
                      </div>
                      <span class="text-[var(--text-muted)] shrink-0">
                        <app-icon name="chevron-right" [size]="16" />
                      </span>
                    </button>
                  }
                </div>
              </section>
            }

            <!-- Notlar -->
            @if (matchedNotes().length > 0) {
              <section aria-labelledby="search-group-notes" class="space-y-1">
                <h2
                  id="search-group-notes"
                  class="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Notlar ({{ matchedNotes().length }})
                </h2>
                <div class="space-y-1">
                  @for (note of matchedNotes(); track note.id) {
                    <button
                      type="button"
                      (click)="selectNote(note)"
                      class="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors ease-hyper cursor-pointer"
                    >
                      <span
                        class="w-8 h-8 rounded-xl bg-[var(--amber-soft)] text-[var(--amber)] flex items-center justify-center shrink-0"
                      >
                        <app-icon name="file-text" [size]="16" />
                      </span>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2">
                          <span class="text-sm font-medium text-[var(--text-main)] truncate">
                            {{ note.title || 'İsimsiz Not' }}
                          </span>
                          <span
                            class="text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] font-medium shrink-0"
                          >
                            {{ note.archived ? 'Arşiv' : note.folder }}
                          </span>
                          @if (note.pinned) {
                            <span class="text-[var(--accent)] shrink-0">
                              <app-icon name="pin" [size]="12" />
                            </span>
                          }
                        </div>
                        <p class="text-xs text-[var(--text-muted)] truncate">
                          {{ getSnippet(note.content) || (note.linkedDate ? formatDate(note.linkedDate) : 'Not') }}
                        </p>
                      </div>
                      <span class="text-[var(--text-muted)] shrink-0">
                        <app-icon name="chevron-right" [size]="16" />
                      </span>
                    </button>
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
export class SearchDialogComponent implements AfterViewInit, OnDestroy {
  readonly calendarService = inject(CalendarService);
  readonly notesService = inject(NotesService);
  private readonly uiDialog = inject(UiDialogService);
  private readonly router = inject(Router);

  private readonly dialogEl = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');
  private readonly panelEl = viewChild<ElementRef<HTMLDivElement>>('panelEl');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  readonly query = signal('');
  readonly normalizedQuery = computed(() => turkishNormalize(this.query()));

  readonly matchedCalendarItems = computed<CalendarItem[]>(() => {
    const q = this.normalizedQuery();
    if (!q) return [];
    return this.calendarService.activeItems().filter((item) => {
      const haystack = turkishNormalize(`${item.title} ${item.description} ${item.date}`);
      return haystack.includes(q);
    });
  });

  readonly matchedNotes = computed<Note[]>(() => {
    const q = this.normalizedQuery();
    if (!q) return [];
    return this.notesService.allNonTrashedNotes().filter((note) => {
      const checklistText = note.checklist.map((c) => c.text).join(' ');
      const haystack = turkishNormalize(
        `${note.title} ${note.folder} ${note.content} ${note.linkedLabel ?? ''} ${checklistText}`,
      );
      return haystack.includes(q);
    });
  });

  readonly totalResults = computed(
    () => this.matchedCalendarItems().length + this.matchedNotes().length,
  );

  private cleanupDismiss: (() => void) | null = null;

  constructor() {
    effect(() => {
      const open = this.uiDialog.searchOpen();
      const dialog = this.dialogEl()?.nativeElement;
      if (!dialog) return;

      if (open) {
        untracked(() => this.query.set(''));
        if (!dialog.open) {
          dialog.showModal();
          this.animateEntrance();
          queueMicrotask(() => this.searchInput()?.nativeElement.focus());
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

  clearQuery(): void {
    this.query.set('');
    this.searchInput()?.nativeElement.focus();
  }

  selectCalendarItem(item: CalendarItem): void {
    if (!item.date) {
      this.close();
      void this.router.navigate(['/gorevler']);
      return;
    }
    this.calendarService.selectedDate.set(item.date);
    this.close();
    void this.router.navigate(['/takvim']);
  }

  selectNote(note: Note): void {
    this.uiDialog.pendingOpenNoteId.set(note.id);
    this.close();
    void this.router.navigate(['/notlar']);
  }

  formatDate(dateKey: string): string {
    return formatShortDayMonth(dateKey);
  }

  getSnippet(content: string): string {
    return (content || '').replace(/\s+/g, ' ').trim();
  }

  close(): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    } else {
      this.uiDialog.closeSearch();
    }
  }

  onNativeClose(): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog) {
      dialog.returnValue = '';
    }
    if (this.uiDialog.searchOpen()) {
      this.uiDialog.closeSearch();
    }
  }

  private animateEntrance(): void {
    const panel = this.panelEl()?.nativeElement;
    if (!panel || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    gsap.fromTo(
      panel,
      { opacity: 0, y: -10, scale: 0.985 },
      { opacity: 1, y: 0, scale: 1, duration: 0.2, ease: 'power3.out' },
    );
  }
}
