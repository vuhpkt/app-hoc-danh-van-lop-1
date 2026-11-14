import { audioCacheService } from './AudioCacheService.ts';
import { invalidateAudioReady } from './AudioBundleLoader.ts';
import { INDEX_PATH, INDEX_HASH, PACKS, PACK_VERSION, TOTAL_SYLLABLES } from './generatedPackManifest.ts';
import { COMPONENT_SYLLABLES } from './componentSyllables.ts';
import { getCheckedSacBorrowCandidate, getSyllableLookupCandidates, resolveSyllableEntry } from './vietnameseToneNormalize.ts';

export interface AudioStepOptions {
  component?: boolean;
  borrowChecked?: boolean;
  silent?: boolean;
}

type SampleRef = { p: number; o: number; l: number };
export type AudioIndex<T = SampleRef> = {
  version?: string;
  packs: ReadonlyArray<{ id: string }>;
  syllables: Record<string, T>;
};

const COMPONENT_KEYS: Readonly<Record<string, string>> = {
  // ==========================================
  // 1. 27 ÂM ĐẦU (Ký tự & Dạng đọc sư phạm)
  // ==========================================
  'b': 'am_dau__b', 'bờ': 'am_dau__b',
  'c': 'am_dau__c', 'cờ': 'am_dau__c',
  'ch': 'am_dau__ch', 'chờ': 'am_dau__ch',
  'd': 'am_dau__d', 'dờ': 'am_dau__d',
  'đ': 'am_dau__dd', 'đờ': 'am_dau__dd',
  'g': 'am_dau__g', 'gờ': 'am_dau__g',
  'gh': 'am_dau__gh', 'ghờ': 'am_dau__gh',
  'gi': 'am_dau__gi', 'giờ': 'am_dau__gi',
  'h': 'am_dau__h', 'hờ': 'am_dau__h',
  'k': 'am_dau__k', 'kờ': 'am_dau__k',
  'kh': 'am_dau__kh', 'khờ': 'am_dau__kh',
  'l': 'am_dau__l', 'lờ': 'am_dau__l',
  'm': 'am_dau__m', 'mờ': 'am_dau__m',
  'n': 'am_dau__n', 'nờ': 'am_dau__n',
  'ng': 'am_dau__ng', 'ngờ': 'am_dau__ng',
  'ngh': 'am_dau__ngh', 'nghờ': 'am_dau__ngh',
  'nh': 'am_dau__nh', 'nhờ': 'am_dau__nh',
  'p': 'am_dau__p', 'pờ': 'am_dau__p',
  'ph': 'am_dau__ph', 'phờ': 'am_dau__ph',
  'qu': 'am_dau__qu', 'quờ': 'am_dau__qu',
  'r': 'am_dau__r', 'rờ': 'am_dau__r',
  's': 'am_dau__s', 'sờ': 'am_dau__s',
  't': 'am_dau__t', 'tờ': 'am_dau__t',
  'th': 'am_dau__th', 'thờ': 'am_dau__th',
  'tr': 'am_dau__tr', 'trờ': 'am_dau__tr',
  'v': 'am_dau__v', 'vờ': 'am_dau__v',
  'x': 'am_dau__x', 'xờ': 'am_dau__x',

  // ==========================================
  // 2. 6 DẤU THANH
  // ==========================================
  'ngang': 'thanh__ngang', 'không dấu': 'thanh__ngang', 'thanh ngang': 'thanh__ngang',
  'huyền': 'thanh__huyen', 'huyen': 'thanh__huyen', 'thanh huyền': 'thanh__huyen',
  'sắc': 'thanh__sac', 'sac': 'thanh__sac', 'thanh sắc': 'thanh__sac',
  'hỏi': 'thanh__hoi', 'thanh hỏi': 'thanh__hoi', 'dấu hỏi': 'thanh__hoi', 'thanh_hoi': 'thanh__hoi',
  'ngã': 'thanh__nga', 'nga': 'thanh__nga', 'thanh ngã': 'thanh__nga',
  'nặng': 'thanh__nang', 'nang': 'thanh__nang', 'thanh nặng': 'thanh__nang',

  // ==========================================
  // 3. TOÀN BỘ VẦN TIẾNG VIỆT LỚP 1
  // ==========================================
  // Nhóm 1: Vần đơn & Nguyên âm đôi (20 vần)
  'a': 'van__a',
  'ă': 'van__a_breve',
  'â': 'van__a_hat',
  'e': 'van__e',
  'ê': 'van__e_hat',
  'i': 'van__i',
  'y': 'van__y',
  'o': 'van__o',
  'ô': 'van__o_hat',
  'ơ': 'van__o_horn',
  'u': 'van__u',
  'ư': 'van__u_horn',
  'ia': 'van__ia',
  'ya': 'van__ya',
  'iê': 'van__ie',
  'yê': 'van__ye',
  'ua': 'van__ua',
  'uô': 'van__uo_hat',
  'ưa': 'van__ua_horn',
  'ươ': 'van__uo_horn',

  // Nhóm 2: Vần kết thúc bằng bán âm i/y, o/u (25 vần)
  'ai': 'van__ai',
  'ay': 'van__ay',
  'ây': 'van__a_hat_y',
  'ao': 'van__ao',
  'au': 'van__au',
  'âu': 'van__a_hat_u',
  'eo': 'van__eo',
  'êu': 'van__e_hat_u',
  'iu': 'van__iu',
  'iêu': 'van__ieu',
  'yêu': 'van__yeu',
  'oi': 'van__oi',
  'ôi': 'van__o_hat_i',
  'ơi': 'van__o_horn_i',
  'ui': 'van__ui',
  'ưi': 'van__u_horn_i',
  'uôi': 'van__uoi',
  'ươi': 'van__u_horn_o_horn_i',
  'oa': 'van__oa',
  'oe': 'van__oe',
  'oai': 'van__oai',
  'oay': 'van__oay',
  'oeo': 'van__oeo',
  'uya': 'van__uya',
  'uyu': 'van__uyu',

  // Nhóm 3: Vần kết thúc bằng phụ âm mũi m, n, ng, nh (56 vần)
  // Kết thúc -m:
  'am': 'van__am',
  'ăm': 'van__a_breve_m',
  'âm': 'van__a_hat_m',
  'vần em': 'van__em', 'van__em': 'van__em',
  'êm': 'van__e_hat_m',
  'im': 'van__im',
  'om': 'van__om',
  'ôm': 'van__o_hat_m',
  'ơm': 'van__o_horn_m',
  'um': 'van__um',
  'ưm': 'van__u_horn_m',
  'iêm': 'van__iem',
  'yêm': 'van__yem',
  'uôm': 'van__uom_hat',
  'ươm': 'van__uom_horn',
  'oam': 'van__oam',

  // Kết thúc -n:
  'an': 'van__an',
  'ăn': 'van__a_breve_n',
  'ân': 'van__a_hat_n',
  'en': 'van__en',
  'ên': 'van__e_hat_n',
  'in': 'van__in',
  'on': 'van__on',
  'ôn': 'van__o_hat_n',
  'ơn': 'van__o_horn_n',
  'un': 'van__un',
  'ưn': 'van__u_horn_n',
  'iên': 'van__ien',
  'yên': 'van__yen',
  'uôn': 'van__uan_hat',
  'ươn': 'van__uan_horn',
  'oan': 'van__oan',
  'oăn': 'van__oan_breve',
  'uân': 'van__uan_hat_a',
  'uên': 'van__uen',

  // Kết thúc -ng:
  'ang': 'van__ang',
  'ăng': 'van__a_breve_ng',
  'âng': 'van__a_hat_ng',
  'eng': 'van__eng',
  'êng': 'van__e_hat_ng',
  'ong': 'van__ong',
  'ông': 'van__o_hat_ng',
  'ung': 'van__ung',
  'ưng': 'van__u_horn_ng',
  'iêng': 'van__ieng',
  'yêng': 'van__yeng',
  'uông': 'van__uong_hat',
  'ương': 'van__uong_horn',
  'oang': 'van__oang',
  'oăng': 'van__oang_breve',
  'uâng': 'van__uang_hat',

  // Kết thúc -nh:
  'anh': 'van__anh',
  'ênh': 'van__e_hat_nh',
  'inh': 'van__inh',
  'oanh': 'van__oanh',
  'uynh': 'van__uynh',

  // Nhóm 4: Vần kết thúc bằng phụ âm tắc p, t, c, ch (44 vần) - Ánh xạ cả 2 dạng (không dấu và sắc)
  // Kết thúc -p:
  'ap': 'van__ap', 'áp': 'van__ap',
  'ăp': 'van__a_breve_p', 'ắp': 'van__a_breve_p',
  'âp': 'van__a_hat_p', 'ấp': 'van__a_hat_p',
  'ep': 'van__ep', 'ép': 'van__ep',
  'êp': 'van__e_hat_p', 'ếp': 'van__e_hat_p',
  'ip': 'van__ip', 'íp': 'van__ip',
  'op': 'van__op', 'óp': 'van__op',
  'ôp': 'van__o_hat_p', 'ốp': 'van__o_hat_p',
  'ơp': 'van__o_horn_p', 'ớp': 'van__o_horn_p',
  'up': 'van__up', 'úp': 'van__up',
  'ưp': 'van__u_horn_p', 'ứp': 'van__u_horn_p',
  'iep': 'van__iep', 'iêp': 'van__iep', 'iếp': 'van__iep',
  'uop': 'van__uop_hat', 'uôp': 'van__uop_hat', 'uốp': 'van__uop_hat',
  'ươp': 'van__uop_horn', 'ướp': 'van__uop_horn',

  // Kết thúc -t:
  'at': 'van__at', 'át': 'van__at',
  'ăt': 'van__a_breve_t', 'ắt': 'van__a_breve_t',
  'ât': 'van__a_hat_t', 'ất': 'van__a_hat_t',
  'et': 'van__et', 'ét': 'van__et',
  'êt': 'van__e_hat_t', 'ết': 'van__e_hat_t',
  'it': 'van__it', 'ít': 'van__it',
  'ot': 'van__ot', 'ót': 'van__ot',
  'ôt': 'van__o_hat_t', 'ốt': 'van__o_hat_t',
  'ơt': 'van__o_horn_t', 'ớt': 'van__o_horn_t',
  'ut': 'van__ut', 'út': 'van__ut',
  'ưt': 'van__u_horn_t', 'ứt': 'van__u_horn_t',
  'iet': 'van__iet', 'iêt': 'van__iet', 'iết': 'van__iet',
  'yet': 'van__iet', 'yêt': 'van__iet', 'yết': 'van__iet',
  'uot': 'van__uot_hat', 'uôt': 'van__uot_hat', 'uốt': 'van__uot_hat',
  'ươt': 'van__uot_horn', 'ướt': 'van__uot_horn',
  'oat': 'van__oat', 'oát': 'van__oat',
  'oăt': 'van__oat_breve', 'oắt': 'van__oat_breve',
  'uat': 'van__uat_hat', 'uât': 'van__uat_hat', 'uất': 'van__uat_hat',
  'uyet': 'van__uyet', 'uyêt': 'van__uyet', 'uyết': 'van__uyet',
  'uyt': 'van__uyt', 'uýt': 'van__uyt',

  // Kết thúc -c:
  'ac': 'van__ac', 'ác': 'van__ac',
  'ăc': 'van__a_breve_c', 'ắc': 'van__a_breve_c',
  'âc': 'van__a_hat_c', 'ấc': 'van__a_hat_c',
  'ec': 'van__ec', 'éc': 'van__ec',
  'êc': 'van__e_hat_c', 'ếc': 'van__e_hat_c',
  'oc': 'van__oc', 'óc': 'van__oc',
  'ôc': 'van__o_hat_c', 'ốc': 'van__o_hat_c',
  'uc': 'van__uc', 'úc': 'van__uc',
  'ưc': 'van__u_horn_c', 'ức': 'van__u_horn_c',
  'iec': 'van__iec', 'iêc': 'van__iec', 'iếc': 'van__iec',
  'uoc': 'van__uoc_hat', 'uôc': 'van__uoc_hat', 'uốc': 'van__uoc_hat',
  'ươc': 'van__uoc_horn', 'ước': 'van__uoc_horn',
  'oac': 'van__oac', 'oác': 'van__oac',
  'oăc': 'van__oac_breve', 'oắc': 'van__oac_breve',

  // Kết thúc -ch:
  'ach': 'van__ach', 'ách': 'van__ach',
  'êch': 'van__e_hat_ch', 'ếch': 'van__e_hat_ch',
  'ich': 'van__ich', 'ích': 'van__ich',
  'oach': 'van__oach', 'oách': 'van__oach',
  'uych': 'van__uych', 'uých': 'van__uych',

};

