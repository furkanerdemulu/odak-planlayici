import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CalendarItem, ColorTag, RepeatRule } from '../../core/models/calendar-item.model';
import { formatShortDayMonth } from '../../shared/utils/date.utils';
import { IconComponent } from '../../shared/components/icon/icon.component';

const COLOR_BAR_CLASSES: Record<ColorTag, string> = {
  blue: 'bg-blue-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
};

const REPEAT_LABELS: Record<Exclude<RepeatRule, 'none'>, string> = {
  daily: 'Her gün',
  weekdays: 'Hafta içi',
  weekly: 'Her hafta',
  monthly: 'Her ay',
};

@Component({
  selector: 'app-calendar-item-row',
  standalone: true,
  imports: [CommonModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let current = item();
    <div
      class="group relative flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-all duration-200 ease-hyper"
      [class]="
        current.isMilestoneReminder
          ? 'border-violet-500/35 bg-violet-500/8 hover:border-violet-500/60'
          : current.sourceNoteId
            ? 'border-[var(--amber)]/35 bg-[var(--amber-soft)]/55 hover:border-[var(--amber)]/60'
            : current.completed
              ? 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 opacity-75'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] shadow-[var(--shadow-soft)]'
      "
    >
      <!-- Sol renk şeridi -->
      <span
        class="h-8 w-1 shrink-0 rounded-full"
        [class]="colorBarClass()"
        aria-hidden="true"
      ></span>

      <!-- Sol ikonu / Onay kutusu -->
      @if (current.isMilestoneReminder) {
        <button
          type="button"
          (click)="dismissMilestone.emit(current)"
          aria-label="Ara hatırlatmayı görüldü yap"
          title="Gördüm (asıl hedefi silmez)"
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-violet-500/50 bg-[var(--bg-surface)] text-violet-600 dark:text-violet-300 hover:bg-violet-500 hover:text-white transition-colors cursor-pointer"
        >
          <app-icon name="bell" [size]="12" />
        </button>
      } @else if (current.sourceNoteId) {
        <span
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--amber)]/15 text-[var(--amber)]"
          title="Nottan bağlı tarih"
          aria-hidden="true"
        >
          <app-icon name="file-text" [size]="14" />
        </span>
      } @else {
        <button
          type="button"
          (click)="toggle.emit(current.id)"
          [attr.aria-label]="current.completed ? 'Tamamlandı işaretini kaldır' : 'Tamamlandı olarak işaretle'"
          [attr.aria-pressed]="current.completed"
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-200 ease-hyper cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          [class]="
            current.completed
              ? 'border-[var(--success)] bg-[var(--success)] text-white'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--accent)]'
          "
        >
          <app-icon name="check" [size]="13" [strokeWidth]="2.4" />
        </button>
      }

      <!-- Tıklanabilir başlık ve rozet alanı -->
      <button
        type="button"
        (click)="handlePrimaryClick()"
        class="flex min-w-0 flex-1 flex-col items-start text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] rounded-lg"
      >
        <div class="flex w-full items-center gap-2">
          <span
            class="truncate text-sm font-medium transition-colors"
            [class]="
              current.completed
                ? 'line-through text-[var(--text-muted)]'
                : 'text-[var(--text-main)]'
            "
          >
            {{ current.title }}
          </span>
        </div>

        @if (current.description) {
          <p class="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)]">
            {{ current.description }}
          </p>
        }

        <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
          @if (current.isMilestoneReminder) {
            <span
              class="inline-flex items-center gap-1 rounded-lg bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-600 dark:text-violet-300"
            >
              <app-icon name="bell" [size]="11" />
              Hatırlatma · {{ current.milestoneLabel }}
            </span>
            @if (current.targetDate) {
              <span
                class="inline-flex items-center rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
              >
                Hedef: {{ formatTargetDate(current.targetDate) }}
              </span>
            }
          } @else {
            @if (!current.allDay && current.startTime) {
              <span
                class="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-main)]"
              >
                <app-icon name="clock" [size]="11" class="text-[var(--text-muted)]" />
                {{ timeLabel() }}
              </span>
            } @else if (!current.sourceNoteId) {
              <span
                class="inline-flex items-center rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
              >
                Sıralı
              </span>
            }

            @if (current.type === 'countdown' && !current.sourceNoteId) {
              <span
                class="inline-flex items-center gap-1 rounded-lg bg-[var(--amber-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--amber)]"
              >
                <app-icon name="calendar-clock" [size]="11" />
                Geri Sayım
              </span>
            }

            @if (current.sourceNoteId) {
              <span
                class="inline-flex items-center gap-1 rounded-lg bg-[var(--amber)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--amber)]"
              >
                <app-icon name="sparkles" [size]="11" />
                {{ current.sourceNoteLabel || 'Not Tarihi' }}
              </span>
            }

            @if (repeatLabel(); as rep) {
              <span
                class="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
              >
                <app-icon name="repeat" [size]="11" />
                {{ rep }}
              </span>
            }
          }
        </div>
      </button>

      <!-- Sağ aksiyonlar -->
      @if (current.isMilestoneReminder) {
        <button
          type="button"
          (click)="dismissMilestone.emit(current)"
          class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-violet-500/15 text-violet-600 dark:text-violet-300 hover:bg-violet-500 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          Gördüm
        </button>
      } @else if (!current.sourceNoteId) {
        <div class="flex shrink-0 items-center gap-0.5">
          @if (canReorder()) {
            <button
              type="button"
              (click)="move.emit('up')"
              [disabled]="isFirstMovable()"
              aria-label="Yukarı taşı"
              title="Yukarı taşı"
              class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
            >
              <app-icon name="chevron-up" [size]="15" />
            </button>
            <button
              type="button"
              (click)="move.emit('down')"
              [disabled]="isLastMovable()"
              aria-label="Aşağı taşı"
              title="Aşağı taşı"
              class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
            >
              <app-icon name="chevron-down" [size]="15" />
            </button>
          }

          <button
            type="button"
            (click)="remove.emit(current.id)"
            aria-label="Çöp kutusuna taşı"
            title="Çöp kutusuna taşı"
            class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
          >
            <app-icon name="trash-2" [size]="15" />
          </button>
        </div>
      } @else {
        <span
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--amber)]"
          aria-hidden="true"
        >
          <app-icon name="chevron-right" [size]="16" />
        </span>
      }
    </div>
  `,
})
export class CalendarItemRowComponent {
  readonly item = input.required<CalendarItem>();
  readonly canReorder = input<boolean>(false);
  readonly isFirstMovable = input<boolean>(false);
  readonly isLastMovable = input<boolean>(false);

  readonly toggle = output<string>();
  readonly edit = output<CalendarItem>();
  readonly openNote = output<string>();
  readonly openMilestoneParent = output<string>();
  readonly dismissMilestone = output<CalendarItem>();
  readonly move = output<'up' | 'down'>();
  readonly remove = output<string>();

  protected readonly colorBarClass = computed(() => {
    const item = this.item();
    if (item.isMilestoneReminder) return COLOR_BAR_CLASSES.violet;
    if (item.sourceNoteId || item.type === 'countdown') {
      return COLOR_BAR_CLASSES[item.colorTag ?? 'amber'];
    }
    return COLOR_BAR_CLASSES[item.colorTag ?? 'blue'];
  });

  protected readonly timeLabel = computed(() => {
    const item = this.item();
    if (!item.startTime) return '';
    return item.endTime ? `${item.startTime} – ${item.endTime}` : item.startTime;
  });

  protected readonly repeatLabel = computed(() => {
    const rule = this.item().repeat;
    if (rule === 'none') return null;
    return REPEAT_LABELS[rule];
  });

  protected formatTargetDate(dateKey: string): string {
    return formatShortDayMonth(dateKey);
  }

  protected handlePrimaryClick(): void {
    const current = this.item();
    if (current.isMilestoneReminder && current.parentItemId) {
      this.openMilestoneParent.emit(current.parentItemId);
    } else if (current.sourceNoteId) {
      this.openNote.emit(current.sourceNoteId);
    } else {
      this.edit.emit(current);
    }
  }
}
