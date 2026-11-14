export interface CustomLessonData {
  id: string;
  title: string;
  text: string;
  note?: string;
}

const ACTIVE_LESSON_KEY = 'tv1_active_lesson';

export function readActiveLesson(storage: Pick<Storage, 'getItem'> = localStorage): CustomLessonData | null {
  try {
    const saved = JSON.parse(storage.getItem(ACTIVE_LESSON_KEY) ?? 'null');
    if (typeof saved?.id === 'string' && typeof saved.title === 'string' &&
        typeof saved.text === 'string' && saved.text.trim()) return saved;
  } catch { /* An unreadable lesson does not prevent opening the built-in lessons. */ }
  return null;
}

export function saveActiveLesson(lesson: CustomLessonData, storage: Pick<Storage, 'setItem'> = localStorage): void {
  storage.setItem(ACTIVE_LESSON_KEY, JSON.stringify(lesson));
}
