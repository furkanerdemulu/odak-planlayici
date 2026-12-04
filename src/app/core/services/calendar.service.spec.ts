import { TestBed } from '@angular/core/testing';
import { CalendarService } from './calendar.service';
import { NotesService } from './notes.service';
import { addDaysToKey, toLocalDateKey } from '../../shared/utils/date.utils';

describe('CalendarService', () => {
  let calendarService: CalendarService;
  let notesService: NotesService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    notesService = TestBed.inject(NotesService);
    calendarService = TestBed.inject(CalendarService);
  });

  it('saatli ve saatsiz görevleri aynı gün içinde sıralar ve yer değiştirmeye izin verir', () => {
    const targetDate = '2026-12-20';
    const first = calendarService.addItem({
      title: 'Berber randevusu',
      description: '',
      date: targetDate,
      allDay: true,
      type: 'event',
      repeat: 'none',
    });
    const second = calendarService.addItem({
      title: 'Analiz ödevi',
      description: '',
      date: targetDate,
      allDay: true,
      type: 'event',
      repeat: 'none',
    });

    calendarService.moveOrder(targetDate, second.id, 'up');
    const dayItems = calendarService.getItemsForDate(targetDate);
    expect(dayItems[0].id).toBe(second.id);
    expect(dayItems[1].id).toBe(first.id);
  });

  it('nota bağlanan sınav tarihini takvimde otomatik gösterir', () => {
    const examDate = '2026-12-25';
    notesService.createNote('Analiz 3', {
      title: 'Analiz 3 Finali',
      linkedDate: examDate,
      linkedLabel: 'Sınav',
    });

    const dayItems = calendarService.getItemsForDate(examDate);
    expect(dayItems.some((item) => item.title === 'Analiz 3 Finali' && item.sourceNoteLabel === 'Sınav')).toBe(
      true,
    );
  });

  it('uzun vadeli görevler için seçili ara günlerde hatırlatma kartı çıkarır ve Gördüm asıl hedefi silmez', () => {
    const today = toLocalDateKey();
    const targetDate = addDaysToKey(today, 40);
    const thirtyDaysBefore = addDaysToKey(targetDate, -30);
    const sevenDaysBefore = addDaysToKey(targetDate, -7);

    const exam = calendarService.addItem({
      title: 'Ehliyet Test Sınavı',
      description: '',
      date: targetDate,
      allDay: true,
      type: 'countdown',
      repeat: 'none',
      milestoneDays: [30, 7, 1],
    });

    const day30Items = calendarService.getItemsForDate(thirtyDaysBefore);
    const reminder30 = day30Items.find((i) => i.isMilestoneReminder && i.parentItemId === exam.id);
    expect(reminder30).toBeTruthy();
    expect(reminder30?.milestoneLabel).toBe('1 ay kaldı');

    calendarService.dismissMilestone(exam.id, 30);

    // 30 gün önceki ara hatırlatma kapandı ama 7 gün önceki hatırlatma ve asıl tarih hâlâ duruyor
    expect(
      calendarService.getItemsForDate(thirtyDaysBefore).some((i) => i.parentItemId === exam.id),
    ).toBe(false);
    expect(
      calendarService.getItemsForDate(sevenDaysBefore).some((i) => i.parentItemId === exam.id),
    ).toBe(true);
    expect(calendarService.getItemsForDate(targetDate).some((i) => i.id === exam.id)).toBe(true);
  });

  it('tarihsiz görevleri takvim günlerine koymadan unscheduledTasks içinde listeler', () => {
    const item = calendarService.addItem({
      title: 'Kışlık mont al',
      description: '',
      date: '',
      allDay: true,
      type: 'event',
      repeat: 'none',
    });

    expect(calendarService.unscheduledTasks().some((t) => t.id === item.id)).toBe(true);
    expect(calendarService.getItemsForDate(toLocalDateKey()).some((t) => t.id === item.id)).toBe(false);
  });

  it('yumuşak silme ve çöp kutusundan geri yükleme çalışır', () => {
    const created = calendarService.addItem({
      title: 'Silinecek görev',
      description: '',
      date: '2026-12-22',
      allDay: true,
      type: 'event',
      repeat: 'none',
    });

    calendarService.moveToTrash(created.id);
    expect(calendarService.getItemsForDate('2026-12-22').some((i) => i.id === created.id)).toBe(false);
    expect(calendarService.trashedItems().some((i) => i.id === created.id)).toBe(true);

    calendarService.restore(created.id);
    expect(calendarService.getItemsForDate('2026-12-22').some((i) => i.id === created.id)).toBe(true);
  });
});
