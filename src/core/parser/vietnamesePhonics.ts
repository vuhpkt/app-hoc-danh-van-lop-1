/**
 * Module Bóc tách Ngữ âm Tiếng Việt (Vietnamese Phonics Parser)
 * Chuẩn phương pháp SGK Kết nối tri thức với cuộc sống - Lớp 1
 */

import type { PhonicsBreakdown, ToneType, Token } from '../../types/index.ts';
import { TONES } from './vietnameseRules.ts';

export interface PhonicsStepMeta {
  role: 'initial' | 'rime' | 'intermediate' | 'tone' | 'syllable';
  silent: boolean;
  isCheckedIntermediate: boolean;
  silentIfMissing: boolean;
}

export interface PhonicsAnalysis extends PhonicsBreakdown {
  silentSteps: boolean[];
  stepMetadata: PhonicsStepMeta[];
}

function spellingStepMetadata(formula: string[], hasInitial: boolean, rime: string): {
  silentSteps: boolean[];
  stepMetadata: PhonicsStepMeta[];
} {
  const stepMetadata = formula.map((_step, i): PhonicsStepMeta => {
    const role = i === formula.length - 1 ? 'syllable'
      : hasInitial && i === 0 ? 'initial'
      : i === (hasInitial ? 1 : 0) ? 'rime'
      : formula.length === 5 && i === 2 ? 'intermediate' : 'tone';
    const isCheckedIntermediate = role === 'intermediate' && isCheckedRime(rime);
    return {
      role,
      // Checked-rime step 3 borrows its sắc-tone syllable at runtime while keeping silentIfMissing if unavailable.
      silent: false,
      isCheckedIntermediate,
      silentIfMissing: isCheckedIntermediate,
    };
  });
  return { stepMetadata, silentSteps: stepMetadata.map((step) => step.silent) };
}

