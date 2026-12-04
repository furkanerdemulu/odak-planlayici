export interface NoteChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface NoteImage {
  id: string;
  /** Sıkıştırılmış WebP veya JPEG Data URL */
  dataUrl: string;
  caption?: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
}

export type NoteAccentTag = 'slate' | 'blue' | 'emerald' | 'amber';

export interface Note {
  id: string;
  title: string;
  /** Klasör adı: Rehberler, Analiz 3, Sınav Tarihleri, Ödevler, Genel vb. */
  folder: string;
  content: string;
  checklist: NoteChecklistItem[];
  images: NoteImage[];
  /** Sabitlenen notlar daima en üstte ve Sabitlenenler filtresinde görünür */
  pinned: boolean;
  /** Arşivlenen notlar ana görünümden gizlenir, Arşiv filtresinde saklanır */
  archived: boolean;
  accentTag?: NoteAccentTag;
  /** YYYY-MM-DD — doldurulursa otomatik olarak Takvim ve Görevler ekranlarında görünür */
  linkedDate?: string;
  /** Örn: 'Sınav', 'Ödev', 'Teslim', 'Hatırlatma' */
  linkedLabel?: string;
  updatedAt: string;
  createdAt: string;
  isTrashed?: boolean;
  trashedAt?: string;
}

/** Geriye dönük uyumluluk için tip takma adları */
export type CurrentNote = Note;
export type GeneralNote = Note;