export function componentKey(label: string): string | null {
  const clean = label.normalize('NFC').toLowerCase().trim();
  if (/^(?:am_dau__|van__|thanh__)/.test(clean)) return clean;
  for (const candidate of getSyllableLookupCandidates(clean)) {
    if (Object.prototype.hasOwnProperty.call(COMPONENT_KEYS, candidate)) return COMPONENT_KEYS[candidate];
  }
  return null;
}

export function resolveLearningSample<T>(
  index: Pick<AudioIndex<T>, 'syllables'>,
  label: string,
  options?: AudioStepOptions,
): { key: string; entry: T } | null {
  if (options?.silent) return null;
  if (options?.component || /^(?:am_dau__|van__|thanh__)/.test(label)) {
    const key = componentKey(label);
    return key && Object.prototype.hasOwnProperty.call(COMPONENT_SYLLABLES, key)
      ? resolveSyllableEntry(COMPONENT_SYLLABLES[key], index.syllables)
      : null;
  }
  const direct = resolveSyllableEntry(label, index.syllables);
  if (direct || !options?.borrowChecked) return direct;
  const borrowed = getCheckedSacBorrowCandidate(label);
  return borrowed ? resolveSyllableEntry(borrowed, index.syllables) : null;
}

let indexPromise: Promise<AudioIndex> | undefined;

