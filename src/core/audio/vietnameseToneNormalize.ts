const TONE_MARKS = /[\u0300\u0301\u0303\u0309\u0323]/g;
const VOWELS = /[aăâeêioôơuưy]/;

/** Move only tone marks; vowel modifiers (breve, circumflex, horn) stay intact. */
function normalizeTone(word: string, oldStyle: boolean): string {
  const clean = word.normalize('NFC').toLowerCase().trim();
  const tone = clean.normalize('NFD').match(TONE_MARKS);
  if (!tone || tone.length !== 1) return clean;
  const base = clean.normalize('NFD').replace(TONE_MARKS, '').normalize('NFC');
  let target = -1;

  // The u in qu and i in gi belong to the initial when another vowel follows.
  const initialLength = base.startsWith('qu') || base.startsWith('gi') ? 2 : 0;
  const source = [...clean].findIndex((char) => /[\u0300\u0301\u0303\u0309\u0323]/.test(char.normalize('NFD')));
  const rime = base.slice(initialLength);
  if (initialLength && source === 1 && VOWELS.test(rime)) {
    const vowels = [...rime].flatMap((char, i) => VOWELS.test(char) ? [i] : []);
    const shaped = vowels.find((i) => /[êơ]/.test(rime[i]));
    target = initialLength + (shaped ?? (vowels.length > 2 ? vowels[1] : vowels[0]));
  } else if (!initialLength && /(?:oa|oe|uy)$/.test(base)) {
    target = base.length - (oldStyle ? 2 : 1);
  }

  if (target < 0) return clean;
  return (base.slice(0, target) + base[target] + tone[0] + base.slice(target + 1)).normalize('NFC');
}

export function normalizeToneNewStyle(word: string): string {
  return normalizeTone(word, false);
}

export function normalizeToneOldStyle(word: string): string {
  return normalizeTone(word, true);
}

export function getSyllableLookupCandidates(word: string): string[] {
  const clean = word.normalize('NFC').toLowerCase().trim();
  return [...new Set([clean, normalizeToneNewStyle(clean), normalizeToneOldStyle(clean)])];
}

/** Borrow the corresponding sắc syllable for unaccented checked bases (-p, -t, -c, -ch). */
export function getCheckedSacBorrowCandidate(word: string): string | null {
  const clean = word.normalize('NFC').toLowerCase().trim();
  if (!clean || /[\s.,!?:;"'()[\]\-]/.test(clean) || !VOWELS.test(clean) || !/(?:p|t|c|ch)$/.test(clean)) {
    return null;
  }
  if (/[\u0300\u0301\u0303\u0309\u0323]/.test(clean.normalize('NFD'))) {
    return null;
  }
  const initialLength =
    (clean.startsWith('qu') || clean.startsWith('gi')) && clean.length > 2 && VOWELS.test(clean.slice(2))
      ? 2
      : 0;
  const rime = clean.slice(initialLength);
  const vowels = [...rime].flatMap((char, i) => (VOWELS.test(char) ? [i] : []));
  if (vowels.length === 0) return null;
  const shaped = vowels.find((i) => /[ăâêôơ]/.test(rime[i]));
  const target = initialLength + (shaped ?? vowels[vowels.length - 1]);
  return (clean.slice(0, target) + clean[target] + '\u0301' + clean.slice(target + 1)).normalize('NFC');
}

export function resolveSyllableEntry<T>(
  word: string,
  syllables: Record<string, T>
): { key: string; entry: T } | null {
  for (const key of getSyllableLookupCandidates(word)) {
    if (Object.prototype.hasOwnProperty.call(syllables, key)) return { key, entry: syllables[key] };
  }
  return null;
}
