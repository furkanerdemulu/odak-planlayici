import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Note,
  NoteAccentTag,
  NoteImage,
} from '../models/note.model';
import { StorageService } from './storage.service';

const NOTES_KEY = 'kare_notes_v2';
const FOLDERS_KEY = 'kare_note_folders_v2';
const LEGACY_GENERAL_KEY = 'kare_general_notes';
const LEGACY_CURRENT_KEY = 'kare_current_notes';
const LEGACY_FOLDERS_KEY = 'kare_note_folders';
const DEFAULT_FOLDERS = ['Genel', 'Kişisel'];
const LEGACY_DEMO_FOLDERS = new Set(['Rehberler', 'Analiz 3', 'Sınav Tarihleri', 'Ödevler']);

@Injectable({ providedIn: 'root' })
export class NotesService {
  private readonly storage = inject(StorageService);

  private readonly _notes = signal<Note[]>([]);
  private readonly _folders = signal<string[]>([...DEFAULT_FOLDERS]);

  /** Aktif (çöpte ve arşivde olmayan) notlar; sabitlenenler üstte, ardından en son güncellenen. */
  readonly activeNotes = computed(() =>
    this._notes()
      .filter((n) => !n.isTrashed && !n.archived)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }),
  );

  /** Arşivlenmiş notlar (çöpte değil, en son güncellenen üstte). */
  readonly archivedNotes = computed(() =>
    this._notes()
      .filter((n) => !n.isTrashed && n.archived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  /** Çöpte olmayan tüm notlar (arama vb. için). */
  readonly allNonTrashedNotes = computed(() =>
    this._notes()
      .filter((n) => !n.isTrashed)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  /** Çöp kutusundaki notlar. */
  readonly trashedNotes = computed(() =>
    this._notes()
      .filter((n) => n.isTrashed)
      .sort((a, b) => (b.trashedAt ?? '').localeCompare(a.trashedAt ?? '')),
  );

  readonly folders = this._folders.asReadonly();

  constructor() {
    this.loadFromStorage();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === NOTES_KEY || e.key === FOLDERS_KEY) {
          this.loadFromStorage();
        }
      });
    }
  }

  private loadFromStorage(): void {
    // Notları yükle / eski sürümden kayıpsız taşı
    let loadedNotes: Note[] = [];
    if (!this.storage.hasKey(NOTES_KEY)) {
      const hasLegacyGeneral = this.storage.hasKey(LEGACY_GENERAL_KEY);
      const hasLegacyCurrent = this.storage.hasKey(LEGACY_CURRENT_KEY);

      if (hasLegacyGeneral || hasLegacyCurrent) {
        loadedNotes = this.migrateLegacyNotes();
      } else {
        loadedNotes = this.createInitialSeeds();
      }
      this.storage.set(NOTES_KEY, loadedNotes);
    } else {
      loadedNotes = this.storage.get<Note[]>(NOTES_KEY, []);
    }

    // Önceden kalmış kişisel/ders demo tohumlarını temizle (kullanıcının kendi notları korunur)
    const cleanedNotes = loadedNotes.filter((n) => !n.id.startsWith('seed-'));
    if (cleanedNotes.length !== loadedNotes.length) {
      this.storage.set(NOTES_KEY, cleanedNotes);
    }
    this._notes.set(cleanedNotes);

    // Klasörleri yükle / sadeleştir
    let loadedFolders: string[];
    if (!this.storage.hasKey(FOLDERS_KEY)) {
      const legacyFolders = this.storage.hasKey(LEGACY_FOLDERS_KEY)
        ? this.storage.get<string[]>(LEGACY_FOLDERS_KEY, [])
        : [];
      loadedFolders = Array.from(new Set([...DEFAULT_FOLDERS, ...legacyFolders]));
    } else {
      loadedFolders = this.storage.get<string[]>(FOLDERS_KEY, [...DEFAULT_FOLDERS]);
    }

    const usedFolders = new Set(cleanedNotes.filter((n) => !n.isTrashed).map((n) => n.folder));
    const cleanedFolders = loadedFolders.filter(
      (f) => !LEGACY_DEMO_FOLDERS.has(f) || usedFolders.has(f),
    );
    if (!cleanedFolders.includes('Genel')) {
      cleanedFolders.unshift('Genel');
    }

    this._folders.set(cleanedFolders);
    if (
      !this.storage.hasKey(FOLDERS_KEY) ||
      cleanedFolders.length !== loadedFolders.length
    ) {
      this.storage.set(FOLDERS_KEY, cleanedFolders);
    }
  }

  private migrateLegacyNotes(): Note[] {
    const legacyGeneral = this.storage.get<any[]>(LEGACY_GENERAL_KEY, []);
    const legacyCurrent = this.storage.get<any[]>(LEGACY_CURRENT_KEY, []);

    const convertedGeneral: Note[] = legacyGeneral.map((g) => ({
      id: g.id,
      title: g.title ?? '',
      folder: 'Rehberler',
      content: g.content ?? '',
      checklist: Array.isArray(g.checklist) ? g.checklist : [],
      images: [],
      pinned: Boolean(g.pinned),
      archived: false,
      accentTag: (g.accentTag as NoteAccentTag) ?? 'slate',
      createdAt: g.createdAt ?? new Date().toISOString(),
      updatedAt: g.updatedAt ?? new Date().toISOString(),
      isTrashed: Boolean(g.isTrashed),
      trashedAt: g.trashedAt,
    }));

    const convertedCurrent: Note[] = legacyCurrent.map((c) => {
      if (c.folder) this.ensureFolder(c.folder);
      return {
        id: c.id,
        title: c.title ?? '',
        folder: c.folder || 'Genel',
        content: c.content ?? '',
        checklist: Array.isArray(c.checklist) ? c.checklist : [],
        images: Array.isArray(c.images) ? c.images : [],
        pinned: false,
        archived: false,
        accentTag: 'slate',
        linkedDate: c.linkedDate,
        linkedLabel: c.linkedLabel,
        createdAt: c.createdAt ?? new Date().toISOString(),
        updatedAt: c.updatedAt ?? new Date().toISOString(),
        isTrashed: Boolean(c.isTrashed),
        trashedAt: c.trashedAt,
      };
    });

    return [...convertedGeneral, ...convertedCurrent];
  }

  createNote(folder = 'Genel', initial?: Partial<Note>): Note {
    const now = new Date().toISOString();
    const targetFolder =
      folder === 'Tümü' || folder === 'Sabitlenenler' || folder === 'Arşiv' ? 'Genel' : folder;
    this.ensureFolder(targetFolder);

    const note: Note = {
      id: crypto.randomUUID(),
      title: initial?.title ?? '',
      folder: targetFolder,
      content: initial?.content ?? '',
      checklist: initial?.checklist ?? [],
      images: initial?.images ?? [],
      pinned: initial?.pinned ?? false,
      archived: initial?.archived ?? false,
      accentTag: initial?.accentTag ?? 'slate',
      linkedDate: initial?.linkedDate,
      linkedLabel: initial?.linkedLabel,
      createdAt: now,
      updatedAt: now,
      isTrashed: false,
    };

    const next = [note, ...this._notes()];
    this._notes.set(next);
    this.storage.set(NOTES_KEY, next);
    return note;
  }

  updateNote(
    id: string,
    patch: Partial<
      Pick<
        Note,
        | 'title'
        | 'folder'
        | 'content'
        | 'checklist'
        | 'images'
        | 'pinned'
        | 'archived'
        | 'accentTag'
        | 'linkedDate'
        | 'linkedLabel'
      >
    >,
  ): void {
    if (patch.folder) {
      this.ensureFolder(patch.folder);
    }
    const now = new Date().toISOString();
    const next = this._notes().map((n) => (n.id === id ? { ...n, ...patch, updatedAt: now } : n));
    this._notes.set(next);
    this.storage.set(NOTES_KEY, next);
  }

  togglePin(id: string): void {
    const note = this.getNoteById(id);
    if (!note) return;
    this.updateNote(id, { pinned: !note.pinned, archived: false });
  }

  toggleArchive(id: string): void {
    const note = this.getNoteById(id);
    if (!note) return;
    const nextArchived = !note.archived;
    this.updateNote(id, {
      archived: nextArchived,
      pinned: nextArchived ? false : note.pinned,
    });
  }

  addImageToNote(id: string, image: NoteImage): void {
    const note = this.getNoteById(id);
    if (!note) return;
    this.updateNote(id, { images: [...note.images, image] });
  }

  removeImageFromNote(noteId: string, imageId: string): void {
    const note = this.getNoteById(noteId);
    if (!note) return;
    this.updateNote(noteId, {
      images: note.images.filter((img) => img.id !== imageId),
    });
  }

  getNoteById(id: string): Note | undefined {
    return this._notes().find((n) => n.id === id && !n.isTrashed);
  }

  trashNote(id: string): void {
    const now = new Date().toISOString();
    const next = this._notes().map((n) =>
      n.id === id ? { ...n, isTrashed: true, trashedAt: now } : n,
    );
    this._notes.set(next);
    this.storage.set(NOTES_KEY, next);
  }

  restoreNote(id: string): void {
    const next = this._notes().map((n) =>
      n.id === id ? { ...n, isTrashed: false, trashedAt: undefined } : n,
    );
    this._notes.set(next);
    this.storage.set(NOTES_KEY, next);
  }

  hardDeleteNote(id: string): void {
    const next = this._notes().filter((n) => n.id !== id);
    this._notes.set(next);
    this.storage.set(NOTES_KEY, next);
  }

  emptyNotesTrash(): void {
    const next = this._notes().filter((n) => !n.isTrashed);
    this._notes.set(next);
    this.storage.set(NOTES_KEY, next);
  }

  ensureFolder(name: string): void {
    const trimmed = name.trim();
    if (
      !trimmed ||
      trimmed === 'Tümü' ||
      trimmed === 'Sabitlenenler' ||
      trimmed === 'Arşiv'
    ) {
      return;
    }
    const exists = this._folders().some(
      (f) => f.toLocaleLowerCase('tr') === trimmed.toLocaleLowerCase('tr'),
    );
    if (!exists) {
      const next = [...this._folders(), trimmed];
      this._folders.set(next);
      this.storage.set(FOLDERS_KEY, next);
    }
  }

  deleteFolder(folderName: string): void {
    const trimmed = folderName.trim();
    if (!trimmed || trimmed === 'Genel') return;

    const nextFolders = this._folders().filter((f) => f !== trimmed);
    if (!nextFolders.includes('Genel')) {
      nextFolders.unshift('Genel');
    }
    this._folders.set(nextFolders);
    this.storage.set(FOLDERS_KEY, nextFolders);

    const hasNotesInFolder = this._notes().some((n) => n.folder === trimmed);
    if (hasNotesInFolder) {
      const nextNotes = this._notes().map((n) =>
        n.folder === trimmed ? { ...n, folder: 'Genel' } : n,
      );
      this._notes.set(nextNotes);
      this.storage.set(NOTES_KEY, nextNotes);
    }
  }

  private createInitialSeeds(): Note[] {
    return [];
  }
}