export function loadAudioIndex(): Promise<AudioIndex> {
  indexPromise ??= (async () => {
    const base = new URL(import.meta.env?.BASE_URL || './', document.baseURI);
    const response = await fetch(new URL(INDEX_PATH, base));
    if (!response.ok) throw new Error('Không tải được chỉ mục kho âm thanh.');
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (!hash.startsWith(INDEX_HASH)) throw new Error('Chỉ mục kho âm thanh sai phiên bản hoặc bị hỏng.');
    const index = JSON.parse(new TextDecoder().decode(bytes)) as AudioIndex;
    if (index.version !== PACK_VERSION || index.packs.length !== PACKS.length ||
        !PACKS.every((pack, i) => index.packs[i].id === pack.id)) {
      throw new Error('Chỉ mục kho âm thanh không khớp danh sách gói.');
    }
    const refs = Object.values(index.syllables);
    if (refs.length !== TOTAL_SYLLABLES) throw new Error('Chỉ mục kho âm thanh thiếu mẫu.');
    for (const { p, o, l } of refs) {
      if (!Number.isSafeInteger(p) || !PACKS[p] || !Number.isSafeInteger(o) ||
          !Number.isSafeInteger(l) || o < 0 || l <= 0 || o + l > PACKS[p].size) {
        throw new Error('Chỉ mục có vị trí mẫu âm không hợp lệ.');
      }
    }
    return index;
  })().catch(error => {
    indexPromise = undefined;
    throw error;
  });
  return indexPromise;
}

export async function readSample(index: AudioIndex, { p, o, l }: SampleRef): Promise<ArrayBuffer> {
  const pack = index.packs[p];
  const version = index.version ?? PACK_VERSION;
  const expected = PACKS[p];
  const record = await audioCacheService.getPackRecord(version, pack.id);
  if (!record || record.sha256 !== expected.sha256 || record.data.byteLength !== expected.size || o + l > record.data.byteLength) {
    invalidateAudioReady(version, INDEX_HASH);
    throw new Error('Gói âm thanh chưa sẵn sàng hoặc đã bị hỏng.');
  }
  return record.data.slice(o, o + l);
}
