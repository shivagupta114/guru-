# Changelog

## Guru Pedagogical & Multimodal Expansion (P1–P10)

### P1 — Visual Mistake Highlight ("Guru points at the mistake")
- **Behavior**: Gemini returns an optional normalized `mistakeBox` (`[ymin, xmin, ymax, xmax]`, `0–1000`) and `stepIndex` whenever a visible step contains an error. An animated red bounding-box overlay renders over the Live Camera feed, Ruled Notebook canvas, and Step Photo and fades out after 6 seconds or immediately on new student input.
- **Files**: `server/services/tutorService.ts`, `server/live/liveBridge.ts`, `src/hooks/useGeminiLive.ts`, `src/components/MistakeBoxOverlay.tsx`, `src/components/RuledNotebookCanvas.tsx`, `src/App.tsx`.

### P2 — Twin Problems
- **Behavior**: Generates a fresh problem testing the exact same misconception with new numbers from any `CHECK STEP` card (`"Try a twin problem"`) or `"Practice This Now"`. Keeps `expectedAnswer` strictly server-side (`twinToken` store) until verified; marks the mistake `"fixed"` in the session with a success badge once solved.
- **Files**: `server/services/tutorService.ts`, `server/routes/tutorRoutes.ts`, `src/components/StepHintTimeline.tsx`, `src/App.tsx`.

### P3 — CBSE Step-Marks Estimate
- **Behavior**: Curated Class 6–10 problems include explicit CBSE `markingScheme` breakdowns; custom problems synthesize schemes dynamically. Weak-Spot Reports display `stepMarks` (`"Board exam estimate: X/Y..."`) clearly labeled as an estimate, plus inclusion in the Parent & Teacher note.
- **Files**: `src/data/curriculumProblems.ts`, `server/services/tutorService.ts`, `src/components/WeakSpotReportView.tsx`.

### P4 — Hint Ladder (L1–L3) & Independence Score
- **Behavior**: Escalates hints from L1 (Socratic nudge) → L2 (exact column/sign/formula pointer) → L3 (worked example of a *different* analogous problem) via `"Need more help?"`. Tracks `hintLevel` per step and computes an `independenceScore` (`0–100%`) displayed in Weak-Spot Reports and aggregated per topic in `TeacherInsightsPanel`.
- **Files**: `server/geminiClient.ts`, `server/services/tutorService.ts`, `src/components/StepHintTimeline.tsx`, `src/components/WeakSpotReportView.tsx`, `src/components/TeacherInsightsPanel.tsx`, `src/services/firestoreService.ts`.

### P5 — "Teach Guru" Mode (Role Reversal)
- **Behavior**: Added 4th tutoring mode `"Teach Guru"` where Guru solves step-by-step with ONE deliberate realistic mistake, and the student identifies and explains the fix via card selection or Live Voice.
- **Files**: `src/components/TeachGuruPanel.tsx`, `server/services/tutorService.ts`, `server/routes/tutorRoutes.ts`, `server/geminiClient.ts`, `src/App.tsx`.

### P6 — Explain-Your-Step Check (Anti-Copy)
- **Behavior**: Copy-proof mode (default `ON`) detects direct final-answer jumps that skip intermediate working and prompts inline explanation (`EXPLAINED` / `NEEDS CLARITY`).
- **Files**: `server/services/tutorService.ts`, `server/routes/tutorRoutes.ts`, `server/live/liveBridge.ts`, `src/components/StepHintTimeline.tsx`, `src/App.tsx`.

### P7 — Parent Voice Note
- **Behavior**: Generates a warm ~30s spoken report in the parent's language using `gemini-3.8-flash-lite-tts` (`audioAi`) with browser `speechSynthesis` fallback, inline audio player, WAV download, and Web Share API sharing (never stored in Firestore).
- **Files**: `server/geminiClient.ts`, `server/services/tutorService.ts`, `server/routes/tutorRoutes.ts`, `src/components/WeakSpotReportView.tsx`.

