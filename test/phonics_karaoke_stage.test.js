import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const componentPath = path.join(rootDir, 'src', 'components', 'kid', 'PhonicsKaraokeStage.tsx');

describe('PhonicsKaraokeStage Component & Montessori UI Standards', () => {
  it('1. Component file exists and exports PhonicsKaraokeStage', () => {
    assert.ok(fs.existsSync(componentPath), 'Phải tồn tại component PhonicsKaraokeStage.tsx');
    const content = fs.readFileSync(componentPath, 'utf-8');
    assert.ok(content.includes('export const PhonicsKaraokeStage'), 'Phải export PhonicsKaraokeStage');
  });

  it('2. Đạt tiêu chuẩn Fitts touch target >= 56px cho ngón tay trẻ 6 tuổi', () => {
    const content = fs.readFileSync(componentPath, 'utf-8');
    assert.ok(content.includes('min-w-[56px]'), 'Thẻ bài phải có chiều rộng tối thiểu 56px');
    assert.ok(content.includes('min-h-[62px]'), 'Thẻ bài phải có chiều cao tối thiểu 62px (> 56px)');
  });

  it('3. Đầy đủ các data-testid phục vụ kiểm thử và karaoke highlight', () => {
    const content = fs.readFileSync(componentPath, 'utf-8');
    assert.ok(content.includes('data-testid="phonics-karaoke-stage-empty"'), 'Phải có testid cho trạng thái chờ');
    assert.ok(content.includes('data-testid="phonics-karaoke-stage"'), 'Phải có testid cho sân khấu đánh vần');
    assert.ok(content.includes('data-testid={`phonics-tile-${idx}`}'), 'Phải có testid cho từng thẻ bài đánh vần');
    assert.ok(content.includes('ring-amber-300'), 'Phải có hiệu ứng highlight viền vàng sáng Karaoke');
  });

  it('4. Có chức năng phát lại toàn từ và phát lại riêng từng mẩu âm 1-chạm', () => {
    const content = fs.readFileSync(componentPath, 'utf-8');
    assert.ok(content.includes('onStepClick?.(idx, step)'), 'Bé chạm thẻ bài phải kích hoạt onStepClick');
    assert.ok(content.includes('onReplayWord'), 'Phải có nút nghe lại cả từ');
  });

  it('5. Dùng giao diện 7d75d3e với nhãn (âm đầu, vần, tiếng, dấu, từ), bỏ tiêu đề Sân Khấu Đánh Vần', () => {
    const content = fs.readFileSync(componentPath, 'utf-8');
    assert.ok(content.includes('âm đầu'), 'Phải có nhãn âm đầu');
    assert.ok(content.includes("'vần'"), 'Phải có nhãn vần');
    assert.ok(content.includes("'tiếng'"), 'Phải có nhãn tiếng');
    assert.ok(content.includes("return 'từ'"), 'Phải thay nhãn "từ đọc" bằng "từ"');
    assert.ok(!content.includes('từ đọc'), 'Không được còn nhãn "từ đọc"');
    assert.ok(!content.includes('Sân Khấu Đánh Vần'), 'Không hiển thị tiêu đề "Sân Khấu Đánh Vần"');
    assert.ok(!content.includes('Karaoke từng bước'), 'Không hiển thị dòng "SGK Tiếng Việt 1 • Karaoke từng bước"');
    assert.ok(content.includes('ArrowRight'), 'Phải dùng ArrowRight nối giữa các thẻ');
    assert.ok(content.includes('from-amber-300 via-amber-400 to-amber-500'), 'Phải giữ hiệu ứng thẻ active màu vàng nổi bật 7d75d3e');
  });

  it('6. Option 1: Sân khấu PhonicsKaraokeStage được tích hợp phía TRÊN KidReaderBoard trong KidLearningPage', () => {
    const pagePath = path.join(rootDir, 'src', 'pages', 'KidLearningPage.tsx');
    assert.ok(fs.existsSync(pagePath), 'Phải tồn tại file KidLearningPage.tsx');
    const pageContent = fs.readFileSync(pagePath, 'utf-8');

    // Kiểm tra import
    assert.ok(pageContent.includes("import { PhonicsKaraokeStage } from '../components/kid/PhonicsKaraokeStage.tsx'"), 'Phải import PhonicsKaraokeStage');

    // Kiểm tra vị trí: Sân khấu nằm TRƯỚC KidReaderBoard trong JSX
    const stageIndex = pageContent.indexOf('<PhonicsKaraokeStage');
    const boardIndex = pageContent.indexOf('<KidReaderBoard');
    assert.ok(stageIndex !== -1, 'Phải có <PhonicsKaraokeStage trong JSX');
    assert.ok(boardIndex !== -1, 'Phải có <KidReaderBoard trong JSX');
    assert.ok(stageIndex < boardIndex, 'Option 1: PhonicsKaraokeStage phải đặt TRƯỚC (phía trên) KidReaderBoard');

    // Kiểm tra hiển thị khi readingMode === "spelling"
    assert.ok(pageContent.includes("readingMode === 'spelling' && ("), 'Sân khấu phải hiển thị khi ở chế độ spelling');

    // Kiểm tra state activeSubStepIndex và callbacks
    assert.ok(pageContent.includes('activeSubStepIndex'), 'Phải quản lý state activeSubStepIndex');
    assert.ok(pageContent.includes('handleStageStepClick'), 'Phải có hàm tương tác 1-chạm handleStageStepClick');
    assert.ok(pageContent.includes('handleStageReplayWord'), 'Phải có hàm nghe lại từ handleStageReplayWord');
  });

  it('7. WordBubble hiển thị ToneMarkGlyph trên tooltip khi subStepTone có dấu thanh', () => {
    const bubblePath = path.join(rootDir, 'src', 'components', 'kid', 'WordBubble.tsx');
    const boardPath = path.join(rootDir, 'src', 'components', 'kid', 'KidReaderBoard.tsx');
    const pagePath = path.join(rootDir, 'src', 'pages', 'KidLearningPage.tsx');

    const bubbleCode = fs.readFileSync(bubblePath, 'utf-8');
    const boardCode = fs.readFileSync(boardPath, 'utf-8');
    const pageCode = fs.readFileSync(pagePath, 'utf-8');

    assert.ok(bubbleCode.includes('subStepTone'), 'WordBubble phải nhận prop subStepTone');
    assert.ok(bubbleCode.includes('<ToneMarkGlyph'), 'WordBubble tooltip phải render ToneMarkGlyph');
    assert.ok(bubbleCode.includes('prev.subStepTone === next.subStepTone'), 'React.memo phải so sánh subStepTone');
    assert.ok(boardCode.includes('activeSubStepTone'), 'KidReaderBoard phải truyền activeSubStepTone');
    assert.ok(pageCode.includes('getToneGlyphForStep'), 'KidLearningPage phải tính activeSubStepTone bằng getToneGlyphForStep');
  });

  it('8. PhonicsBadgeModal bỏ hộp giải thích quy tắc, bỏ tiếng tích (playClickSound), giữ 3 ô pastel và dùng ký hiệu dấu SGK', () => {
    const modalPath = path.join(rootDir, 'src', 'components', 'kid', 'PhonicsBadgeModal.tsx');
    const modalCode = fs.readFileSync(modalPath, 'utf-8');

    assert.ok(!modalCode.includes('ruleDescription'), 'Phải bỏ hộp giải thích quy tắc ruleDescription');
    assert.ok(!modalCode.includes('playClickSound'), 'Phải bỏ tiếng click/tích trước khi phát âm trong modal');
    assert.ok(modalCode.includes('Âm đầu'), 'Vẫn giữ tiêu đề nhỏ Âm đầu');
    assert.ok(modalCode.includes('Vần'), 'Vẫn giữ tiêu đề nhỏ Vần');
    assert.ok(modalCode.includes('Thanh'), 'Vẫn giữ tiêu đề nhỏ Thanh');
    assert.ok(modalCode.includes('ToneMarkGlyph'), 'Phải dùng ToneMarkGlyph cho dấu thanh trong modal');
    assert.ok(modalCode.includes('getToneGlyphForStep'), 'Phải dùng getToneGlyphForStep trong Các bước đánh vần');
    assert.ok(!modalCode.includes("'∅'"), 'Không dùng ký tự ∅ khó hiểu cho học sinh lớp 1');
    assert.ok(modalCode.includes("'—'"), 'Dùng dấu gạch ngang — cho phần không có âm đầu / thanh ngang');
  });
});

