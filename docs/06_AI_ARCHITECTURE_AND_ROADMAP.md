# 06. Đặc tả Kiến trúc AI & Lộ trình Triển khai (LearnFlow AI v2)

Tài liệu này đặc tả kiến trúc tích hợp AI toàn diện cho hệ thống **LearnFlow — University Web Portal & LMS (UET Edition)**, bao phủ cả 3 hướng phát triển trọng tâm:
- **Hướng A (RAG Gia sư Học liệu):** Hỏi đáp theo ngữ cảnh lớp học phần dựa trên 33+ tài liệu PDF giáo trình, Syllabus và trích dẫn số trang chính xác (`pgvector`).
- **Hướng B (Instructor Copilot):** Sinh câu hỏi Quiz định dạng GIFT Moodle / QTI từ PDF, gợi ý chấm bài Assignment theo Rubric và tóm tắt thảo luận lớp học.
- **Hướng C (Agentic Assistant Production-ready):** Lưu lịch sử hội thoại bền vững, phản hồi **SSE Streaming**, bảo mật Human-in-the-Loop ở phía server (`confirmationId`), và nâng cấp điều phối sang **LangGraph.js Multi-Agent**.

---

## 1. Mục tiêu & Nguyên tắc Thiết kế

1. **Giữ gọn Monorepo TypeScript:** Toàn bộ lõi AI chạy ngay trong `apps/api` (NestJS 12) và `apps/worker` (BullMQ), tận dụng PostgreSQL 17 (`pgvector`), Redis 8 và MinIO S3 sẵn có — không phát sinh thêm dịch vụ Vector DB hay backend Python riêng cho lõi LMS.
2. **Zero-Trust RBAC & Liêm chính Học thuật:**
   - Mọi công cụ (tool) đều bị kiểm soát quyền theo vai trò `ADMIN > INSTRUCTOR > STUDENT` ở tầng Executor.
   - Hành động nhạy cảm (như `reset_student_quiz_attempts`) bắt buộc xác nhận thông qua `confirmationId` lưu phía server có thời hạn (TTL), tuyệt đối không tin `args` gửi lại từ trình duyệt.
   - Chặn hỗ trợ giải đáp câu hỏi khi sinh viên đang có lượt thi `QuizAttempt` ở trạng thái `IN_PROGRESS`.
3. **Graceful Degradation (Hoạt động cả khi ngoại tuyến / thiếu API Key):**
   - Khi có `GEMINI_API_KEY`: chạy Gemini (`@google/genai` / LangGraph) với streaming và function calling.
   - Khi thiếu key, hết quota hoặc trong môi trường CI/Unit Test: tự động chuyển về `LOCAL_FALLBACK` (`learnflow-local-intent-router-v1`) nhưng vẫn giữ nguyên lịch sử DB, SSE stream và cơ chế xác nhận an toàn.

---

## 2. Kiến trúc Tổng thể (Target Architecture — Pha 1 đến Pha 4)

```mermaid
flowchart TD
    Web["React 19 Web App\n(AiAssistantWidget + Course Workspace AI Buttons)"]
    SSE["POST /api/v1/ai/chat/stream (SSE)\nGET /api/v1/ai/conversations\nPOST /api/v1/ai/confirm"]
    Sup["Supervisor Agent (LangGraph.js)\nPhân loại ý định & điều phối State"]

    Ops["PortalOpsAgent\n(14 Tools LMS + UI Actions + HITL)"]
    Rag["RagTutorAgent\n(pgvector Search + Trích dẫn trang PDF)"]
    Copilot["InstructorCopilotAgent\n(Quiz GIFT + Chấm Assignment + Tóm tắt)"]
    Advisor["AcademicAdvisorAgent\n(Cây CTĐT CN8 + Tiên quyết + CPA)"]

    PG[("PostgreSQL 17 + pgvector\n• ai_conversations / ai_messages\n• ai_pending_actions\n• ai_document_chunks (vector 768)")]
    Worker["apps/worker (BullMQ)\nClamAV -> PDF Extract -> Chunk -> Gemini Embedding"]
    MinIO[("MinIO S3\n33+ Giáo trình PDF")]

    Web --> SSE --> Sup
    Sup --> Ops
    Sup --> Rag
    Sup --> Copilot
    Sup --> Advisor

    Ops --> PG
    Rag --> PG
    Copilot --> PG
    Advisor --> PG
    MinIO --> Worker --> PG
```

---

## 3. Thiết kế Dữ liệu (Database Schema — PostgreSQL 17 + `pgvector`)

