import React from 'react';
import type { VisualTone } from '../../core/parser/toneDisplay.ts';

export interface ToneMarkGlyphProps {
  tone: VisualTone;
  className?: string;
}

/**
 * Ký hiệu dấu thanh trực quan nét to rõ theo SGK Tiếng Việt 1 (Kết Nối Tri Thức).
 */
export const ToneMarkGlyph: React.FC<ToneMarkGlyphProps> = ({
  tone,
  className = 'w-6 h-6',
}) => {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-tone-glyph={tone}
      className={className}
    >
      {tone === 'sac' && <path d="M21 7L12 21" />}
      {tone === 'huyen' && <path d="M11 7L20 21" />}
      {tone === 'hoi' && (
        <path d="M12.5 10.5C12.5 7.5 19.5 7.5 19.5 11.2C19.5 14.5 15.5 15.5 15.5 19.2C15.5 21.5 17.5 22.8 19.5 22.2" />
      )}
      {tone === 'nga' && <path d="M7.5 18C10 12 13.5 12 16 16C18.5 20 22 20 24.5 14" />}
      {tone === 'nang' && <circle cx="16" cy="21" r="3.4" fill="currentColor" stroke="none" />}
    </svg>
  );
};
