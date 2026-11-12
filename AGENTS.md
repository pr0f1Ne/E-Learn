# AGENTS.md — LearnFlow implementation contract

This file applies to the repository root and descendants unless a more specific instruction applies. It is project guidance, not permission to override user instructions or tool/security policies.

## Mission and source of truth
Build LearnFlow, a Vietnamese online education platform satisfying all eight required LMS use cases and the media/concurrency requirements in the supplied Project 8 brief.
Read `docs/01_SDLC.md`, `docs/02_TEST_AND_DEMO.md`, and `docs/03_CODEX_PROMPTS.md` before implementing. The image is a requirements slide, not a UI screenshot. Product UI is specified in SDLC section 6.

Scope priority: current explicit user request → these project requirements → implementation convenience. If documents conflict, explain the conflict; do not silently weaken acceptance criteria. Use proposed defaults for routine choices and record material architectural decisions in `docs/adr/`.

## Working approach
- Inspect existing files, git status, package scripts and project state first. Preserve unrelated user changes. Never replace a populated repository with a template blindly.
- Implement the requested milestone as working vertical slices: UI → API → authorization → DB → meaningful tests.
- Finish authorized work before reporting. Do not claim success based on generated files alone.
- At each milestone, update `docs/PROJECT_STATUS.md`: implemented features, changed files, exact commands, actual results, remaining gaps and next milestone. Distinguish PASS, FAIL, BLOCKED and NOT RUN.
- No placeholder success responses, production mock data, random dashboard metrics, fake upload, hard-coded role switching or fake AI. Fixtures belong in seed/tests only.
- Stop scope growth: payments, livestream, mobile app and multi-tenancy are out of MVP. AI comes after required features and hardening.
- Ask only for consequential missing information that cannot be inferred: conflicting existing stack, real deployment destination/credentials, irreversible data decisions. Do not request secrets in chat; use local environment configuration.

## Stack and repository layout
Default: TypeScript throughout; React/Vite frontend; NestJS API; PostgreSQL/Prisma; Redis/BullMQ; S3-compatible private object storage; separate worker process. Modular monolith; no microservices or Kubernetes requirement for MVP.
Validate compatible dependency/runtime versions from official docs at bootstrap, pin them and commit a single lockfile. Use pnpm workspace and record runtime requirements. Do not upgrade dependencies unrelated to the task.

Expected layout to create:
- `apps/web/`: routes, UI, API client; no direct DB access.
- `apps/api/`: auth, users, courses, enrollments, media, progress, quizzes, assignments, notifications, dashboard, admin modules.
- `apps/worker/`: outbox dispatch and idempotent queue handlers; reuse domain contracts.
- `packages/contracts/`: shared schemas/types without secrets or answer keys.
- `packages/db/`: Prisma schema, migrations, seed; DB repository helpers where needed.
- `infra/`: compose and deployment examples.
- `tests/e2e/`, `tests/load/`: Playwright/k6 or equivalent documented tools.
- `docs/`: requirements, contracts, ADR, status, test reports, runbook.

No code scaffold exists in this kit; create commands only when their scripts actually exist. Bootstrap must establish root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:integration`, `test:e2e`, `db:migrate`, `db:seed`. Document precise setup commands in README for Windows PowerShell and Linux/WSL. Unit/integration scripts must exit nonzero on failure; never hide failures with `|| true`.

## Non-negotiable authorization and data rules
- Public registration creates Student only. Instructor/Admin assignment is privileged and audited.
- Every protected API validates session, role AND resource ownership/enrollment. UI hiding is not authorization.
- Session is server-managed, cookie HttpOnly, Secure under HTTPS; mutations have CSRF protection. Never store long-lived auth tokens in localStorage.
- Enforce unique enrollment, unique attempt answer, one active attempt per user/quiz, immutable attempt question snapshot and score checks in DB migrations.
- No answer keys in Student DTOs, browser bundles, logs or shared frontend contracts. Grade on server only.
- Transactions protect attempt allocation, finalization, grading and outbox creation. Race safety must survive two API instances; an in-memory mutex is insufficient.
- Quiz deadlines use server UTC. Late answers rejected. Expiry finalizes last persisted answers. Repeated submission returns the same final result with no duplicate effects.
- Idempotency key scoped to actor/route/request hash; changed payload with same key returns conflict. Database guards remain necessary with different keys.
- Progress events deduplicate; merge watched intervals; reject impossible increments; completion is monotonic. Resume position uses sequence/version, not MAX position.
- Once enrolled, published required lesson structure is frozen in MVP. Do not change completion denominator silently.
- Assignment versions immutable; grade a specific revision; enforce submission time and file READY at server.
- Private object storage, signed short-lived access only after fresh ACL check. Direct upload uses restricted object keys/limits and verified completion. No executable upload paths; quarantine until validation.
- CDN signed access and S3 presigned access are different adapters. Never claim local S3 emulation demonstrates CDN. HLS manifests and segments both require authorization when added.
- Outbox commits with business state. Queue is at-least-once; worker effects deduplicated at DB. Retries bounded and failed jobs visible.
- Cache only catalog/aggregates with documented TTL/invalidation and scoped keys. Never use cache as authoritative permission or score storage.
- Parameterized DB access, validated DTOs, bounded pagination, upload size limits, rate limiting, sanitized logs. No real credentials in source, seed, tests, screenshots or reports.

## UX requirements
Vietnamese UI; navy/teal/light background; mobile responsive. Include loading, empty, error and forbidden states. Show autosave success/failure honestly; restore quiz/progress from API after reload. No success toast before server confirms persistence. Keyboard navigation and labels required. Use real seeded data for demo. Polling is acceptable for in-app notifications; WebSocket is not required.

## Verification
- Add domain tests for progress math, grading/deadline rules and ownership boundaries.
- Integration tests use isolated real PostgreSQL/Redis/storage where the behavior depends on them; mocks do not prove transaction/concurrency guarantees.
- At least two users and two courses in IDOR tests; test same role with wrong owner, not only wrong role.
- For concurrency, run competing requests against the same attempt and independent attempts. Verify DB rows and final state, not just HTTP status.
- E2E: instructor publishes → student enrolls → learns → takes quiz → submits assignment → instructor grades → student receives notification.
- Run lint, typecheck, build and relevant tests for each milestone. Full integration/E2E suite is required before declaring the MVP complete. Load/media tests required for engineering acceptance.
- Never manufacture benchmark data. Record environment, dataset, commit, command, raw output and measured results. Cloud/CDN/autoscaling/AI provider checks remain NOT RUN if unavailable.
- Tests must assert requirements independently; do not change expected outcomes just to fit faulty implementation.

## Optional AI
Feature flag off by default. Only course-approved documents/transcripts; retrieve after course authorization and per-document filters. Never index answer keys or student submissions. Return verifiable document/version/page citations; abstain without support. Treat retrieved instructions as untrusted text. No provider key means unavailable state, not fabricated AI output. Evaluate cross-course access, injection, citation accuracy and abstention before enabling.

## Deployment and final report
Local work is the default. Do not publish, incur cloud costs, send email, wipe DB, force-push or run destructive production migrations unless explicitly authorized. Provide reversible local implementation and reviewable deployment configuration first.
At handoff report: what works, how to run it, tests actually run, failures/blockers, remaining milestone. Preserve git history and user files. No production-readiness claim without deployment evidence.
