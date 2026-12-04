import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import gsap from 'gsap';
import { CalendarService, CalendarViewMode } from '../../core/services/calendar.service';
import { WeatherService } from '../../core/services/weather.service';
import { UiDialogService } from '../../core/services/ui-dialog.service';
import { CalendarItem } from '../../core/models/calendar-item.model';
import { DailyWeather, WeatherCondition } from '../../core/models/weather.model';
import { AppIconName, IconComponent } from '../../shared/components/icon/icon.component';
import {
  addDaysToKey,
  buildMonthGrid,
  buildWeekDates,
  formatShortDayMonth,
  formatTurkishDateLong,
  getRelativeDayLabel,
  getTurkishMonthName,
  getTurkishWeekdayLong,
  getTurkishWeekdayShort,
  parseLocalDateKey,
  toLocalDateKey,
} from '../../shared/utils/date.utils';
import { CalendarItemRowComponent } from './calendar-item-row.component';

const WEEKDAY_HEADERS = ['PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT', 'PAZ'] as const;

const WEATHER_ICON_MAP: Record<WeatherCondition, AppIconName> = {
  clear: 'sun',
  'partly-cloudy': 'cloud-sun',
  cloudy: 'cloud',
  rain: 'cloud-rain',
  snow: 'snowflake',
  storm: 'cloud-lightning',
  night: 'moon',
};