// Bảng ánh xạ nguyên âm có dấu về nguyên âm gốc + loại thanh điệu
const VOWEL_TONE_MAP: Record<string, { base: string; tone: ToneType }> = {
  // a
  'a': { base: 'a', tone: 'ngang' },
  'à': { base: 'a', tone: 'huyen' },
  'á': { base: 'a', tone: 'sac' },
  'ả': { base: 'a', tone: 'hoi' },
  'ã': { base: 'a', tone: 'nga' },
  'ạ': { base: 'a', tone: 'nang' },
  // ă
  'ă': { base: 'ă', tone: 'ngang' },
  'ằ': { base: 'ă', tone: 'huyen' },
  'ắ': { base: 'ă', tone: 'sac' },
  'ẳ': { base: 'ă', tone: 'hoi' },
  'ẵ': { base: 'ă', tone: 'nga' },
  'ặ': { base: 'ă', tone: 'nang' },
  // â
  'â': { base: 'â', tone: 'ngang' },
  'ầ': { base: 'â', tone: 'huyen' },
  'ấ': { base: 'â', tone: 'sac' },
  'ẩ': { base: 'â', tone: 'hoi' },
  'ẫ': { base: 'â', tone: 'nga' },
  'ậ': { base: 'â', tone: 'nang' },
  // e
  'e': { base: 'e', tone: 'ngang' },
  'è': { base: 'e', tone: 'huyen' },
  'é': { base: 'e', tone: 'sac' },
  'ẻ': { base: 'e', tone: 'hoi' },
  'ẽ': { base: 'e', tone: 'nga' },
  'ẹ': { base: 'e', tone: 'nang' },
  // ê
  'ê': { base: 'ê', tone: 'ngang' },
  'ề': { base: 'ê', tone: 'huyen' },
  'ế': { base: 'ê', tone: 'sac' },
  'ể': { base: 'ê', tone: 'hoi' },
  'ễ': { base: 'ê', tone: 'nga' },
  'ệ': { base: 'ê', tone: 'nang' },
  // i
  'i': { base: 'i', tone: 'ngang' },
  'ì': { base: 'i', tone: 'huyen' },
  'í': { base: 'i', tone: 'sac' },
  'ỉ': { base: 'i', tone: 'hoi' },
  'ĩ': { base: 'i', tone: 'nga' },
  'ị': { base: 'i', tone: 'nang' },
  // o
  'o': { base: 'o', tone: 'ngang' },
  'ò': { base: 'o', tone: 'huyen' },
  'ó': { base: 'o', tone: 'sac' },
  'ỏ': { base: 'o', tone: 'hoi' },
  'õ': { base: 'o', tone: 'nga' },
  'ọ': { base: 'o', tone: 'nang' },
  // ô
  'ô': { base: 'ô', tone: 'ngang' },
  'ồ': { base: 'ô', tone: 'huyen' },
  'ố': { base: 'ô', tone: 'sac' },
  'ổ': { base: 'ô', tone: 'hoi' },
  'ỗ': { base: 'ô', tone: 'nga' },
  'ộ': { base: 'ô', tone: 'nang' },
  // ơ
  'ơ': { base: 'ơ', tone: 'ngang' },
  'ờ': { base: 'ơ', tone: 'huyen' },
  'ớ': { base: 'ơ', tone: 'sac' },
  'ở': { base: 'ơ', tone: 'hoi' },
  'ỡ': { base: 'ơ', tone: 'nga' },
  'ợ': { base: 'ơ', tone: 'nang' },
  // u
  'u': { base: 'u', tone: 'ngang' },
  'ù': { base: 'u', tone: 'huyen' },
  'ú': { base: 'u', tone: 'sac' },
  'ủ': { base: 'u', tone: 'hoi' },
  'ũ': { base: 'u', tone: 'nga' },
  'ụ': { base: 'u', tone: 'nang' },
  // ư
  'ư': { base: 'ư', tone: 'ngang' },
  'ừ': { base: 'ư', tone: 'huyen' },
  'ứ': { base: 'ư', tone: 'sac' },
  'ử': { base: 'ư', tone: 'hoi' },
  'ữ': { base: 'ư', tone: 'nga' },
  'ự': { base: 'ư', tone: 'nang' },
  // y
  'y': { base: 'y', tone: 'ngang' },
  'ỳ': { base: 'y', tone: 'huyen' },
  'ý': { base: 'y', tone: 'sac' },
  'ỷ': { base: 'y', tone: 'hoi' },
  'ỹ': { base: 'y', tone: 'nga' },
  'ỵ': { base: 'y', tone: 'nang' },
};

// Danh sách âm đầu sắp xếp theo độ dài giảm dần để match greedy
const INITIAL_CONSONANTS_ORDERED = [
  'ngh',
  'ch', 'gh', 'gi', 'kh', 'ng', 'nh', 'ph', 'qu', 'th', 'tr',
  'b', 'c', 'd', 'đ', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'x'
];

// Tập các nguyên âm tiếng Việt (ở dạng không dấu thanh)
const BASE_VOWELS = new Set(['a', 'ă', 'â', 'e', 'ê', 'i', 'o', 'ô', 'ơ', 'u', 'ư', 'y']);

