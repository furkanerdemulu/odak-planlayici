import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import gsap from 'gsap';
import { CalendarItem, ColorTag } from '../../core/models/calendar-item.model';
import {
  CalendarService,
  formatMilestoneOffsetLabel,
} from '../../core/services/calendar.service';
import { UiDialogService } from '../../core/services/ui-dialog.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import {
  diffDays,
  formatShortDayMonth,
  formatTurkishDateLong,
  toLocalDateKey,
} from '../../shared/utils/date.utils';

const COLOR_BAR_CLASSES: Record<ColorTag, string> = {
  blue: 'bg-blue-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
};

@Component({
  selector: 'app-tasks-page',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './tasks-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TasksPageComponent {
  protected readonly calendarService = inject(CalendarService);
  private readonly uiDialog = inject(UiDialogService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly pageRoot = viewChild<ElementRef<HTMLElement>>('pageRoot');

  readonly todayKey = signal<string>(toLocalDateKey());
  readonly showCompleted = signal<boolean>(false);
  quickTaskTitle = '';

  protected readonly horizonItems = this.calendarService.upcomingHorizonItems;
  protected readonly unscheduledTasks = this.calendarService.unscheduledTasks;
  protected readonly completedItems = this.calendarService.completedItems;

  protected readonly totalOpenCount = computed(
    () => this.horizonItems().length + this.unscheduledTasks().length,
  );

  constructor() {
    if (typeof window !== 'undefined') {
      const syncToday = (): void => {
        const nextToday = toLocalDateKey();
        if (this.todayKey() !== nextToday) {
          this.todayKey.set(nextToday);
        }
      };

      window.addEventListener('focus', syncToday, { passive: true });
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('focus', syncToday);
        const rootEl = this.pageRoot()?.nativeElement;
        if (rootEl) {
          gsap.killTweensOf(rootEl.querySelectorAll('[data-animate-section]'));
        }
      });
    }

    afterNextRender(() => {
      const rootEl = this.pageRoot()?.nativeElement;
      if (!rootEl || this.prefersReducedMotion()) return;

      const sections = rootEl.querySelectorAll<HTMLElement>('[data-animate-section]');
      if (sections.length === 0) return;

      gsap.fromTo(
        sections,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.34,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        },
      );
    });
  }

  protected prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  openNewPlan(): void {
    this.uiDialog.openNewEvent({ defaultType: 'countdown', allowUnscheduled: true });
  }

  onHorizonCardClick(item: CalendarItem): void {
    if (item.sourceNoteId) {
      this.uiDialog.pendingOpenNoteId.set(item.sourceNoteId);
      void this.router.navigate(['/notlar']);
      return;
    }
    this.uiDialog.openEditEvent(item);
  }

  onToggleComplete(id: string, event?: Event): void {
    event?.stopPropagation();
    this.calendarService.toggleComplete(id);
  }

  onMoveToTrash(id: string, event?: Event): void {
    event?.stopPropagation();
    this.calendarService.moveToTrash(id);
    this.uiDialog.showToast('Plan çöp kutusuna taşındı');
  }

  onQuickAddSubmit(): void {
    const title = this.quickTaskTitle.trim();
    if (!title) return;

    this.calendarService.addItem({
      title,
      description: '',
      date: '',
      allDay: true,
      type: 'event',
      repeat: 'none',
      colorTag: 'blue',
    });
    this.quickTaskTitle = '';
  }

  onEditTask(item: CalendarItem): void {
    this.uiDialog.openEditEvent(item, true);
  }

  onAssignDate(item: CalendarItem, event?: Event): void {
    event?.stopPropagation();
    this.uiDialog.openEditEvent({ ...item, date: this.todayKey() }, true);
  }

  onMoveUnscheduled(id: string, direction: 'up' | 'down', event?: Event): void {
    event?.stopPropagation();
    this.calendarService.moveOrder('', id, direction);
  }

  toggleCompletedSection(): void {
    this.showCompleted.update((v) => !v);
  }

  protected getColorBarClass(item: CalendarItem): string {
    if (item.sourceNoteId || item.type === 'countdown') {
      return COLOR_BAR_CLASSES[item.colorTag ?? 'amber'];
    }
    return COLOR_BAR_CLASSES[item.colorTag ?? 'blue'];
  }

  protected formatDateLong(dateKey: string): string {
    return formatTurkishDateLong(dateKey);
  }

  protected formatDateShort(dateKey: string): string {
    return formatShortDayMonth(dateKey);
  }

  protected getTimeLabel(item: CalendarItem): string {
    if (item.allDay || !item.startTime) return '';
    return item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime;
  }

  protected getDaysRemaining(dateKey: string): number {
    return diffDays(dateKey, this.todayKey());
  }

  protected getCountdownBadgeText(dateKey: string): string {
    const days = this.getDaysRemaining(dateKey);
    if (days <= 0) return 'Bugün';
    if (days === 1) return 'Yarın';
    return `${days} gün`;
  }

  protected getActiveMilestones(item: CalendarItem): number[] {
    if (!item.milestoneDays?.length || !item.date) return [];
    const daysLeft = this.getDaysRemaining(item.date);
    const dismissed = item.dismissedMilestones ?? [];
    return item.milestoneDays
      .filter((days) => days <= daysLeft && !dismissed.includes(days))
      .sort((a, b) => b - a);
  }

  protected formatMilestoneChip(days: number): string {
    if (days === 1) return '1 gün kala';
    return formatMilestoneOffsetLabel(days).replace('kaldı', 'kala');
  }
}
