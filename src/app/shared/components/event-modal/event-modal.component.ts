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
import {
  CalendarItem,
  CalendarItemType,
  ColorTag,
  RepeatRule,
} from '../../../core/models/calendar-item.model';
import { CalendarService } from '../../../core/services/calendar.service';
import { EventModalRequest, UiDialogService } from '../../../core/services/ui-dialog.service';
import {
  buildMonthGrid,
  formatTurkishDateLong,
  getTurkishMonthName,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../utils/date.utils';
import { attachDialogLightDismissFallback } from '../../utils/dialog.utils';
import { IconComponent } from '../icon/icon.component';

interface ColorOption {
  value: ColorTag;
  label: string;
  swatchClass: string;
  ringClass: string;
}

type ActivePicker = 'date' | 'start' | 'end' | null;

const COLOR_OPTIONS: readonly ColorOption[] = [
  {
    value: 'blue',
    label: 'Mavi',
    swatchClass: 'bg-blue-500',
    ringClass: 'ring-blue-500/40',
  },
  {
    value: 'emerald',
    label: 'Yeşil',
    swatchClass: 'bg-emerald-500',
    ringClass: 'ring-emerald-500/40',
  },
  {
    value: 'amber',
    label: 'Kehribar',
    swatchClass: 'bg-amber-500',
    ringClass: 'ring-amber-500/40',
  },
  {
    value: 'rose',
    label: 'Gül',
    swatchClass: 'bg-rose-500',
    ringClass: 'ring-rose-500/40',
  },
  {
    value: 'violet',
    label: 'Mor',
    swatchClass: 'bg-violet-500',
    ringClass: 'ring-violet-500/40',
  },
];

const MILESTONE_OPTIONS: ReadonlyArray<{ days: number; label: string }> = [
  { days: 30, label: '1 ay kala' },
  { days: 14, label: '2 hafta kala' },
  { days: 7, label: '1 hafta kala' },
  { days: 3, label: '3 gün kala' },
  { days: 1, label: '1 gün kala' },
];

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const QUICK_MINUTES = ['00', '15', '30', '45'] as const;
const QUICK_TIMES = ['09:00', '12:00', '14:00', '16:30', '19:00', '21:00'] as const;
const WEEKDAY_HEADERS = ['PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT', 'PAZ'] as const;

@Component({
  selector: 'app-event-modal',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogEl
      [attr.closedby]="'any'"
      aria-labelledby="event-modal-title"
      (close)="onNativeClose()"
      class="m-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-3xl overflow-visible"
    >
      <div
        #sheetEl
        class="flex flex-col max-h-[min(88dvh,48rem)] rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-dock)] overflow-hidden"
      >
        <form (submit)="onSubmit($event)" class="flex flex-col min-h-0 overflow-hidden">
          <!-- Üst Xiaomi Takvim tarzı başlık çubuğu -->
          <header
            class="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]"
          >
            <button
              type="button"
              (click)="close()"
              aria-label="Kapat"
              class="inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors ease-hyper cursor-pointer"
            >
              <app-icon name="x" [size]="19" />
            </button>

            <h1
              id="event-modal-title"
              class="text-base font-semibold tracking-tight text-[var(--text-main)]"
            >
              {{ editingItem() ? 'Planı Düzenle' : 'Etkinlik / Görev Ekle' }}
            </h1>

            <button
              type="submit"
              aria-label="Kaydet"
              class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors ease-hyper cursor-pointer"
            >
              <app-icon name="check" [size]="18" [strokeWidth]="2.3" />
            </button>
          </header>

          <!-- İçerik gövdesi -->
          <div class="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
            <!-- Parçalı Tür Seçici -->
            <div
              role="group"
              aria-label="Plan türü"
              class="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
            >
              <button
                type="button"
                (click)="setType('event')"
                [attr.aria-pressed]="type() === 'event'"
                class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs sm:text-sm font-medium transition-all ease-hyper cursor-pointer"
                [class]="
                  type() === 'event'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-[var(--shadow-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                "
              >
                <app-icon name="calendar" [size]="15" />
                <span>Etkinlik / Görev</span>
              </button>

              <button
                type="button"
                (click)="setType('countdown')"
                [attr.aria-pressed]="type() === 'countdown'"
                class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs sm:text-sm font-medium transition-all ease-hyper cursor-pointer"
                [class]="
                  type() === 'countdown'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-[var(--shadow-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                "
              >
                <app-icon name="calendar-clock" [size]="15" />
                <span>Sınav / Geri Sayım</span>
              </button>
            </div>

            <!-- Başlık girişi -->
            <div>
              <label for="event-title-input" class="sr-only">Başlık</label>
              <input
                #titleInput
                id="event-title-input"
                type="text"
                autofocus
                maxlength="80"
                [value]="title()"
                (input)="onTitleInput($any($event.target).value)"
                placeholder="Başlık ekle (ör. Ehliyet sınavı, Berber)..."
                aria-describedby="event-title-error"
                class="w-full px-4 py-3 rounded-2xl bg-[var(--bg-subtle)]/70 border text-base font-medium text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--accent)] transition-all ease-hyper"
                [class]="
                  titleError()
                    ? 'border-[var(--danger)] focus:border-[var(--danger)] focus:ring-[var(--danger)]/20'
                    : 'border-[var(--border-subtle)]'
                "
              />
              @if (titleError()) {
                <p
                  id="event-title-error"
                  class="mt-1.5 px-1 text-xs font-medium text-[var(--danger)] flex items-center gap-1"
                >
                  <app-icon name="alert-circle" [size]="13" />
                  <span>Lütfen bir başlık girin.</span>
                </p>
              } @else {
                <span id="event-title-error" class="sr-only"></span>
              }
            </div>

            <!-- Gruplanmış Ayarlar Kartı -->
            <div
              class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden"
            >
              <!-- Tarih + Tarihsiz seçeneği -->
              <div>
                <div class="flex items-center justify-between gap-2 px-4 py-3">
                  <button
                    type="button"
                    (click)="onDateRowClick()"
                    class="flex items-center gap-2.5 text-sm font-medium text-[var(--text-main)] cursor-pointer text-left"
                  >
                    <span class="text-[var(--text-muted)]">
                      <app-icon name="calendar" [size]="17" />
                    </span>
                    <span>Tarih</span>
                  </button>

                  <div class="flex items-center gap-1.5">
                    @if (!unscheduled()) {
                      <button
                        type="button"
                        (click)="togglePicker('date')"
                        class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ease-hyper cursor-pointer"
                        [class]="
                          activePicker() === 'date'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-main)]'
                        "
                      >
                        <span>{{ formattedDate() }}</span>
                        <app-icon
                          [name]="activePicker() === 'date' ? 'chevron-up' : 'chevron-down'"
                          [size]="13"
                        />
                      </button>
                    }

                    <button
                      type="button"
                      (click)="toggleUnscheduled()"
                      [attr.aria-pressed]="unscheduled()"
                      class="rounded-xl px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer"
                      [class]="
                        unscheduled()
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      "
                    >
                      Tarihsiz
                    </button>
                  </div>
                </div>

                @if (!unscheduled() && activePicker() === 'date') {
                  <div
                    #pickerDrawer
                    class="px-3.5 pb-3.5 pt-1 bg-[var(--bg-subtle)]/40 border-t border-[var(--border-subtle)]"
                  >
                    <div
                      class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                    >
                      <div class="flex items-center justify-between pb-2.5">
                        <button
                          type="button"
                          (click)="shiftPickerMonth(-1)"
                          aria-label="Önceki ay"
                          class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] cursor-pointer"
                        >
                          <app-icon name="chevron-left" [size]="15" />
                        </button>
                        <span class="text-xs font-semibold text-[var(--text-main)]">
                          {{ pickerMonthLabel() }}
                        </span>
                        <button
                          type="button"
                          (click)="shiftPickerMonth(1)"
                          aria-label="Sonraki ay"
                          class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] cursor-pointer"
                        >
                          <app-icon name="chevron-right" [size]="15" />
                        </button>
                      </div>

                      <div
                        class="grid grid-cols-7 pb-1 text-center text-[10px] font-semibold text-[var(--text-muted)]"
                      >
                        @for (wd of weekdayHeaders; track wd) {
                          <span>{{ wd }}</span>
                        }
                      </div>

                      <div class="grid grid-cols-7 gap-1 text-center">
                        @for (cell of pickerMonthCells(); track cell.dateKey) {
                          @let isPicked = date() === cell.dateKey;
                          <button
                            type="button"
                            (click)="pickDate(cell.dateKey)"
                            class="h-8 rounded-lg text-xs tabular-nums transition-all ease-hyper cursor-pointer"
                            [class]="
                              isPicked
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-xs'
                                : cell.isToday
                                  ? 'border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                  : cell.inCurrentMonth
                                    ? 'text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                                    : 'text-[var(--text-muted)] opacity-40 hover:bg-[var(--bg-subtle)]'
                            "
                          >
                            {{ cell.day }}
                          </button>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>

              @if (!unscheduled()) {
                <!-- Tüm gün anahtarı -->
                <div class="flex items-center justify-between gap-3 px-4 py-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="text-[var(--text-muted)]">
                      <app-icon name="clock" [size]="17" />
                    </span>
                    <div class="min-w-0">
                      <span class="block text-sm font-medium text-[var(--text-main)]">
                        Tüm gün
                      </span>
                      <span class="block text-xs text-[var(--text-muted)]">
                        Saatsiz genel sıra
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-label="Tüm gün (Saatsiz genel sıra)"
                    [attr.aria-checked]="allDay()"
                    (click)="toggleAllDay()"
                    class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent transition-colors ease-hyper cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    [class]="allDay() ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'"
                  >
                    <span
                      class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ease-hyper"
                      [class]="allDay() ? 'translate-x-5' : 'translate-x-0.5'"
                    ></span>
                  </button>
                </div>

                <!-- Başlangıç / Bitiş saatleri -->
                @if (!allDay()) {
                  <div>
                    <button
                      type="button"
                      (click)="togglePicker('start')"
                      class="w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]/50 cursor-pointer"
                    >
                      <span
                        class="flex items-center gap-2.5 text-sm font-medium text-[var(--text-main)]"
                      >
                        <span class="text-[var(--text-muted)]">
                          <app-icon name="clock" [size]="17" />
                        </span>
                        <span>Başlangıç</span>
                      </span>
                      <span
                        class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold tabular-nums transition-all ease-hyper"
                        [class]="
                          activePicker() === 'start'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-main)]'
                        "
                      >
                        <span>{{ startTime() }}</span>
                      </span>
                    </button>

                    @if (activePicker() === 'start') {
                      <div
                        #pickerDrawer
                        class="px-3.5 pb-3.5 pt-2 bg-[var(--bg-subtle)]/40 border-t border-[var(--border-subtle)] space-y-2.5"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                          <div class="flex flex-wrap gap-1">
                            @for (qt of quickTimes; track qt) {
                              <button
                                type="button"
                                (click)="applyQuickTime('start', qt)"
                                class="px-2 py-1 rounded-lg text-[11px] font-medium tabular-nums border transition-colors cursor-pointer"
                                [class]="
                                  startTime() === qt
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                "
                              >
                                {{ qt }}
                              </button>
                            }
                          </div>
                          <button
                            type="button"
                            (click)="activePicker.set(null)"
                            class="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer hover:bg-[var(--accent-hover)]"
                          >
                            Tamam
                          </button>
                        </div>

                        <div
                          class="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
                        >
                          <div>
                            <div
                              class="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                            >
                              Saat
                            </div>
                            <div
                              #hourList
                              class="max-h-40 overflow-y-auto no-scrollbar space-y-1 px-1"
                            >
                              @for (h of hours; track h) {
                                <button
                                  type="button"
                                  [attr.data-active]="getHour(startTime()) === h"
                                  (click)="setTimePart('start', 'hour', h)"
                                  class="w-full py-1.5 rounded-xl text-sm font-medium tabular-nums transition-all ease-hyper cursor-pointer"
                                  [class]="
                                    getHour(startTime()) === h
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-xs'
                                      : 'text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                                  "
                                >
                                  {{ h }}
                                </button>
                              }
                            </div>
                          </div>

                          <div>
                            <div
                              class="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                            >
                              Dakika
                            </div>
                            <div
                              #minuteList
                              class="max-h-40 overflow-y-auto no-scrollbar space-y-1 px-1"
                            >
                              @for (m of minutes; track m) {
                                <button
                                  type="button"
                                  [attr.data-active]="getMinute(startTime()) === m"
                                  (click)="setTimePart('start', 'minute', m)"
                                  class="w-full py-1.5 rounded-xl text-sm font-medium tabular-nums transition-all ease-hyper cursor-pointer"
                                  [class]="
                                    getMinute(startTime()) === m
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-xs'
                                      : 'text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                                  "
                                >
                                  {{ m }}
                                </button>
                              }
                            </div>
                          </div>
                        </div>

                        <div class="flex items-center gap-1.5">
                          <span class="text-[11px] text-[var(--text-muted)] mr-1">Dakika:</span>
                          @for (qm of quickMinutes; track qm) {
                            <button
                              type="button"
                              (click)="setTimePart('start', 'minute', qm)"
                              class="px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums border transition-colors cursor-pointer"
                              [class]="
                                getMinute(startTime()) === qm
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                              "
                            >
                              :{{ qm }}
                            </button>
                          }
                        </div>
                      </div>
                    }
                  </div>

                  <div>
                    <button
                      type="button"
                      (click)="togglePicker('end')"
                      class="w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]/50 cursor-pointer"
                    >
                      <span
                        class="flex items-center gap-2.5 text-sm font-medium text-[var(--text-main)] pl-7"
                      >
                        <span>Bitiş</span>
                      </span>
                      <span
                        class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold tabular-nums transition-all ease-hyper"
                        [class]="
                          activePicker() === 'end'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-main)]'
                        "
                      >
                        <span>{{ endTime() }}</span>
                      </span>
                    </button>

                    @if (activePicker() === 'end') {
                      <div
                        #pickerDrawer
                        class="px-3.5 pb-3.5 pt-2 bg-[var(--bg-subtle)]/40 border-t border-[var(--border-subtle)] space-y-2.5"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-1.5">
                          <div class="flex flex-wrap gap-1">
                            @for (qt of quickTimes; track qt) {
                              <button
                                type="button"
                                (click)="applyQuickTime('end', qt)"
                                class="px-2 py-1 rounded-lg text-[11px] font-medium tabular-nums border transition-colors cursor-pointer"
                                [class]="
                                  endTime() === qt
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                "
                              >
                                {{ qt }}
                              </button>
                            }
                          </div>
                          <button
                            type="button"
                            (click)="activePicker.set(null)"
                            class="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer hover:bg-[var(--accent-hover)]"
                          >
                            Tamam
                          </button>
                        </div>

                        <div
                          class="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
                        >
                          <div>
                            <div
                              class="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                            >
                              Saat
                            </div>
                            <div
                              #hourList
                              class="max-h-40 overflow-y-auto no-scrollbar space-y-1 px-1"
                            >
                              @for (h of hours; track h) {
                                <button
                                  type="button"
                                  [attr.data-active]="getHour(endTime()) === h"
                                  (click)="setTimePart('end', 'hour', h)"
                                  class="w-full py-1.5 rounded-xl text-sm font-medium tabular-nums transition-all ease-hyper cursor-pointer"
                                  [class]="
                                    getHour(endTime()) === h
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-xs'
                                      : 'text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                                  "
                                >
                                  {{ h }}
                                </button>
                              }
                            </div>
                          </div>

                          <div>
                            <div
                              class="pb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                            >
                              Dakika
                            </div>
                            <div
                              #minuteList
                              class="max-h-40 overflow-y-auto no-scrollbar space-y-1 px-1"
                            >
                              @for (m of minutes; track m) {
                                <button
                                  type="button"
                                  [attr.data-active]="getMinute(endTime()) === m"
                                  (click)="setTimePart('end', 'minute', m)"
                                  class="w-full py-1.5 rounded-xl text-sm font-medium tabular-nums transition-all ease-hyper cursor-pointer"
                                  [class]="
                                    getMinute(endTime()) === m
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-xs'
                                      : 'text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
                                  "
                                >
                                  {{ m }}
                                </button>
                              }
                            </div>
                          </div>
                        </div>

                        <div class="flex items-center gap-1.5">
                          <span class="text-[11px] text-[var(--text-muted)] mr-1">Dakika:</span>
                          @for (qm of quickMinutes; track qm) {
                            <button
                              type="button"
                              (click)="setTimePart('end', 'minute', qm)"
                              class="px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums border transition-colors cursor-pointer"
                              [class]="
                                getMinute(endTime()) === qm
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                              "
                            >
                              :{{ qm }}
                            </button>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }

                <!-- Aşamalı Ara Hatırlatmalar (Uzun vadeli hedefler için) -->
                <div class="px-4 py-3 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="flex items-center gap-2.5 text-sm font-medium text-[var(--text-main)]">
                      <span class="text-[var(--text-muted)]">
                        <app-icon name="bell" [size]="17" />
                      </span>
                      <span>Aşamalı Hatırlatmalar</span>
                    </span>
                    @if (milestoneDays().length > 0) {
                      <span class="text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                        {{ milestoneDays().length }} durak seçili
                      </span>
                    }
                  </div>

                  <div class="flex flex-wrap gap-1.5 pl-7">
                    @for (ms of milestoneOptions; track ms.days) {
                      @let selected = isMilestoneSelected(ms.days);
                      <button
                        type="button"
                        (click)="toggleMilestone(ms.days)"
                        [attr.aria-pressed]="selected"
                        class="px-2.5 py-1 rounded-xl text-xs font-medium border transition-all ease-hyper cursor-pointer"
                        [class]="
                          selected
                            ? 'border-violet-500/40 bg-violet-500/15 text-violet-600 dark:text-violet-300 font-semibold'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        "
                      >
                        {{ ms.label }}
                      </button>
                    }
                  </div>
                  <p class="pl-7 text-[11px] text-[var(--text-muted)]">
                    Seçtiğin günlerde takvim plan listende otomatik hatırlatma kartı çıkar.
                  </p>
                </div>

                <!-- Tekrar -->
                <label class="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer">
                  <span class="flex items-center gap-2.5 text-sm font-medium text-[var(--text-main)]">
                    <span class="text-[var(--text-muted)]">
                      <app-icon name="repeat" [size]="17" />
                    </span>
                    <span>Tekrar</span>
                  </span>
                  <select
                    aria-label="Tekrar"
                    [value]="repeat()"
                    (change)="onRepeatChange($any($event.target).value)"
                    class="bg-transparent text-sm font-medium text-[var(--text-muted)] focus:text-[var(--text-main)] text-right focus:outline-none cursor-pointer"
                  >
                    <option value="none" class="bg-[var(--bg-surface)] text-[var(--text-main)]">
                      Asla
                    </option>
                    <option value="daily" class="bg-[var(--bg-surface)] text-[var(--text-main)]">
                      Her gün
                    </option>
                    <option value="weekdays" class="bg-[var(--bg-surface)] text-[var(--text-main)]">
                      Hafta içi
                    </option>
                    <option value="weekly" class="bg-[var(--bg-surface)] text-[var(--text-main)]">
                      Haftalık
                    </option>
                    <option value="monthly" class="bg-[var(--bg-surface)] text-[var(--text-main)]">
                      Aylık
                    </option>
                  </select>
                </label>
              }

              <!-- Renk etiketi -->
              <div class="flex items-center justify-between gap-3 px-4 py-3">
                <span class="text-sm font-medium text-[var(--text-main)]">Renk etiketi</span>
                <div class="flex items-center gap-2" role="group" aria-label="Renk etiketi seçimi">
                  @for (opt of colorOptions; track opt.value) {
                    <button
                      type="button"
                      (click)="colorTag.set(opt.value)"
                      [attr.aria-label]="opt.label"
                      [attr.aria-pressed]="colorTag() === opt.value"
                      class="w-6 h-6 rounded-full flex items-center justify-center transition-transform ease-hyper cursor-pointer"
                      [class]="
                        opt.swatchClass +
                        (colorTag() === opt.value
                          ? ' ring-4 scale-110 ' + opt.ringClass
                          : ' opacity-75 hover:opacity-100')
                      "
                    >
                      @if (colorTag() === opt.value) {
                        <app-icon name="check" [size]="13" [strokeWidth]="2.6" class="text-white" />
                      }
                    </button>
                  }
                </div>
              </div>

              <!-- Açıklama -->
              <div class="px-4 py-3">
                <label
                  for="event-description-input"
                  class="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
                >
                  Açıklama
                </label>
                <textarea
                  id="event-description-input"
                  rows="2"
                  [value]="description()"
                  (input)="description.set($any($event.target).value)"
                  placeholder="Kısa not veya konum ekle..."
                  class="w-full resize-none bg-transparent text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none"
                ></textarea>
              </div>
            </div>

            <!-- Düzenleme modunda Çöp Kutusuna Taşı -->
            @if (editingItem()) {
              <button
                type="button"
                (click)="moveToTrash()"
                class="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--danger-soft)] text-[var(--danger)] text-sm font-medium hover:brightness-95 transition-all ease-hyper cursor-pointer"
              >
                <app-icon name="trash-2" [size]="16" />
                <span>Çöp Kutusuna Taşı</span>
              </button>
            }
          </div>
        </form>
      </div>
    </dialog>
  `,
})
export class EventModalComponent implements AfterViewInit, OnDestroy {
  private readonly calendarService = inject(CalendarService);
  private readonly uiDialog = inject(UiDialogService);

  private readonly dialogEl = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');
  private readonly sheetEl = viewChild<ElementRef<HTMLDivElement>>('sheetEl');
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  private readonly pickerDrawer = viewChild<ElementRef<HTMLDivElement>>('pickerDrawer');
  private readonly hourList = viewChild<ElementRef<HTMLDivElement>>('hourList');
  private readonly minuteList = viewChild<ElementRef<HTMLDivElement>>('minuteList');

  readonly colorOptions = COLOR_OPTIONS;
  readonly milestoneOptions = MILESTONE_OPTIONS;
  readonly hours = HOURS;
  readonly minutes = MINUTES;
  readonly quickMinutes = QUICK_MINUTES;
  readonly quickTimes = QUICK_TIMES;
  readonly weekdayHeaders = WEEKDAY_HEADERS;

  readonly editingItem = signal<CalendarItem | null>(null);
  readonly title = signal('');
  readonly type = signal<CalendarItemType>('event');
  readonly unscheduled = signal(false);
  readonly allDay = signal(false);
  readonly date = signal(toLocalDateKey());
  readonly startTime = signal('09:00');
  readonly endTime = signal('10:00');
  readonly repeat = signal<RepeatRule>('none');
  readonly milestoneDays = signal<number[]>([]);
  readonly colorTag = signal<ColorTag>('blue');
  readonly description = signal('');
  readonly titleError = signal(false);

  readonly activePicker = signal<ActivePicker>(null);
  private readonly pickerMonthAnchor = signal<Date>(new Date());

  protected readonly formattedDate = computed(() =>
    this.date() ? formatTurkishDateLong(this.date()) : 'Tarih seç',
  );
  protected readonly pickerMonthLabel = computed(() => {
    const dt = this.pickerMonthAnchor();
    return `${getTurkishMonthName(dt.getMonth())} ${dt.getFullYear()}`;
  });
  protected readonly pickerMonthCells = computed(() => {
    const dt = this.pickerMonthAnchor();
    return buildMonthGrid(dt.getFullYear(), dt.getMonth(), toLocalDateKey());
  });

  private cleanupDismiss: (() => void) | null = null;

  constructor() {
    effect(() => {
      const request = this.uiDialog.eventModalState();
      const dialog = this.dialogEl()?.nativeElement;
      if (!dialog) return;

      if (request) {
        untracked(() => this.populateFromRequest(request));
        if (!dialog.open) {
          dialog.showModal();
          this.animateEntrance();
          queueMicrotask(() => this.titleInput()?.nativeElement.focus());
        }
      } else if (dialog.open) {
        dialog.close();
      }
    });

    effect(() => {
      const picker = this.activePicker();
      if (!picker) return;
      queueMicrotask(() => {
        this.animateDrawerEntrance();
        if (picker === 'start' || picker === 'end') {
          this.scrollActiveTimeIntoView();
        }
      });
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

  onDateRowClick(): void {
    if (this.unscheduled()) {
      this.unscheduled.set(false);
      if (!this.date()) {
        this.date.set(this.calendarService.selectedDate() || toLocalDateKey());
      }
      this.pickerMonthAnchor.set(parseLocalDateKey(this.date()));
      this.activePicker.set('date');
      return;
    }
    this.togglePicker('date');
  }

  toggleUnscheduled(): void {
    const next = !this.unscheduled();
    this.unscheduled.set(next);
    if (next) {
      this.activePicker.set(null);
    } else if (!this.date()) {
      this.date.set(this.calendarService.selectedDate() || toLocalDateKey());
    }
  }

  togglePicker(target: Exclude<ActivePicker, null>): void {
    const next = this.activePicker() === target ? null : target;
    if (next === 'date') {
      this.pickerMonthAnchor.set(parseLocalDateKey(this.date() || toLocalDateKey()));
    }
    this.activePicker.set(next);
  }

  shiftPickerMonth(delta: -1 | 1): void {
    const cur = this.pickerMonthAnchor();
    this.pickerMonthAnchor.set(new Date(cur.getFullYear(), cur.getMonth() + delta, 1));
  }

  pickDate(dateKey: string): void {
    this.date.set(dateKey);
    this.unscheduled.set(false);
    this.activePicker.set(null);
  }

  getHour(timeStr: string): string {
    return (timeStr || '09:00').split(':')[0] ?? '09';
  }

  getMinute(timeStr: string): string {
    return (timeStr || '09:00').split(':')[1] ?? '00';
  }

  setTimePart(which: 'start' | 'end', part: 'hour' | 'minute', value: string): void {
    const cur = which === 'start' ? this.startTime() : this.endTime();
    const hour = part === 'hour' ? value : this.getHour(cur);
    const minute = part === 'minute' ? value : this.getMinute(cur);
    this.applyQuickTime(which, `${hour}:${minute}`);
  }

  applyQuickTime(which: 'start' | 'end', nextTime: string): void {
    if (which === 'start') {
      this.startTime.set(nextTime);
      if (this.endTime() <= nextTime) {
        const [h, m] = nextTime.split(':').map(Number);
        const bumpedHour = Math.min(23, (h || 0) + 1);
        const bumpedMin = h >= 23 ? 59 : m || 0;
        this.endTime.set(
          `${String(bumpedHour).padStart(2, '0')}:${String(bumpedMin).padStart(2, '0')}`,
        );
      }
    } else {
      this.endTime.set(nextTime);
    }
  }

  isMilestoneSelected(days: number): boolean {
    return this.milestoneDays().includes(days);
  }

  toggleMilestone(days: number): void {
    const cur = this.milestoneDays();
    if (cur.includes(days)) {
      this.milestoneDays.set(cur.filter((d) => d !== days));
    } else {
      this.milestoneDays.set([...cur, days].sort((a, b) => b - a));
    }
  }

  setType(nextType: CalendarItemType): void {
    this.type.set(nextType);
    if (!this.editingItem()) {
      this.colorTag.set(nextType === 'countdown' ? 'amber' : 'blue');
      if (nextType === 'countdown' && this.milestoneDays().length === 0) {
        this.milestoneDays.set([7, 1]);
      }
    }
  }

  toggleAllDay(): void {
    const next = !this.allDay();
    this.allDay.set(next);
    if (next) {
      if (this.activePicker() === 'start' || this.activePicker() === 'end') {
        this.activePicker.set(null);
      }
    } else {
      if (!this.startTime()) this.startTime.set('09:00');
      if (!this.endTime()) this.endTime.set('10:00');
    }
  }

  onTitleInput(value: string): void {
    this.title.set(value);
    if (this.titleError() && value.trim()) {
      this.titleError.set(false);
    }
  }

  onRepeatChange(value: string): void {
    this.repeat.set(value as RepeatRule);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    this.save();
  }

  save(): void {
    const cleanTitle = this.title().trim();
    if (!cleanTitle) {
      this.titleError.set(true);
      this.titleInput()?.nativeElement.focus();
      return;
    }

    const isUnscheduled = this.unscheduled();
    const isAllDay = isUnscheduled ? true : this.allDay();
    const cleanDate = isUnscheduled ? '' : this.date() || toLocalDateKey();

    const payload = {
      title: cleanTitle,
      description: this.description().trim(),
      date: cleanDate,
      allDay: isAllDay,
      startTime: isAllDay ? undefined : this.startTime() || '09:00',
      endTime: isAllDay ? undefined : this.endTime() || '10:00',
      type: this.type(),
      repeat: isUnscheduled ? ('none' as RepeatRule) : this.repeat(),
      milestoneDays: isUnscheduled ? [] : this.milestoneDays(),
      colorTag: this.colorTag(),
    };

    const editing = this.editingItem();
    if (editing) {
      this.calendarService.updateItem(editing.id, payload);
    } else {
      this.calendarService.addItem(payload);
    }

    this.close();
    this.uiDialog.showToast('Plan kaydedildi');
  }

  moveToTrash(): void {
    const editing = this.editingItem();
    if (!editing) return;
    this.calendarService.moveToTrash(editing.id);
    this.close();
    this.uiDialog.showToast('Çöp kutusuna taşındı');
  }

  close(): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    } else {
      this.uiDialog.closeEventModal();
    }
  }

  onNativeClose(): void {
    this.activePicker.set(null);
    const dialog = this.dialogEl()?.nativeElement;
    if (dialog) {
      dialog.returnValue = '';
    }
    if (this.uiDialog.eventModalState() !== null) {
      this.uiDialog.closeEventModal();
    }
  }

  private populateFromRequest(request: EventModalRequest): void {
    this.titleError.set(false);
    this.activePicker.set(null);
    const edit = request.editItem;
    if (edit) {
      const isUnsched = !edit.date && !request.date;
      this.editingItem.set(edit);
      this.title.set(edit.title);
      this.type.set(edit.type);
      this.unscheduled.set(isUnsched);
      this.allDay.set(edit.allDay);
      this.date.set(edit.date || request.date || toLocalDateKey());
      this.startTime.set(edit.startTime ?? '09:00');
      this.endTime.set(edit.endTime ?? '10:00');
      this.repeat.set(edit.repeat);
      this.milestoneDays.set([...(edit.milestoneDays ?? [])]);
      this.colorTag.set(edit.colorTag ?? (edit.type === 'countdown' ? 'amber' : 'blue'));
      this.description.set(edit.description ?? '');
    } else {
      const defaultType = request.defaultType ?? 'event';
      this.editingItem.set(null);
      this.title.set('');
      this.type.set(defaultType);
      this.unscheduled.set(Boolean(request.startUnscheduled));
      this.allDay.set(defaultType === 'countdown');
      this.date.set(request.date || this.calendarService.selectedDate() || toLocalDateKey());
      this.startTime.set('09:00');
      this.endTime.set('10:00');
      this.repeat.set('none');
      this.milestoneDays.set(defaultType === 'countdown' ? [7, 1] : []);
      this.colorTag.set(defaultType === 'countdown' ? 'amber' : 'blue');
      this.description.set('');
    }
    this.pickerMonthAnchor.set(parseLocalDateKey(this.date() || toLocalDateKey()));
  }

  private scrollActiveTimeIntoView(): void {
    const hContainer = this.hourList()?.nativeElement;
    const mContainer = this.minuteList()?.nativeElement;
    const activeHour = hContainer?.querySelector<HTMLElement>('[data-active="true"]');
    const activeMin = mContainer?.querySelector<HTMLElement>('[data-active="true"]');
    activeHour?.scrollIntoView({ block: 'center', behavior: 'instant' });
    activeMin?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  private animateDrawerEntrance(): void {
    const drawer = this.pickerDrawer()?.nativeElement;
    if (!drawer || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    gsap.fromTo(
      drawer,
      { opacity: 0, y: -6 },
      { opacity: 1, y: 0, duration: 0.2, ease: 'power2.out', clearProps: 'transform,opacity' },
    );
  }

  private animateEntrance(): void {
    const sheet = this.sheetEl()?.nativeElement;
    if (!sheet || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    gsap.fromTo(
      sheet,
      { opacity: 0, y: 14, scale: 0.98 },
      { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power3.out' },
    );
  }
}
