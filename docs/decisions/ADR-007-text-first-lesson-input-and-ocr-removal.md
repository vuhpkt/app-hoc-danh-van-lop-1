# ADR-007: Ưu Tiên Nhập Văn Bản Trực Tiếp & Loại Bỏ In-Browser OCR

## Trạng Thái (Status)
**Accepted (Đã áp dụng)** — Thay thế [ADR-002](./ADR-002-in-browser-ocr-privacy-first.md).

## Ngày (Date)
2026-11-20

## Bối Cảnh (Context)
Trong thực tế sử dụng và chuẩn bị bản trình diễn gọn nhẹ cho ứng dụng học đánh vần lớp 1, luồng In-Browser OCR dựa trên `tesseract.js` (`vie.traineddata`) phát sinh nhiều phức tạp kỹ thuật:
1. **Tăng độ phức tạp và dung lượng phụ thuộc:** Cần duy trì Web Worker OCR, bộ tiền xử lý Canvas (`ImagePreprocessor`), bộ lọc nhiễu văn bản (`TextSanitizer`), camera UI (`CameraCapture`) và giao diện rà lỗi riêng (`TextProofreader`), kéo theo phụ thuộc `tesseract.js` và asset model ngôn ngữ ~4MB.
2. **Độ ổn định nhận diện phụ thuộc ánh sáng & trang sách:** Khi ảnh chụp thiếu sáng hoặc cong trang sách, văn bản nhận diện sai dấu tiếng Việt khiến công thức đánh vần bị lệch nếu phụ huynh không sửa kỹ.
3. **Thói quen thực tế của phụ huynh:** Phụ huynh thường nhận bài đọc từ cô giáo qua tin nhắn hoặc có sẵn văn bản mẫu để sao chép/dán nhanh.

## Quyết Định (Decision)
1. **Loại bỏ hoàn toàn nhánh OCR phía client:**
   - Gỡ bỏ `tesseract.js` khỏi `package.json`, xóa các module `src/core/ocr/*`, `OCRUploader.tsx`, `CameraCapture.tsx`, `TextProofreader.tsx` và các test gắn riêng với OCR.
2. **Một luồng nhập liệu văn bản tối giản trong [`ParentLessonModal.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/parent/ParentLessonModal.tsx):**
   - Giữ ô nhập tiêu đề, ô `<textarea>` dán/gõ văn bản giữ nguyên ngắt dòng thơ `\n`, danh sách bài mẫu gợi ý và lưu bài.
3. **Tương thích ngược với bài đã lưu trước đó:**
   - Duy trì cùng schema và khóa lưu `tv1_active_lesson` trong [`lessonStorage.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/data/lessonStorage.ts) để mọi bài học từng lưu từ phiên bản có OCR trước đây (kể cả vượt giới hạn nhập mới) vẫn mở lại và đọc bình thường.

## Các Phương Án Đã Cân Nhắc & Lý Do Bác Bỏ (Alternatives Considered)

### 1. Tiếp tục duy trì Tesseract.js In-Browser OCR
* **Ưu điểm:** Không cần backend, giữ được nút chụp ảnh trang sách trực tiếp.
* **Nhược điểm:** Nặng bundle/phụ thuộc, tăng bề mặt bảo trì cho UI, camera và bộ lọc OCR trong khi luồng dán văn bản đã giải quyết phần lớn nhu cầu cốt lõi.
* **Kết luận:** **Bác bỏ** cho phiên bản nền tảng hiện tại.

### 2. Chuyển sang Cloud Vision / OCR API ngay lúc này
* **Ưu điểm:** Độ chính xác cao hơn Tesseract.js.
* **Nhược điểm:** Chưa có API nguồn và hợp đồng dữ liệu thống nhất; đòi hỏi backend trung gian và ràng buộc quyền riêng tư trẻ em.
* **Kết luận:** **Hoãn** — chỉ cân nhắc tích hợp lại qua một hợp đồng API rõ ràng về sau nếu có nhu cầu thực tế.

## Hệ Quả & Trách Nhiệm Kỹ Thuật (Consequences)
- **Tích cực:**
  - Giảm mạnh số lượng tệp mã nguồn và phụ thuộc bên ngoài; bundle sạch và nhanh hơn.
  - Luồng nạp bài của phụ huynh đơn giản, dễ kiểm thử và đáng tin cậy.
- **Ràng buộc duy trì:**
  - Không thay đổi khóa lưu `tv1_active_lesson` hay schema đọc bài trong `lessonStorage.ts` làm gãy dữ liệu cũ của người dùng (`test/simplified_app.test.js` kiểm tra trực tiếp hành vi này).