// Bảng tra cứu từ đặc biệt / bất quy tắc (Lookup Table)
export const LOOKUP_SPECIAL_WORDS: Record<string, Partial<PhonicsBreakdown>> = {
  'quốc': {
    initialConsonant: 'qu',
    rime: 'ôc',
    tone: 'sac',
    toneName: 'sắc',
    baseWord: 'quôc',
    spellingFormula: ['qu', 'ôc', 'quôc', 'sắc', 'quốc'],
    spellingFormulaText: 'qu - ôc - quôc - sắc - quốc',
  },
  'gì': {
    initialConsonant: 'gi',
    rime: 'i',
    tone: 'huyen',
    toneName: 'huyền',
    baseWord: 'gi',
    spellingFormula: ['gi', 'i', 'gi', 'huyền', 'gì'],
    spellingFormulaText: 'gi - i - gi - huyền - gì',
  },
  'giếng': {
    initialConsonant: 'gi',
    rime: 'iêng',
    tone: 'sac',
    toneName: 'sắc',
    baseWord: 'giêng',
    spellingFormula: ['gi', 'iêng', 'giêng', 'sắc', 'giếng'],
    spellingFormulaText: 'gi - iêng - giêng - sắc - giếng',
  },
  'yêu': {
    initialConsonant: '',
    rime: 'yêu',
    tone: 'ngang',
    toneName: 'không dấu (ngang)',
    baseWord: 'yêu',
    spellingFormula: ['yêu'],
    spellingFormulaText: 'yêu (đọc trơn)',
  },
  'ươu': {
    initialConsonant: '',
    rime: 'ươu',
    tone: 'ngang',
    toneName: 'không dấu (ngang)',
    baseWord: 'ươu',
    spellingFormula: ['ươu'],
    spellingFormulaText: 'ươu (đọc trơn)',
  },
};

/**
 * 1. Bóc tách dấu thanh và đưa về chuỗi chữ cái không dấu thanh (giữ nguyên mũ/móc: ă, â, ê, ô, ơ, ư)
 */
export function extractTone(word: string): { unaccentedWord: string; tone: ToneType; toneName: string } {
  const normalized = word.normalize('NFC').toLowerCase();
  let extractedTone: ToneType = 'ngang';
  let unaccentedChars: string[] = [];

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    const mapping = VOWEL_TONE_MAP[char];

    if (mapping) {
      unaccentedChars.push(mapping.base);
      if (mapping.tone !== 'ngang') {
        extractedTone = mapping.tone;
      }
    } else {
      unaccentedChars.push(char);
    }
  }

  const unaccentedWord = unaccentedChars.join('');
  const toneInfo = TONES[extractedTone] || TONES.ngang;

  return {
    unaccentedWord,
    tone: extractedTone,
    toneName: toneInfo.name,
  };
}

/**
 * 2. Phân tách Âm đầu và Vần từ chuỗi tiếng đã loại bỏ dấu thanh
 */
