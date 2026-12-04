import { CommonModule } from '@angular/common';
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
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import gsap from 'gsap';
import {
  Note,
  NoteAccentTag,
  NoteChecklistItem,
  NoteImage,
} from '../../core/models/note.model';
import { ImageCompressionService } from '../../core/services/image-compression.service';
import { NotesService } from '../../core/services/notes.service';
import { UiDialogService } from '../../core/services/ui-dialog.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import {
  addDaysToKey,
  formatRelativeUpdatedAt,
  formatShortDayMonth,
  toLocalDateKey,
  turkishNormalize,
} from '../../shared/utils/date.utils';
import { attachDialogLightDismissFallback } from '../../shared/utils/dialog.utils';

export type LinkedDateLabel = 'Sınav' | 'Ödev' | 'Teslim' | 'Hatırlatma';

interface AccentOption {
  tag: NoteAccentTag;
  label: string;
  dotClass: string;
}

const ACCENT_OPTIONS: readonly AccentOption[] = [
  { tag: 'slate', label: 'Gri', dotClass: 'bg-slate-400 dark:bg-slate-500' },
  { tag: 'blue', label: 'Mavi', dotClass: 'bg-blue-500' },
  { tag: 'emerald', label: 'Yeşil', dotClass: 'bg-emerald-500' },
  { tag: 'amber', label: 'Sarı', dotClass: 'bg-amber-500' },
];

const ACCENT_DOT_MAP: Record<NoteAccentTag, string> = {
  slate: 'bg-slate-400 dark:bg-slate-500',
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
};

const RESERVED_FILTERS = new Set(['Tümü', 'Sabitlenenler', 'Arşiv']);

@Component({
  selector: 'app-notes-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './notes-page.component.html',
  styleUrl: './notes-page.component.css',
  host: {
    '(document:keydown.escape)': 'onEscapeKey($event)',
  },
})
export class NotesPageComponent {
  protected readonly notesService = inject(NotesService);
  private readonly imageCompressionService = inject(ImageCompressionService);
  private readonly uiDialog = inject(UiDialogService);
  private readonly destroyRef = inject(DestroyRef);

  /** Aktif filtre: 'Tümü' | 'Sabitlenenler' | klasör adı | 'Arşiv' */
  readonly activeFilter = signal<string>('Tümü');

  readonly searchQuery = signal<string>('');
  readonly selectedNoteId = signal<string | null>(null);
  readonly addingFolder = signal<boolean>(false);
  newFolderName = '';

  readonly confirmingTrash = signal<boolean>(false);
  readonly datePanelOpen = signal<boolean>(false);
  readonly isCompressing = signal<boolean>(false);
  readonly lightboxIndex = signal<number | null>(null);

  private isClosingEditor = false;
  private cleanupLightboxDismiss: (() => void) | null = null;

  protected readonly accentOptions = ACCENT_OPTIONS;
  protected readonly linkedLabelOptions: readonly LinkedDateLabel[] = [
    'Sınav',
    'Ödev',
    'Teslim',
    'Hatırlatma',
  ];

  private readonly gridView = viewChild<ElementRef<HTMLElement>>('gridView');
  private readonly editorView = viewChild<ElementRef<HTMLElement>>('editorView');
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
  private readonly lightboxDialog = viewChild<ElementRef<HTMLDialogElement>>('lightboxDialog');
  private readonly newFolderInput = viewChild<ElementRef<HTMLInputElement>>('newFolderInput');
  private readonly checklistInputs = viewChildren<ElementRef<HTMLInputElement>>('checklistInput');

  protected readonly formatShortDayMonth = formatShortDayMonth;
  protected readonly formatRelativeUpdatedAt = formatRelativeUpdatedAt;

  protected readonly isSearching = computed(() => turkishNormalize(this.searchQuery()).length > 0);

  protected readonly showSplitAllView = computed(
    () => this.activeFilter() === 'Tümü' && !this.isSearching(),
  );