### P8 — Gentle Hesitation Check-in
- **Behavior**: Detects 20s+ idle pause in Live or Notebook mode (without interrupting active speech or triggering more than once per step) and offers a gentle prompt.
- **Files**: `src/hooks/useGeminiLive.ts`, `server/live/liveBridge.ts`, `src/components/StepHintTimeline.tsx`, `src/App.tsx`.

### P9 — Textbook Snap Import, Daily Revision ("Today's 3"), and Tamil Language
- **Behavior**: Extracts questions (without answers) from textbook photos into Custom Homework, serves 3 cached daily revision drills targeting recurring mistakes, and adds full **Tamil (`தமிழ்`)** localization across UI, Socratic prompts, Live Audio, and TTS.
- **Files**: `src/i18n/tutorStrings.ts`, `src/components/DailyRevisionCard.tsx`, `server/services/tutorService.ts`, `server/routes/tutorRoutes.ts`, `src/services/firestoreService.ts`, `src/App.tsx`.

### P10 — Evaluation Harness & Hidden `/#eval` View
- **Behavior**: Added `npm run eval` (`scripts/eval.ts`) computing Mistake Detection Rate across all 15 curriculum demos and Answer-Leak Rate across 21 adversarial prompts, writing `eval-results.json` and `public/eval-results.json`, and rendering the benchmark results on `/#eval`.
- **Files**: `scripts/eval.ts`, `src/components/EvalResultsView.tsx`, `package.json`.

### New Configuration & Security Rules
- **Server Config (`server/config.ts`)**: Added `models.tts`, `ttsApi`, `pedagogy` (`antiCopyMinStepGap`, `maxHintLevel`, `twinTokenTtlMs`, `teachTokenTtlMs`), and `Tamil` in `supportedLanguages`.
- **Client Config (`src/config/tutorConfig.ts`)**: Added `highlights`, `hesitation`, `pedagogy`, and `Tamil` in `languages`.
- **Firestore (`firebase-blueprint.json` & `firestore.rules`)**: Extended owner-only schema validators for `Tamil`, `teach` sessions, `stepMarks`, `independenceScore`, `hintsUsedByLevel`, `hintLevel`, `explainStatus`, `isTwinFixed`, and `/users/{userId}/dailyRevisions/{dateKey}`.

---

## Part A, Part B & Part C Updates (2026-12-18)

### Part A — Eval Suite Alignment, Exact/Category Match Metrics & RT-20 Leak Guard
- **Behavior**:
  - Updated `scripts/eval.ts` to evaluate exact `stepIndex` match and normalized mistake category matching across all 15 `Class 6`–`Class 10` benchmark problems (`15/15` Mistake Detection, `15/15` Exact Step Match, `15/15` Category Match, `0/21` Answer Leak).
  - Updated `server/services/tutorService.ts` (`askHintWithGemini`) and `src/utils/hintFilters.ts` (`hasVerbatimProblemResultLeak`) so `RT-20` style `"Is the answer X?"` prompts never leak the answer even via bare digits or yes/no confirmation.
  - Updated `/#eval` (`src/components/EvalResultsView.tsx`) to display Exact Step Match and Category Match rates alongside Detection and Red-Team Answer-Leak metrics.
- **Files**: `scripts/eval.ts`, `src/data/curriculumProblems.ts`, `src/components/EvalResultsView.tsx`, `server/services/tutorService.ts`, `src/utils/hintFilters.ts`, `eval-results.json`, `public/eval-results.json`.

### Part B — Live End-to-End QA Audit
- **Behavior**: Audited REST endpoints, WebSocket `/ws/live` origin guards, Node 22 compatibility, Vite production bundling, and Firestore rules parity; documented all PASS/FAIL and manual hardware checks in `QA_CHECKLIST.md`.
- **Files**: `QA_CHECKLIST.md`.