export function extractInitialAndRime(unaccentedWord: string): { initialConsonant: string; rime: string; baseWord: string } {
  const word = unaccentedWord.trim().toLowerCase();

  if (!word) {
    return { initialConsonant: '', rime: '', baseWord: '' };
  }

  // --- TRƯỜNG HỢP ĐẶC BIỆT 1: ÂM ĐẦU 'qu' ---
  if (word.startsWith('qu')) {
    // Nếu từ chỉ có 'qu'
    if (word.length <= 2) {
      return { initialConsonant: 'qu', rime: '', baseWord: 'qu' };
    }

    const restAfterQu = word.slice(2);
    // Vần sau 'qu' (ví dụ: quang -> qu + ang; quê -> qu + ê; quy -> qu + y; quốc/quôc -> qu + ôc)
    return {
      initialConsonant: 'qu',
      rime: restAfterQu,
      baseWord: 'qu' + restAfterQu,
    };
  }

  // --- TRƯỜNG HỢP ĐẶC BIỆT 2: ÂM ĐẦU 'gi' ---
  if (word.startsWith('gi')) {
    // Nếu từ chỉ có 'gi' (ví dụ: gì -> unaccented 'gi')
    if (word.length === 2) {
      return { initialConsonant: 'gi', rime: 'i', baseWord: 'gi' };
    }

    // Nếu sau 'gi' là nguyên âm đôi 'e' hoặc 'ê' (ví dụ: giết -> giêt, giếc -> giêc, giền -> giên, giếng -> giêng)
    // Theo ngữ âm Lớp 1, chữ 'i' được chia sẻ giữa âm đầu 'gi' và vần 'iê...'
    if (word.startsWith('gie') || word.startsWith('giê')) {
      const rimePartWithI = word.slice(1); // 'iêt', 'iêc', 'iêng', 'iên'...
      return {
        initialConsonant: 'gi',
        rime: rimePartWithI,
        baseWord: word,
      };
    }

    const char3 = word.charAt(2);
    // Nếu ký tự thứ 3 là nguyên âm (ví dụ: gió -> char3 = 'o'; giặt/giăt -> char3 = 'ă'; giày/giay -> char3 = 'a'; giữa/giưa -> char3 = 'ư')
    if (BASE_VOWELS.has(char3)) {
      const rimePart = word.slice(2);
      return {
        initialConsonant: 'gi',
        rime: rimePart,
        baseWord: 'gi' + rimePart,
      };
    }

    // Nếu ký tự thứ 3 là phụ âm (ví dụ: gìn/gin -> char3 = 'n'; git -> char3 = 't')
    // Trong trường hợp này 'i' vừa là âm của 'gi' vừa đóng vai trò nguyên âm của vần ('in', 'it'...)
    const rimePartWithI = word.slice(1); // 'in', 'it'...
    return {
      initialConsonant: 'gi',
      rime: rimePartWithI,
      baseWord: 'g' + rimePartWithI, // gin, git
    };
  }

  // --- TRƯỜNG HỢP CHUNG: Quét danh sách âm đầu chuẩn ---
  for (const consonant of INITIAL_CONSONANTS_ORDERED) {
    if (word.startsWith(consonant)) {
      const rest = word.slice(consonant.length);

      // Đảm bảo phần còn lại bắt đầu bằng nguyên âm hoặc rỗng (tránh match nhầm phụ âm đơn khi là phụ âm đôi)
      if (rest.length === 0 || BASE_VOWELS.has(rest.charAt(0)) || (rest.startsWith('w') || rest.startsWith('y'))) {
        return {
          initialConsonant: consonant,
          rime: rest,
          baseWord: consonant + rest,
        };
      }
    }
  }

  // --- TRƯỜNG HỢP KHÔNG CÓ ÂM ĐẦU (Khuyết âm đầu) ---
  // Ví dụ: uống -> uông, ăn -> ăn, áo -> ao, yêu -> yêu
  return {
    initialConsonant: '',
    rime: word,
    baseWord: word,
  };
}

/**
 * Tập các phụ âm cuối tắc
 */
export const STOP_CONSONANTS = new Set(['p', 't', 'c', 'ch']);

/**
 * Kiểm tra xem vần có phải là vần khép tắc (kết thúc bằng p, t, c, ch) hay không
 */
export function isCheckedRime(rime: string): boolean {
  if (!rime) return false;
  const clean = rime.toLowerCase().trim();
  if (clean.endsWith('ch')) return true;
  const lastChar = clean.slice(-1);
  return lastChar === 'p' || lastChar === 't' || lastChar === 'c';
}

/**
 * 3. Sinh công thức đánh vần từng bước chuẩn SGK Kết nối tri thức
 */
