import type { PhonicsBreakdown, ToneType } from '../../types/index.ts';
import type { PhonicsAnalysis } from './vietnamesePhonics.ts';

export type VisualTone = Exclude<ToneType, 'ngang'>;

const STEP_TONE_MAP: Record<string, VisualTone> = {
  'sắc': 'sac',
  sac: 'sac',
  'huyền': 'huyen',
  huyen: 'huyen',
  'hỏi': 'hoi',
  hoi: 'hoi',
  'ngã': 'nga',
  nga: 'nga',
  'nặng': 'nang',
  nang: 'nang',
};

const TONE_ARIA_LABELS: Record<VisualTone, string> = {
  sac: 'dấu sắc',
  huyen: 'dấu huyền',
  hoi: 'dấu hỏi',
  nga: 'dấu ngã',
  nang: 'dấu nặng',
};

/**
 * Chuẩn hóa nhãn bước đánh vần sang mã dấu thanh trực quan (trả về null nếu không phải bước dấu).
 */
export function resolveToneFromStepLabel(label: string): VisualTone | null {
  const key = label.trim().toLowerCase();
  return STEP_TONE_MAP[key] ?? null;
}

/**
 * Lấy mô tả ngắn thân thiện cho trình đọc màn hình / tooltip trình duyệt.
 */
export function getToneAriaLabel(tone: VisualTone): string {
  return TONE_ARIA_LABELS[tone];
}

/**
 * Chỉ trả về ký hiệu dấu thanh khi bước đó thực sự là bước dấu (tránh nhầm từ cuối như "hỏi", "sắc").
 */
export function getToneGlyphForStep(
  phonics: PhonicsBreakdown | null | undefined,
  stepIndex: number,
  stepLabel: string,
): VisualTone | null {
  if (!phonics || stepIndex < 0) return null;
  const formula = phonics.spellingFormula;
  if (stepIndex >= formula.length - 1) return null;

  const metadata = (phonics as Partial<PhonicsAnalysis>).stepMetadata;
  if (metadata && metadata[stepIndex]) {
    if (metadata[stepIndex].role !== 'tone') return null;
  } else if (!(formula.length >= 3 && stepIndex === formula.length - 2)) {
    return null;
  }

  return resolveToneFromStepLabel(stepLabel);
}