### 3.1. Hạ tầng PostgreSQL (`infra/compose.yaml`)
- Sử dụng image `pgvector/pgvector:pg17` thay cho `postgres:17.6-alpine`.
- Migration kích hoạt extension `CREATE EXTENSION IF NOT EXISTS vector;` (bọc `DO $$ ... EXCEPTION ... END $$` hoặc chạy trực tiếp trên `pgvector:pg17` để tương thích tốt).

### 3.2. Các bảng mới trong Prisma (`packages/db/prisma/schema.prisma`)

| Bảng | Mục đích | Trường chính |
| :--- | :--- | :--- |
| `ai_conversations` | Lưu phiên hội thoại AI của từng người dùng | `id`, `user_id`, `course_id?`, `title`, `created_at`, `updated_at` |
| `ai_messages` | Lưu từng tin nhắn user / assistant kèm trace | `id`, `conversation_id`, `role` (`USER`/`ASSISTANT`), `content`, `provider`, `model`, `tool_calls` (Json), `citations` (Json), `ui_action` (Json), `created_at` |
| `ai_pending_actions` | Lưu hành động chờ xác nhận (Human-in-the-Loop) phía server | `id` (`confirmationId`), `user_id`, `conversation_id?`, `tool_name`, `args` (Json), `title`, `description`, `status` (`PENDING`/`CONFIRMED`/`CANCELLED`/`EXPIRED`), `expires_at`, `resolved_at` |
| `ai_document_chunks` *(Pha 2)* | Lưu đoạn văn bản PDF và vector embedding cho RAG | `id`, `course_id`, `media_asset_id`, `page_number`, `chunk_index`, `content`, `embedding` (`vector(768)`), `created_at` |

---

## 4. Đặc tả API & Giao thức SSE Streaming (Pha 1)

### 4.1. Danh sách Endpoint (`/api/v1/ai/*`)

| Method & Path | Chức năng | Ghi chú bảo mật |
| :--- | :--- | :--- |
| `GET /api/v1/ai/status` | Kiểm tra provider (`GEMINI` / `LOCAL_FALLBACK`), model, danh sách tools theo role | Yêu cầu Session Cookie |
| `GET /api/v1/ai/conversations` | Liệt kê 20 cuộc hội thoại gần nhất của user hiện tại | Lọc nghiêm ngặt theo `userId = session.user.id` |
| `GET /api/v1/ai/conversations/:id` | Lấy chi tiết lịch sử tin nhắn & pending confirmation của 1 hội thoại | 404/403 nếu không phải chủ sở hữu |
| `DELETE /api/v1/ai/conversations/:id` | Xóa một cuộc hội thoại của user | Yêu cầu CSRF Token |
| `POST /api/v1/ai/chat` | Gửi tin nhắn dạng JSON đồng bộ (tương thích ngược) | Yêu cầu CSRF + Redis rate limit (30 req / 5 phút) |
| `POST /api/v1/ai/chat/stream` | Gửi tin nhắn và trả kết quả theo **SSE (`text/event-stream`)** | Yêu cầu CSRF + Redis rate limit |
| `POST /api/v1/ai/confirm` | Xác nhận hoặc hủy hành động chờ duyệt bằng `confirmationId` | Server tra `ai_pending_actions` theo `id` + `userId` + `status=PENDING` + chưa hết hạn |

### 4.2. Giao thức sự kiện SSE (`POST /api/v1/ai/chat/stream`)

Mỗi sự kiện có định dạng chuẩn `event: <type>\ndata: <json>\n\n`:

| Event Type | Payload JSON | Ý nghĩa trên UI |
| :--- | :--- | :--- |
| `meta` | `{ conversationId, provider, model }` | Gắn `conversationId` ngay khi tạo mới hội thoại |
| `status` | `{ message }` | Hiển thị tiến trình đang xử lý (VD: *"Đang gọi công cụ get_my_transcript..."*) |
| `tool` | `AiToolExecutionView` | Hiển thị chip tool call ngay khi hoàn tất |
| `delta` | `{ text }` | Nối từng đoạn chữ vào bong bóng chat theo thời gian thực |
| `done` | `AiChatResponse` | Hoàn tất lượt trả lời, kèm `conversationId`, `messageId`, `uiAction`, `pendingConfirmation` |
| `error` | `{ message }` | Thông báo lỗi thân thiện khi stream gián đoạn |

---

## 5. Lộ trình Triển khai 4 Pha

