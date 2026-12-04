import { TestBed } from '@angular/core/testing';
import { NotesService } from './notes.service';

describe('NotesService (Birleşik Notlar)', () => {
  let service: NotesService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotesService);
  });

  it('not oluşturup kaydet butonu olmadan anında günceller, sabitler ve arşivler', () => {
    const note = service.createNote('Rehberler', { title: 'Antrenman' });
    service.updateNote(note.id, { content: 'Pazartesi Göğüs' });
    service.togglePin(note.id);

    let updated = service.getNoteById(note.id);
    expect(updated?.content).toBe('Pazartesi Göğüs');
    expect(updated?.pinned).toBe(true);
    expect(updated?.archived).toBe(false);

    service.toggleArchive(note.id);
    updated = service.getNoteById(note.id);
    expect(updated?.archived).toBe(true);
    expect(updated?.pinned).toBe(false);
    expect(service.archivedNotes().some((n) => n.id === note.id)).toBe(true);
    expect(service.activeNotes().some((n) => n.id === note.id)).toBe(false);
  });

  it('yeni klasör oluşturur, notu o klasörde açar ve klasörü silince notları Genel klasörüne taşır', () => {
    const note = service.createNote('Fizik 2', { title: 'Optik Notları' });
    expect(service.folders()).toContain('Fizik 2');
    expect(note.folder).toBe('Fizik 2');

    service.deleteFolder('Fizik 2');
    expect(service.folders()).not.toContain('Fizik 2');
    expect(service.getNoteById(note.id)?.folder).toBe('Genel');

    service.deleteFolder('Genel');
    expect(service.folders()).toContain('Genel');
  });

  it('notu çöpe atar, geri yükler ve kalıcı siler', () => {
    const note = service.createNote('Genel', { title: 'Geçici Not' });
    service.trashNote(note.id);
    expect(service.getNoteById(note.id)).toBeUndefined();
    expect(service.trashedNotes().some((n) => n.id === note.id)).toBe(true);

    service.restoreNote(note.id);
    expect(service.getNoteById(note.id)?.title).toBe('Geçici Not');

    service.hardDeleteNote(note.id);
    expect(service.trashedNotes().some((n) => n.id === note.id)).toBe(false);
    expect(service.getNoteById(note.id)).toBeUndefined();
  });

  it('eski genel ve güncel not anahtarlarını yeni birleşik yapıya kayıpsız taşır', () => {
    localStorage.clear();
    localStorage.setItem(
      'kare_general_notes',
      JSON.stringify([
        {
          id: 'old-gen-1',
          title: 'Eski Program',
          content: 'Haftalık plan',
          checklist: [],
          pinned: true,
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ]),
    );
    localStorage.setItem(
      'kare_current_notes',
      JSON.stringify([
        {
          id: 'old-cur-1',
          title: 'Eski Ders Notu',
          folder: 'Fizik',
          content: 'Mekanik',
          checklist: [],
          images: [],
          createdAt: '2026-12-02T10:00:00.000Z',
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
      ]),
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const migratedService = TestBed.inject(NotesService);

    expect(migratedService.activeNotes().some((n) => n.title === 'Eski Program' && n.pinned)).toBe(true);
    expect(migratedService.activeNotes().some((n) => n.title === 'Eski Ders Notu' && n.folder === 'Fizik')).toBe(
      true,
    );
    expect(migratedService.folders()).toContain('Fizik');
  });
});