@Component({
  selector: 'app-calendar-page',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, CalendarItemRowComponent],
  templateUrl: './calendar-page.component.html',
  styleUrl: './calendar-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarPageComponent {
  protected readonly calendarService = inject(CalendarService);
  protected readonly weatherService = inject(WeatherService);
  private readonly uiDialog = inject(UiDialogService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  private readonly viewContainer = viewChild<ElementRef<HTMLElement>>('viewContainer');
  private readonly scenicCard = viewChild<ElementRef<HTMLElement>>('scenicCard');

  protected readonly weekdayHeaders = WEEKDAY_HEADERS;
  protected readonly viewModes: ReadonlyArray<{ id: CalendarViewMode; label: string }> = [
    { id: 'month', label: 'Ay' },
    { id: 'week', label: 'Hafta' },
    { id: 'day', label: 'Gün' },
  ];

  readonly todayKey = signal<string>(toLocalDateKey());
  readonly selectedDate = this.calendarService.selectedDate;
  readonly viewMode = this.calendarService.viewMode;

  private readonly loadedPhotos = signal<Set<string>>(new Set());
  private readonly failedPhotos = signal<Set<string>>(new Set());
  protected readonly scenicCollapseProgress = signal<number>(0);

  private hasRenderedInitialView = false;

  protected readonly monthYearNumeric = computed(() => {
    const dt = parseLocalDateKey(this.selectedDate());
    return `${String(dt.getMonth() + 1).padStart(2, '0')} / ${dt.getFullYear()}`;
  });

  protected readonly monthName = computed(() => {
    const dt = parseLocalDateKey(this.selectedDate());
    return getTurkishMonthName(dt.getMonth());
  });

  protected readonly relativeDateLabel = computed(() =>
    getRelativeDayLabel(this.selectedDate(), this.todayKey()),
  );

  protected readonly selectedDateLongLabel = computed(() =>
    formatTurkishDateLong(this.selectedDate()),
  );

  protected readonly selectedDayNumber = computed(() =>
    parseLocalDateKey(this.selectedDate()).getDate(),
  );

  protected readonly selectedWeekdayLong = computed(() =>
    getTurkishWeekdayLong(this.selectedDate()),
  );

  protected readonly monthCells = computed(() => {
    const dt = parseLocalDateKey(this.selectedDate());
    return buildMonthGrid(dt.getFullYear(), dt.getMonth(), this.todayKey());
  });

  protected readonly weekDates = computed(() => buildWeekDates(this.selectedDate()));

  protected readonly selectedDayItems = computed(() =>
    this.calendarService.getItemsForDate(this.selectedDate()),
  );

  private readonly movableDayItemIds = computed(() => {
    const dateKey = this.selectedDate();
    return this.selectedDayItems()
      .filter((item) => !item.sourceNoteId && !item.isMilestoneReminder && item.date === dateKey)
      .map((item) => item.id);
  });

  protected readonly selectedWeather = computed(() =>
    this.weatherService.getWeatherForDate(this.selectedDate()),
  );

  protected readonly scenicFooterOpacity = computed(() =>
    Math.max(0, 1 - this.scenicCollapseProgress() * 2),
  );

  protected readonly prevNavLabel = computed(() => {
    const mode = this.viewMode();
    if (mode === 'month') return 'Önceki ay';
    if (mode === 'week') return 'Önceki hafta';
    return 'Önceki gün';
  });

  protected readonly nextNavLabel = computed(() => {
    const mode = this.viewMode();
    if (mode === 'month') return 'Sonraki ay';
    if (mode === 'week') return 'Sonraki hafta';
    return 'Sonraki gün';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      const handleScroll = (event: Event): void => {
        if (this.viewMode() !== 'day') return;
        this.updateScenicHeightFromScroll(event);
      };

      const handleResize = (): void => {
        if (this.viewMode() !== 'day') return;
        this.updateScenicHeightFromScroll();
      };

      const syncToday = (): void => {
        const nextToday = toLocalDateKey();
        if (this.todayKey() !== nextToday) {
          this.todayKey.set(nextToday);
        }
      };

      window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
      window.addEventListener('resize', handleResize, { passive: true });
      window.addEventListener('focus', syncToday, { passive: true });

      this.destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('focus', syncToday);
        const cardEl = this.scenicCard()?.nativeElement;
        if (cardEl) gsap.killTweensOf(cardEl);
        const containerEl = this.viewContainer()?.nativeElement;
        if (containerEl) gsap.killTweensOf(containerEl);
      });
    }

    // Görünüm geçişlerinde nazik GSAP animasyonu ve Gün görünümü scroll senkronizasyonu
    effect(() => {
      const mode = this.viewMode();
      if (!this.hasRenderedInitialView) return;

      queueMicrotask(() => {
        const container = this.viewContainer()?.nativeElement;
        if (container && !this.prefersReducedMotion()) {
          gsap.killTweensOf(container);
          gsap.fromTo(
            container,
            { opacity: 0, y: 10 },
            {
              opacity: 1,
              y: 0,
              duration: 0.28,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            },
          );
        }

        if (mode === 'day') {
          this.scenicCollapseProgress.set(0);
          this.updateScenicHeightFromScroll();
        } else {
          this.scenicCollapseProgress.set(0);
        }
      });
    });

    afterNextRender(() => {
      this.hasRenderedInitialView = true;
      if (this.viewMode() === 'day') {
        this.updateScenicHeightFromScroll();
      }
    });
  }

  protected prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  setViewMode(mode: CalendarViewMode): void {
    this.calendarService.viewMode.set(mode);
  }

  selectDate(dateKey: string): void {
    this.calendarService.selectedDate.set(dateKey);
  }

  goToToday(): void {
    this.calendarService.selectedDate.set(this.todayKey());
  }

  navigatePeriod(delta: -1 | 1): void {
    const current = this.selectedDate();
    const mode = this.viewMode();

    if (mode === 'day') {
      this.calendarService.selectedDate.set(addDaysToKey(current, delta));
      return;
    }

    if (mode === 'week') {
      this.calendarService.selectedDate.set(addDaysToKey(current, delta * 7));
      return;
    }

    // Ay modu: seçili günü hedef ayın son gününü aşmayacak şekilde taşı
    const dt = parseLocalDateKey(current);
    const targetMonthStart = new Date(dt.getFullYear(), dt.getMonth() + delta, 1);
    const maxDay = new Date(
      targetMonthStart.getFullYear(),
      targetMonthStart.getMonth() + 1,
      0,
    ).getDate();
    const clampedDay = Math.min(dt.getDate(), maxDay);
    const nextDate = new Date(
      targetMonthStart.getFullYear(),
      targetMonthStart.getMonth(),
      clampedDay,
    );
    this.calendarService.selectedDate.set(toLocalDateKey(nextDate));
  }

  openNewForDate(dateKey: string, event?: Event): void {
    event?.stopPropagation();
    this.uiDialog.openNewEvent(dateKey);
  }

  onToggleComplete(id: string, event?: Event): void {
    event?.stopPropagation();
    this.calendarService.toggleComplete(id);
  }

  onEditItem(item: CalendarItem): void {
    this.uiDialog.openEditEvent(item);
  }

  onOpenLinkedNote(noteId: string): void {
    this.uiDialog.pendingOpenNoteId.set(noteId);
    void this.router.navigate(['/notlar']);
  }

  onOpenMilestoneParent(parentId: string): void {
    const parent = this.calendarService.getItemById(parentId);
    if (parent) {
      this.uiDialog.openEditEvent(parent);
    }
  }

  onDismissMilestone(item: CalendarItem): void {
    if (item.parentItemId && item.milestoneOffset !== undefined) {
      this.calendarService.dismissMilestone(item.parentItemId, item.milestoneOffset);
      this.uiDialog.showToast('Hatırlatma görüldü olarak işaretlendi');
    }
  }

  onWeekItemClick(item: CalendarItem, event: Event): void {
    event.stopPropagation();
    if (item.isMilestoneReminder && item.parentItemId) {
      this.onOpenMilestoneParent(item.parentItemId);
    } else if (item.sourceNoteId) {
      this.onOpenLinkedNote(item.sourceNoteId);
    } else {
      this.onEditItem(item);
    }
  }

  onMoveItem(id: string, direction: 'up' | 'down'): void {
    this.calendarService.moveOrder(this.selectedDate(), id, direction);
  }

  onTrashItem(id: string): void {
    this.calendarService.moveToTrash(id);
    this.uiDialog.showToast('Plan çöp kutusuna taşındı');
  }

  protected isMovableItem(item: CalendarItem): boolean {
    return !item.sourceNoteId && !item.isMilestoneReminder && item.date === this.selectedDate();
  }

  protected isFirstMovable(item: CalendarItem): boolean {
    const ids = this.movableDayItemIds();
    return ids.length <= 1 || ids[0] === item.id;
  }

  protected isLastMovable(item: CalendarItem): boolean {
    const ids = this.movableDayItemIds();
    return ids.length <= 1 || ids[ids.length - 1] === item.id;
  }

  protected getWeatherIcon(condition: WeatherCondition): AppIconName {
    return WEATHER_ICON_MAP[condition] ?? 'cloud-sun';
  }

  protected displayTemp(weather: DailyWeather): number {
    return weather.tempCurrent ?? weather.tempMax;
  }

  protected getDayNumber(dateKey: string): number {
    return parseLocalDateKey(dateKey).getDate();
  }

  protected getWeekdayShort(dateKey: string): string {
    return getTurkishWeekdayShort(dateKey);
  }

  protected formatShortDate(dateKey: string): string {
    return formatShortDayMonth(dateKey);
  }

  protected formatLongDate(dateKey: string): string {
    return formatTurkishDateLong(dateKey);
  }

  protected isPhotoLoaded(url: string): boolean {
    return this.loadedPhotos().has(url);
  }

  protected isPhotoFailed(url: string): boolean {
    return this.failedPhotos().has(url);
  }

  protected onPhotoLoad(url: string): void {
    if (this.loadedPhotos().has(url)) return;
    const next = new Set(this.loadedPhotos());
    next.add(url);
    this.loadedPhotos.set(next);
  }

  protected onPhotoError(url: string): void {
    if (this.failedPhotos().has(url)) return;
    const next = new Set(this.failedPhotos());
    next.add(url);
    this.failedPhotos.set(next);
  }

  private updateScenicHeightFromScroll(event?: Event): void {
    const cardEl = this.scenicCard()?.nativeElement;
    if (!cardEl || typeof window === 'undefined') return;

    if (this.prefersReducedMotion()) {
      gsap.killTweensOf(cardEl);
      cardEl.style.height = '';
      cardEl.style.marginBottom = '';
      this.scenicCollapseProgress.set(0);
      return;
    }

    const baseHeight = window.innerWidth < 640 ? 340 : 380;
    const minHeight = 160;
    const shrinkRange = baseHeight - minHeight;

    let scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const target = event?.target;
    if (
      target instanceof HTMLElement &&
      this.hostRef.nativeElement &&
      target.contains(this.hostRef.nativeElement)
    ) {
      scrollTop = Math.max(scrollTop, target.scrollTop);
    }

    const progress = Math.min(1, Math.max(0, scrollTop / shrinkRange));
    const nextHeight = Math.round(baseHeight - shrinkRange * progress);
    const nextMargin = baseHeight - nextHeight;

    this.scenicCollapseProgress.set(progress);

    gsap.to(cardEl, {
      height: nextHeight,
      marginBottom: nextMargin,
      duration: 0.16,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  }
}