### Pha 1 — Nền tảng Production & Bảo mật HITL (Hướng C) `[ĐÃ HOÀN THÀNH]`
- [x] Thiết lập đặc tả kiến trúc AI (`docs/06_AI_ARCHITECTURE_AND_ROADMAP.md`).
- [x] Cập nhật `infra/compose.yaml` sang `pgvector/pgvector:pg17`.
- [x] Tạo Prisma migration cho `ai_conversations`, `ai_messages`, `ai_pending_actions`.
- [x] Chuẩn hóa `@learnflow/contracts` cho hội thoại, `confirmationId` và SSE stream events.
- [x] Nâng cấp `AiAgentService` & `AiController`:
  - Lưu lịch sử chat vào PostgreSQL (không mất khi reload).
  - Bảo mật `/ai/confirm` bằng `confirmationId` (TTL 10 phút, kiểm tra chủ sở hữu & trạng thái `PENDING`, hỗ trợ `decision: 'CONFIRM' | 'CANCEL'`).
  - Hỗ trợ `POST /api/v1/ai/chat/stream` (SSE Streaming với Gemini `streamGenerateContent` và Local Fallback streaming).
- [x] Nâng cấp `AiAssistantWidget.tsx`: hiển thị stream realtime, chuyển đổi/tạo mới/xóa lịch sử hội thoại, xác nhận bằng `confirmationId`.
- [x] Bổ sung Unit Tests cho persistence, confirmation security và streaming.

### Pha 2 — Pipeline Index PDF & RAG Gia sư Học liệu (Hướng A) `[ĐÃ HOÀN THÀNH]`
- [x] Tạo bảng `ai_document_chunks` (`vector(768)`) + HNSW index.
- [x] Tích hợp tự động index PDF trong `apps/worker/src/media-worker.ts` sau khi PDF đạt trạng thái `READY`.
- [x] Xây dựng `pdf-rag-indexer.ts` (tách text theo trang -> chunk 800 ký tự, overlap 150 -> `gemini-embedding-001`) + lệnh `pnpm ai:reindex` cho 33 PDF đã seed.
- [x] Thêm tool `search_course_materials` trả về đoạn trích kèm `mediaAssetId` & `pageNumber` để UI hiển thị thẻ trích dẫn trang PDF.
- [x] Siết chặt cơ chế chống gian lận (khóa cả câu hỏi tra cứu kiến thức) trong lúc có `QuizAttempt.status = IN_PROGRESS`.

### Pha 3 — LangGraph.js Multi-Agent Orchestration (Kết nối A + C) `[ĐÃ HOÀN THÀNH]`
- [x] Cài đặt `@langchain/langgraph`, `@langchain/core`.
- [x] Xây dựng đồ thị trạng thái `StateGraph` (`AiLangGraphOrchestrator`): `Supervisor` -> `RagTutor` + `AcademicAdvisor` -> `Synthesizer` xử lý được cả câu hỏi ghép đa tác vụ.
- [x] Bổ sung tool tư vấn lộ trình tín chỉ CN8 (`recommend_cn8_study_plan`) đối chiếu tiên quyết + lịch lớp mở chống trùng giờ + giới hạn 24 TC.

### Pha 4 — Instructor Copilot (Hướng B) `[ĐÃ HOÀN THÀNH]`
- [x] **Sinh đề Quiz GIFT từ PDF:** Endpoint `POST /api/v1/ai/courses/:courseId/generate-gift` + thanh công cụ AI tích hợp thẳng vào `GiftConverterTool` (`Convert GIFT Moodle` / `GIFT to QTI`).
- [x] **Gợi ý chấm Assignment theo Rubric:** Endpoint `POST /api/v1/ai/assignments/:assignmentId/suggest-grade` + nút `✨ AI gợi ý chấm theo Rubric` trong `AssignmentEditor`.
- [x] **Tóm tắt Discussions:** Endpoint `POST /api/v1/ai/courses/:courseId/discussions/:discussionId/summarize` + nút `✨ AI tóm tắt` ngay trên từng chủ đề trong tab `Discussions`.

---

## 6. Tiêu chí Nghiệm thu Chung
- Toàn bộ 5 gói monorepo đạt 0 lỗi khi chạy `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
- Không có dữ liệu liên lớp (cross-course) hoặc liên người dùng (cross-user) rò rỉ qua RAG hoặc lịch sử hội thoại.
- Toàn bộ thao tác ghi dữ liệu quan trọng qua AI đều ghi nhận `AuditLog` và tuân thủ đúng RBAC hiện hữu của LearnFlow.