  protected readonly baseFilteredNotes = computed<Note[]>(() => {
    const filter = this.activeFilter();
    if (filter === 'Arşiv') {
      return this.notesService.archivedNotes();
    }
    const active = this.notesService.activeNotes();
    if (filter === 'Tümü') {
      return active;
    }
    if (filter === 'Sabitlenenler') {
      return active.filter((n) => n.pinned);
    }
    return active.filter((n) => n.folder === filter);
  });

  protected readonly filteredNotes = computed<Note[]>(() => {
    const notes = this.baseFilteredNotes();
    const query = turkishNormalize(this.searchQuery());
    if (!query) return notes;

    return notes.filter((note) => {
      if (turkishNormalize(note.title).includes(query)) return true;
      if (turkishNormalize(note.content).includes(query)) return true;
      if (turkishNormalize(note.folder).includes(query)) return true;
      if (note.linkedLabel && turkishNormalize(note.linkedLabel).includes(query)) return true;
      return note.checklist.some((item) => turkishNormalize(item.text).includes(query));
    });
  });

  protected readonly pinnedNotes = computed<Note[]>(() =>
    this.filteredNotes().filter((n) => n.pinned),
  );

  protected readonly unpinnedNotes = computed<Note[]>(() =>
    this.filteredNotes().filter((n) => !n.pinned),
  );

  protected readonly selectedNote = computed<Note | null>(() => {
    const id = this.selectedNoteId();
    if (!id) return null;
    return this.notesService.getNoteById(id) ?? null;
  });

  protected readonly activeLightboxImage = computed<NoteImage | null>(() => {
    const note = this.selectedNote();
    const idx = this.lightboxIndex();
    if (!note || idx === null) return null;
    return note.images[idx] ?? null;
  });

  constructor() {
    effect(() => {
      const pendingId = this.uiDialog.pendingOpenNoteId();
      if (!pendingId) return;

      untracked(() => {
        const currentId = this.selectedNoteId();
        if (currentId && currentId !== pendingId) {
          this.discardDraftIfEmpty(currentId);
        }
        const target = this.notesService.getNoteById(pendingId);
        this.uiDialog.pendingOpenNoteId.set(null);
        if (target) {
          if (target.archived) {
            this.activeFilter.set('Arşiv');
          }
          this.openNote(target.id);
        }
      });
    });

    afterNextRender(() => {
      this.animateGridCards();
    });

    this.destroyRef.onDestroy(() => {
      this.cleanupLightboxDismiss?.();
      this.cleanupLightboxDismiss = null;
    });
  }

  getAccentDotClass(tag?: NoteAccentTag): string {
    return ACCENT_DOT_MAP[tag ?? 'slate'];
  }

  selectFilter(filter: string): void {
    this.activeFilter.set(filter);
  }

  startAddFolder(): void {
    this.addingFolder.set(true);
    this.newFolderName = '';
    this.scheduleAfterRender(() => {
      this.newFolderInput()?.nativeElement.focus();
    });
  }

  cancelAddFolder(): void {
    this.addingFolder.set(false);
    this.newFolderName = '';
  }

  onFolderInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelAddFolder();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      this.submitNewFolder();
    }
  }

  submitNewFolder(): void {
    const trimmed = this.newFolderName.trim();
    if (!trimmed || RESERVED_FILTERS.has(trimmed)) {
      this.cancelAddFolder();
      return;
    }
    this.notesService.ensureFolder(trimmed);
    const matched =
      this.notesService
        .folders()
        .find((f) => f.toLocaleLowerCase('tr') === trimmed.toLocaleLowerCase('tr')) ?? trimmed;
    this.activeFilter.set(matched);
    this.addingFolder.set(false);
    this.newFolderName = '';
  }

  deleteFolder(folder: string, event: Event): void {
    event.stopPropagation();
    if (folder === 'Genel') return;
    this.notesService.deleteFolder(folder);
    if (this.activeFilter() === folder) {
      this.activeFilter.set('Tümü');
    }
    this.uiDialog.showToast('Klasör kaldırıldı');
  }

  createNewNote(): void {
    const filter = this.activeFilter();
    const targetFolder = RESERVED_FILTERS.has(filter) ? 'Genel' : filter;
    const isPinned = filter === 'Sabitlenenler';

    if (filter === 'Arşiv') {
      this.activeFilter.set('Tümü');
    }

    const created = this.notesService.createNote(targetFolder, { pinned: isPinned });
    this.openNote(created.id, true);
  }

  openNote(id: string, focusTitle = false): void {
    this.isClosingEditor = false;
    this.selectedNoteId.set(id);
    this.confirmingTrash.set(false);
    this.datePanelOpen.set(false);
    this.lightboxIndex.set(null);

    this.scheduleAfterRender(() => {
      const el = this.editorView()?.nativeElement;
      if (el && !this.prefersReducedMotion()) {
        gsap.killTweensOf(el);
        gsap.fromTo(
          el,
          { opacity: 0, scale: 0.97, y: 10 },
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.28,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      }
      if (focusTitle) {
        this.titleInput()?.nativeElement.focus();
      }
    });
  }

  closeEditor(discardIfEmpty = true): void {
    const id = this.selectedNoteId();
    if (!id || this.isClosingEditor) return;

    this.closeLightbox();

    const finalize = () => {
      this.isClosingEditor = false;
      this.confirmingTrash.set(false);
      this.datePanelOpen.set(false);
      if (discardIfEmpty) {
        this.discardDraftIfEmpty(id);
      }
      this.selectedNoteId.set(null);

      this.scheduleAfterRender(() => {
        const gridEl = this.gridView()?.nativeElement;
        if (gridEl && !this.prefersReducedMotion()) {
          gsap.fromTo(
            gridEl,
            { opacity: 0, y: 6 },
            {
              opacity: 1,
              y: 0,
              duration: 0.22,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            },
          );
        }
      });
    };

    const el = this.editorView()?.nativeElement;
    if (el && !this.prefersReducedMotion()) {
      this.isClosingEditor = true;
      gsap.killTweensOf(el);
      gsap.to(el, {
        opacity: 0,
        scale: 0.975,
        y: 6,
        duration: 0.16,
        ease: 'power2.in',
        onComplete: finalize,
      });
      return;
    }

    finalize();
  }

  onEscapeKey(event: Event): void {
    if (!this.selectedNoteId()) return;
    if (
      this.lightboxIndex() !== null ||
      this.uiDialog.searchOpen() ||
      this.uiDialog.trashOpen() ||
      this.uiDialog.eventModalState()
    ) {
      return;
    }
    event.preventDefault();
    if (this.confirmingTrash()) {
      this.confirmingTrash.set(false);
      return;
    }
    if (this.datePanelOpen()) {
      this.datePanelOpen.set(false);
      return;
    }
    this.closeEditor();
  }

  onTitleChange(noteId: string, title: string): void {
    this.notesService.updateNote(noteId, { title });
  }

  onContentChange(noteId: string, content: string): void {
    this.notesService.updateNote(noteId, { content });
  }

  onFolderChange(noteId: string, folder: string): void {
    this.notesService.updateNote(noteId, { folder });
  }

  onAccentChange(noteId: string, accentTag: NoteAccentTag): void {
    this.notesService.updateNote(noteId, { accentTag });
  }

  togglePin(noteId: string): void {
    const existing = this.notesService.getNoteById(noteId);
    if (!existing) return;
    const willPin = !existing.pinned;
    this.notesService.togglePin(noteId);
    if (willPin && this.activeFilter() === 'Arşiv') {
      this.activeFilter.set('Tümü');
    }
  }

  toggleArchive(noteId: string): void {
    const existing = this.notesService.getNoteById(noteId);
    if (!existing) return;
    const nextArchived = !existing.archived;
    this.notesService.toggleArchive(noteId);
    this.uiDialog.showToast(
      nextArchived ? 'Not arşive taşındı' : 'Not arşivden çıkarıldı',
    );
    if (!nextArchived && this.activeFilter() === 'Arşiv') {
      this.activeFilter.set('Tümü');
    }
    this.closeEditor(false);
  }

  trashNote(noteId: string): void {
    this.closeLightbox();
    this.confirmingTrash.set(false);
    this.datePanelOpen.set(false);
    this.notesService.trashNote(noteId);
    this.selectedNoteId.set(null);
    this.uiDialog.showToast('Not çöp kutusuna taşındı');
    this.scheduleAfterRender(() => {
      const gridEl = this.gridView()?.nativeElement;
      if (gridEl && !this.prefersReducedMotion()) {
        gsap.fromTo(
          gridEl,
          { opacity: 0, y: 6 },
          {
            opacity: 1,
            y: 0,
            duration: 0.22,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          },
        );
      }
    });
  }

  toggleDatePanel(): void {
    this.datePanelOpen.update((open) => !open);
  }

  onLinkedDateChange(noteId: string, dateValue: string): void {
    const cleaned = dateValue.trim();
    if (!cleaned) {
      this.unlinkDate(noteId);
      return;
    }
    const existing = this.notesService.getNoteById(noteId);
    const label = existing?.linkedLabel ?? 'Sınav';
    this.notesService.updateNote(noteId, {
      linkedDate: cleaned,
      linkedLabel: label,
    });
  }

  setQuickLinkedDate(noteId: string, offsetDays: number): void {
    const targetKey = addDaysToKey(toLocalDateKey(), offsetDays);
    const existing = this.notesService.getNoteById(noteId);
    this.notesService.updateNote(noteId, {
      linkedDate: targetKey,
      linkedLabel: existing?.linkedLabel ?? 'Sınav',
    });
  }

  onLinkedLabelSelect(noteId: string, label: LinkedDateLabel): void {
    const existing = this.notesService.getNoteById(noteId);
    const linkedDate = existing?.linkedDate || toLocalDateKey();
    this.notesService.updateNote(noteId, {
      linkedDate,
      linkedLabel: label,
    });
  }

  unlinkDate(noteId: string): void {
    this.notesService.updateNote(noteId, {
      linkedDate: undefined,
      linkedLabel: undefined,
    });
    this.uiDialog.showToast('Takvim bağlantısı kaldırıldı');
  }

  addChecklistItem(noteId: string, insertAfterIndex?: number): void {
    const note = this.notesService.getNoteById(noteId);
    if (!note) return;

    const newItem: NoteChecklistItem = {
      id: crypto.randomUUID(),
      text: '',
      checked: false,
    };

    const nextList = [...note.checklist];
    const targetIndex =
      insertAfterIndex !== undefined ? insertAfterIndex + 1 : nextList.length;
    nextList.splice(targetIndex, 0, newItem);

    this.notesService.updateNote(noteId, { checklist: nextList });

    this.scheduleAfterRender(() => {
      const target = this.checklistInputs().find(
        (ref) => ref.nativeElement.getAttribute('data-checklist-id') === newItem.id,
      );
      target?.nativeElement.focus();
    });
  }

  toggleChecklistItem(noteId: string, itemId: string): void {
    const note = this.notesService.getNoteById(noteId);
    if (!note) return;

    const nextList = note.checklist.map((item) =>
      item.id === itemId ? { ...item, checked: !item.checked } : item,
    );
    this.notesService.updateNote(noteId, { checklist: nextList });
  }

  updateChecklistText(noteId: string, itemId: string, text: string): void {
    const note = this.notesService.getNoteById(noteId);
    if (!note) return;

    const nextList = note.checklist.map((item) =>
      item.id === itemId ? { ...item, text } : item,
    );
    this.notesService.updateNote(noteId, { checklist: nextList });
  }

  removeChecklistItem(noteId: string, itemId: string): void {
    const note = this.notesService.getNoteById(noteId);
    if (!note) return;

    const nextList = note.checklist.filter((item) => item.id !== itemId);
    this.notesService.updateNote(noteId, { checklist: nextList });
  }

  onChecklistKeydown(event: KeyboardEvent, noteId: string, index: number): void {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (event.isComposing || event.keyCode === 229) {
      return;
    }
    this.addChecklistItem(noteId, index);
  }

  async onFilesSelected(event: Event, noteId: string): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const files = input?.files ? Array.from(input.files) : [];
    if (files.length === 0) return;

    this.isCompressing.set(true);
    let addedCount = 0;

    try {
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await this.imageCompressionService.compressImageFile(file);
        this.notesService.addImageToNote(noteId, compressed);
        addedCount += 1;
      }

      if (addedCount === 1) {
        this.uiDialog.showToast('Fotoğraf sıkıştırılıp eklendi');
      } else if (addedCount > 1) {
        this.uiDialog.showToast(`${addedCount} fotoğraf sıkıştırılıp eklendi`);
      }
    } catch {
      this.uiDialog.showToast('Fotoğraf sıkıştırılırken bir sorun oluştu');
    } finally {
      this.isCompressing.set(false);
      if (input) {
        input.value = '';
      }
    }
  }

  removeImage(noteId: string, imageId: string, event: Event): void {
    event.stopPropagation();
    this.notesService.removeImageFromNote(noteId, imageId);
    this.uiDialog.showToast('Fotoğraf kaldırıldı');
  }

  openLightbox(index: number): void {
    this.lightboxIndex.set(index);
    this.scheduleAfterRender(() => {
      const dialog = this.lightboxDialog()?.nativeElement;
      if (!dialog) return;
      this.cleanupLightboxDismiss?.();
      this.cleanupLightboxDismiss = attachDialogLightDismissFallback(dialog);
      if (!dialog.open) {
        dialog.showModal();
      }
    });
  }

  closeLightbox(): void {
    const dialog = this.lightboxDialog()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    }
    this.lightboxIndex.set(null);
  }

  onLightboxClose(): void {
    this.cleanupLightboxDismiss?.();
    this.cleanupLightboxDismiss = null;
    this.lightboxIndex.set(null);
  }

  stepLightbox(delta: number, total: number): void {
    const current = this.lightboxIndex();
    if (current === null || total <= 1) return;
    const next = (current + delta + total) % total;
    this.lightboxIndex.set(next);
  }

  protected charCount(note: Note): number {
    return note.content.length;
  }

  protected completedCount(note: Note): number {
    return note.checklist.filter((item) => item.checked).length;
  }

  protected formatSizeKb(bytes: number): string {
    const kb = Math.max(1, Math.round(bytes / 1024));
    return `${kb} KB`;
  }

  private discardDraftIfEmpty(noteId: string): void {
    const note = this.notesService.getNoteById(noteId);
    if (!note) return;

    const hasTitle = note.title.trim().length > 0;
    const hasContent = note.content.trim().length > 0;
    const hasChecklist = note.checklist.some(
      (item) => item.text.trim().length > 0 || item.checked,
    );
    const hasImages = note.images.length > 0;
    const hasLinkedDate = Boolean(note.linkedDate);

    if (!hasTitle && !hasContent && !hasChecklist && !hasImages && !hasLinkedDate) {
      this.notesService.hardDeleteNote(noteId);
    }
  }

  private animateGridCards(): void {
    const gridEl = this.gridView()?.nativeElement;
    if (!gridEl || this.prefersReducedMotion()) return;
    const cards = gridEl.querySelectorAll<HTMLElement>('.note-card');
    if (cards.length === 0) return;

    gsap.fromTo(
      cards,
      { opacity: 0, y: 8 },
      {
        opacity: 1,
        y: 0,
        duration: 0.24,
        stagger: 0.025,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      },
    );
  }

  private scheduleAfterRender(fn: () => void): void {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => fn());
    } else {
      setTimeout(fn, 0);
    }
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