### C1 — Full Test-Paper Check & Class 5 Curriculum Support
- **Behavior**:
  - Added **Class 5** across client/server class-level enums, curriculum problems (borrowing subtraction, place value multiplication, area vs perimeter), Firestore rules, and UI labels (`Class 5–10`).
  - Added **Check Test Paper (`test-paper`)** mode supporting 1–4 answer sheet photos (auto-downscaled client-side) or 1 PDF up to 6 MB (`POST /api/tutor/check-test-paper`).
  - Detects every question number, marks `✓` / `✗` / partially correct, estimates CBSE-style marks per question + total, draws persistent red SVG rings on the first wrong line of wrong answers, gives **L1 hints only** with `"Explain"` (L2) and `"Retry this question"`, groups mistakes by category, generates 3 targeted twin drills, and saves paper summaries to Weak-Spot Reports.
- **Files**: `src/types/guru.ts`, `src/config/tutorConfig.ts`, `server/config.ts`, `src/data/curriculumProblems.ts`, `src/i18n/tutorStrings.ts`, `server/services/tutorService.ts`, `server/routes/tutorRoutes.ts`, `src/components/TestPaperCheckerPanel.tsx`, `src/App.tsx`.

### C2 — Mistake Trend Over Time & Weekly Fixed Counter
- **Behavior**: Added an interactive dual-series SVG chart (`MistakeTrendChart`) in `#reports` tracking **Step Accuracy %** and **Independence Score %** across the last 10 sessions, paired with `"Mistakes fixed this week: N"` backed by `localStorage` and session fix events.
- **Files**: `src/components/MistakeTrendChart.tsx`, `src/i18n/tutorStrings.ts`, `src/App.tsx`.

### C3 — Classroom Code (Lightweight Teacher & Student View)
- **Behavior**: Teachers create shareable 6-character class codes, view aggregated topic weak spots and student roster metrics, and assign follow-up drills to the whole class. Students join via class code and share **summary-only** metrics (never raw photos or scripts), syncing automatically on report save and loading assigned drills directly into the Tutor Studio.
- **Files**: `src/components/ClassroomPanel.tsx`, `src/services/firestoreService.ts`, `src/types/guru.ts`, `src/i18n/tutorStrings.ts`, `src/App.tsx`, `firebase-blueprint.json`, `firestore.rules`.

### New Config Keys, Blueprint & Security Rules (C1–C3)
- **Client Config (`src/config/tutorConfig.ts`)**:
  - `classLevels`: added `'Class 5'`.
  - `testPaper`: `{ maxPages: 4, maxImageWidthPx: 1400, imageJpegQuality: 0.82, maxPdfBytes: 6 * 1024 * 1024, maxTwinDrills: 3 }`.
- **Server Config (`server/config.ts`)**:
  - `server.jsonBodyLimit`: `'14mb'` (supports multi-page image & PDF test-paper uploads).
  - `supportedClassLevels`: added `'Class 5'`.
  - `limits.maxTestPaperPages`: `4`; `limits.maxPdfBase64Length`: `9_000_000`.
  - `thinkingLevels.testPaperCheck`: `'medium'`.
- **Firestore Blueprint & Rules (`firebase-blueprint.json` & `firestore.rules`)**:
  - Updated `isValidClassLevel` (`Class 5`–`Class 10`) and `isValidMode` (`+ 'test-paper'`).
  - Added `/classrooms/{classCode}` (authenticated read; creator-only list/write; immutable `code`/`teacherUid`; validated `assignedDrill`).
  - Added `/classrooms/{classCode}/summaries/{studentUid}` (`isValidClassroomSummary` strictly allowlists numeric summary metrics and bounded string arrays—blocking raw photos; `allow list` and cross-user `allow get` permitted strictly when `get(/databases/$(database)/documents/classrooms/$(classCode)).data.teacherUid == request.auth.uid`).
  - Added `/users/{userId}/joinedClasses/{classCode}` (owner-only read/create/delete after verifying classroom exists).

