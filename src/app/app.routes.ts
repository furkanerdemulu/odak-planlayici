import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'takvim' },
  {
    path: 'takvim',
    title: 'Takvim — Kare',
    loadComponent: () =>
      import('./features/calendar/calendar-page.component').then((m) => m.CalendarPageComponent),
  },
  {
    path: 'notlar',
    title: 'Notlar — Kare',
    loadComponent: () =>
      import('./features/notes/notes-page.component').then((m) => m.NotesPageComponent),
  },
  {
    path: 'gorevler',
    title: 'Görevler — Kare',
    loadComponent: () =>
      import('./features/tasks/tasks-page.component').then((m) => m.TasksPageComponent),
  },
  { path: 'genel-notlar', redirectTo: 'notlar', pathMatch: 'full' },
  { path: 'guncel-notlar', redirectTo: 'notlar', pathMatch: 'full' },
  { path: '**', redirectTo: 'takvim' },
];