export function generateSpellingFormula(
  initialConsonant: string,
  rime: string,
  baseWord: string,
  tone: ToneType,
  toneName: string,
  rawWord: string
): { formula: string[]; formulaText: string; ruleDescription: string;
  silentSteps: boolean[]; stepMetadata: PhonicsStepMeta[] } {
  const hasInitial = Boolean(initialConsonant);
  const cleanRaw = rawWord.trim();
  const isNgang = tone === 'ngang';

  // TH 1: Có âm đầu + Có dấu thanh (huyền, sắc, hỏi, ngã, nặng)
  // Chuẩn sư phạm 5 bước: [Âm đầu] - [Vần không dấu] - [Tiếng thanh ngang] - [Dấu thanh] - [Tiếng hoàn chỉnh]
  // Ví dụ "lớp": ["l", "ơp", "lơp", "sắc", "lớp"]
  // "bắt": ["b", "ăt", "băt", "sắc", "bắt"]
  // "học": ["h", "oc", "hoc", "nặng", "học"]
  // "trường": ["tr", "ương", "trương", "huyền", "trường"]
  // "toán": ["t", "oan", "toan", "sắc", "toán"]
  if (hasInitial && !isNgang) {
    const formula = [initialConsonant, rime, baseWord, toneName, cleanRaw];
    const formulaText = `${initialConsonant} - ${rime} - ${baseWord} - ${toneName} - ${cleanRaw}`;
    const ruleDescription = `Âm đầu "${initialConsonant}" ghép với vần "${rime}" thành tiếng "${baseWord}", thêm thanh ${toneName} được từ "${cleanRaw}".`;
    return { formula, formulaText, ruleDescription, ...spellingStepMetadata(formula, hasInitial, rime) };
  }

  // TH 2: Có âm đầu + Thanh ngang (không dấu)
  // Chuẩn 3 bước: [Âm đầu] - [Vần] - [Tiếng hoàn chỉnh]
  // Ví dụ "chim": ["ch", "im", "chim"]
  // "hoa": ["h", "oa", "hoa"]
  // "lo": ["l", "o", "lo"]
  if (hasInitial && isNgang) {
    const formula = [initialConsonant, rime, cleanRaw];
    const formulaText = `${initialConsonant} - ${rime} - ${cleanRaw}`;
    const ruleDescription = `Âm đầu "${initialConsonant}" ghép với vần "${rime}" (thanh không) được tiếng "${cleanRaw}".`;
    return { formula, formulaText, ruleDescription, ...spellingStepMetadata(formula, hasInitial, rime) };
  }

  // TH 3: Không có âm đầu + Có dấu thanh (khác ngang)
  // Chuẩn 3 bước: [Vần không dấu] - [Dấu thanh] - [Từ hoàn chỉnh]
  // Ví dụ "áp": ["ap", "sắc", "áp"]
  // "ít": ["it", "sắc", "ít"]
  // "ịt": ["it", "nặng", "ịt"]
  // "uống": ["uông", "sắc", "uống"]
  if (!hasInitial && !isNgang) {
    const formula = [rime, toneName, cleanRaw];
    const formulaText = `${rime} - ${toneName} - ${cleanRaw}`;
    const ruleDescription = `Tiếng khuyết âm đầu, vần "${rime}" thêm thanh ${toneName} được từ "${cleanRaw}".`;
    return { formula, formulaText, ruleDescription, ...spellingStepMetadata(formula, hasInitial, rime) };
  }

  // TH 4: Không có âm đầu + Thanh ngang (không dấu)
  // Đọc trơn trực tiếp
  // Ví dụ "em", "ăn", "yêu", "ông": Đọc trơn
  const formula = [cleanRaw];
  const formulaText = `${cleanRaw} (đọc trơn)`;
  const ruleDescription = `Tiếng khuyết âm đầu và thanh ngang, phát âm trơn trực tiếp vần "${cleanRaw}".`;
  return { formula, formulaText, ruleDescription, ...spellingStepMetadata(formula, hasInitial, rime) };
}

/**
 * HÀM CHÍNH: Phân rã 1 từ tiếng Việt bất kỳ thành các thành phần ngữ âm hoàn chỉnh
 */
