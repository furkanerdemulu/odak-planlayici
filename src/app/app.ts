import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { BRAND_CONFIG } from './core/config/brand.config';
import { CalendarService } from './core/services/calendar.service';
import { NotesService } from './core/services/notes.service';
import { ThemeService } from './core/services/theme.service';
import { UiDialogService } from './core/services/ui-dialog.service';
import { NotesPageComponent } from './features/notes/notes-page.component';
import { EventModalComponent } from './shared/components/event-modal/event-modal.component';
import { AppIconName, IconComponent } from './shared/components/icon/icon.component';
import { SearchDialogComponent } from './shared/components/search-dialog/search-dialog.component';
import { TrashDialogComponent } from './shared/components/trash-dialog/trash-dialog.component';

interface DockTab {
  path: string;
  label: string;
  icon: AppIconName;
}

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    EventModalComponent,
    SearchDialogComponent,
    TrashDialogComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly router = inject(Router);
  protected readonly themeService = inject(ThemeService);
  protected readonly uiDialog = inject(UiDialogService);
  private readonly calendarService = inject(CalendarService);
  private readonly notesService = inject(NotesService);

  protected readonly brand = BRAND_CONFIG;
  protected readonly currentUrl = signal<string>('/takvim');
  private activeComponentRef: unknown = null;

  protected readonly dockTabs: readonly DockTab[] = [
    { path: '/takvim', label: 'Takvim', icon: 'calendar' },
    { path: '/notlar', label: 'Notlar', icon: 'file-text' },
    { path: '/gorevler', label: 'Görevler', icon: 'list-checks' },
  ];

  protected readonly totalTrashedCount = computed(
    () =>
      this.calendarService.trashedItems().length +
      this.notesService.trashedNotes().length,
  );

  constructor() {
    this.router.events
      .pipe(filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd))
      .subscribe((ev) => {
        this.currentUrl.set(ev.urlAfterRedirects || ev.url);
      });
  }

  protected onRouteActivate(instance: unknown): void {
    this.activeComponentRef = instance;
  }

  protected handlePrimaryFab(): void {
    const url = this.currentUrl();
    if (url.startsWith('/notlar')) {
      const filterName =
        this.activeComponentRef instanceof NotesPageComponent
          ? this.activeComponentRef.activeFilter()
          : 'Genel';
      const note = this.notesService.createNote(filterName, {
        pinned: filterName === 'Sabitlenenler',
      });
      this.uiDialog.pendingOpenNoteId.set(note.id);
      return;
    }

    if (url.startsWith('/gorevler')) {
      this.uiDialog.openNewEvent({
        defaultType: 'countdown',
        allowUnscheduled: true,
      });
      return;
    }

    this.uiDialog.openNewEvent({
      date: this.calendarService.selectedDate(),
    });
  }

  protected getFabAriaLabel(): string {
    const url = this.currentUrl();
    if (url.startsWith('/notlar')) return 'Yeni not oluştur';
    if (url.startsWith('/gorevler')) return 'Yeni görev veya geri sayım ekle';
    return 'Yeni etkinlik veya görev ekle';
  }

  @HostListener('window:keydown', ['$event'])
  protected onGlobalKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.uiDialog.openSearch();
    }
  }
}