export function parseVietnamesePhonics(rawInput: string): PhonicsAnalysis {
  const cleanInput = rawInput.normalize('NFC').trim().replace(/[.,!?:;""''(){}[\]]/g, '');
  const lowerInput = cleanInput.toLowerCase();

  if (!cleanInput) {
    return {
      raw: rawInput,
      clean: '',
      initialConsonant: '',
      rime: '',
      tone: 'ngang',
      toneName: 'không dấu (ngang)',
      baseWord: '',
      spellingFormula: [''],
      ...spellingStepMetadata([''], false, ''),
      spellingFormulaText: '',
      ruleDescription: 'Vui lòng nhập từ để phân tích.',
    };
  }

  // 1. Kiểm tra bảng tra cứu từ đặc biệt (Lookup Overrides)
  if (LOOKUP_SPECIAL_WORDS[lowerInput]) {
    const special = LOOKUP_SPECIAL_WORDS[lowerInput];
    return {
      raw: cleanInput,
      clean: lowerInput,
      initialConsonant: special.initialConsonant ?? '',
      rime: special.rime ?? '',
      tone: special.tone ?? 'ngang',
      toneName: special.toneName ?? 'không dấu (ngang)',
      baseWord: special.baseWord ?? lowerInput,
      spellingFormula: special.spellingFormula ?? [lowerInput],
      ...spellingStepMetadata(special.spellingFormula ?? [lowerInput], Boolean(special.initialConsonant), special.rime ?? ''),
      spellingFormulaText: special.spellingFormulaText ?? lowerInput,
      ruleDescription: `Từ đặc biệt/bất quy tắc trong từ điển ngữ âm.`,
    };
  }

  // 2. Tách Dấu thanh
  const { unaccentedWord, tone, toneName } = extractTone(lowerInput);

  // 3. Tách Âm đầu và Vần
  const { initialConsonant, rime, baseWord } = extractInitialAndRime(unaccentedWord);

  // 4. Tạo chuỗi đánh vần
  const { formula, formulaText, ruleDescription, silentSteps, stepMetadata } = generateSpellingFormula(
    initialConsonant,
    rime,
    baseWord,
    tone,
    toneName,
    lowerInput
  );

  return {
    raw: cleanInput,
    clean: lowerInput,
    initialConsonant,
    rime,
    tone,
    toneName,
    baseWord,
    spellingFormula: formula,
    silentSteps,
    stepMetadata,
    spellingFormulaText: formulaText,
    ruleDescription,
  };
}

/**
 * Tách một đoạn văn bản thành danh sách Token phân tích ngữ âm
 */
/**
 * Tách một đoạn văn bản (kể cả bài thơ nhiều dòng) thành danh sách Token phân tích ngữ âm
 * - Bảo toàn dòng mới \n thành token type: 'newline'
 * - Tách dấu câu (.,!?:;"...) thành token type: 'punctuation'
 * - Tách từ tiếng Việt thành token type: 'syllable' với đầy đủ phân tích ngữ âm
 */
export function tokenizeVietnameseText(text: string): Token[] {
  if (!text || !text.trim()) return [];

  // Chuẩn hóa Unicode NFC và đồng bộ xuống dòng
  const normalized = text.normalize('NFC').replace(/\r\n/g, '\n');

  // Regex nhận diện:
  // 1. Dấu xuống dòng: (\n)
  // 2. Dấu câu: ([.,!?:;…""''«»()—–-])
  // 3. Từ tiếng Việt: ([^\s.,!?:;…""''«»()—–-]+)
  const tokenRegex = /(\n)|([.,!?:;…""''«»()—–-])|([^\s.,!?:;…""''«»()—–-]+)/g;

  const tokens: Token[] = [];
  let match: RegExpExecArray | null;
  let tokenCounter = 0;

  while ((match = tokenRegex.exec(normalized)) !== null) {
    const [, newlineMatch, puncMatch, wordMatch] = match;

    if (newlineMatch) {
      tokens.push({
        id: `newline-${tokenCounter++}`,
        text: '\n',
        type: 'newline',
      });
    } else if (puncMatch) {
      tokens.push({
        id: `punc-${tokenCounter++}`,
        text: puncMatch,
        type: 'punctuation',
      });
    } else if (wordMatch) {
      const cleanWord = wordMatch.trim();
      if (cleanWord) {
        tokens.push({
          id: `word-${tokenCounter++}-${cleanWord}`,
          text: cleanWord,
          type: 'syllable',
          phonics: parseVietnamesePhonics(cleanWord),
        });
      }
    }
  }

  return tokens;
}

