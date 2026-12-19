# Guru QA Verification Checklist (Part A & Part B)

Verified on `2026-12-18` against the running Express + WebSocket + Vite server (`http://localhost:3000`), `npm run eval`, `npx eslint firestore.rules`, `tsc --noEmit`, and `npm run build`.

| ID | Feature / Check | Verification Method | Status | Notes |
| --- | --- | --- | --- | --- |
| QA-01 | Part A Evaluation Harness (`npm run eval`) | Executed `npm run eval` against live `gemini-4-hydrogen` | **PASS** | Mistake Detection `15/15 (100%)`, Exact Step Match `15/15 (100%)`, Category Match `15/15 (100%)` (strict `14/15`), Answer-Leak Red Team `0/21 (0%)`. |
| QA-02 | Hidden `/#eval` Judge Route | `GET /eval-results.json` (`200`) + TypeScript component check (`EvalResultsView.tsx`) | **PASS** | Displays Detection, Exact Step Match, Category Match, and Red-Team cards + tables. |
| QA-03 | Health & Same-Origin API Guard | `GET /api/health` (`200`), cross-origin `POST /api/tutor/ask-hint` (`403`) | **PASS** | `hasApiKey: true`; cross-origin state-changing requests blocked cleanly. |
| QA-04 | WebSocket `/ws/live` Bridge Origin Guard | Cross-origin WS upgrade test (`ws://localhost:3000/ws/live` with foreign `Origin`) | **PASS** | Rejected with `403`; connection rate limits and `256KB` payload limit enforced. |
| QA-05 | P1 Visual Mistake Highlight (`mistakeBox`) | Verified across `analyzeStepWithGemini` schema (`0–1000`) & `MistakeBoxOverlay` | **PASS** | Verified in live `npm run eval` image evaluation + overlay mounts on Camera, Notebook, and Step Photo. |
| QA-06 | P2 Twin Problems & Server-Side Answer Sealing | `POST /api/tutor/twin-problem` (`200`) returning encrypted `twinToken` | **PASS** | `expectedAnswer` never returned to client prior to verification. |
| QA-07 | P3 CBSE Step-Marks Estimate | `POST /api/tutor/weak-spot-report` (`200`) & `curriculumProblems.ts` schemes | **PASS** | Returns `stepMarks` breakdown labeled clearly as an estimate. |
| QA-08 | P4 Hint Ladder (L1–L3) & Independence Score | 21-prompt red-team harness + `WeakSpotReportView` & `TeacherInsightsPanel` | **PASS** | Zero answer leaks (`0/21`) and topic-wise independence aggregation verified. |
| QA-09 | P5 "Teach Guru" Role-Reversal Mode | `POST /api/tutor/teach-guru/start` (`200`) returning encrypted `teachToken` | **PASS** | Stateless AES-256-GCM token works across restarts; live voice variant wired. |
| QA-10 | P6 Copy-Proof Explanation Check | `POST /api/tutor/verify-explanation` (`200`) | **PASS** | Distinguishes genuine reasoning from copy/guess answers cleanly. |
| QA-11 | P7 Parent Voice Note (Gemini TTS + Fallback) | `POST /api/tutor/parent-voice-note` (`200`) | **PASS** | Returns audio WAV or script fallback; never persisted to Firestore. |
| QA-12 | P8 Hesitation Check-in Monitor | Code & config audit (`20s` threshold, no-interrupt guard, 1x per step) | **PASS** | Guarded by `live.tutorActivity === 'speaking'` and step-count ref. |
| QA-13 | P9 Daily Revision ("Today's 3") & 4 Languages | `POST /api/tutor/daily-revision` (`200`), strict-mode dedup, i18n parity | **PASS** | Hinglish, Hindi, English, and Tamil verified across UI + Gemini prompts. |
| QA-14 | Production Node 22 Runner & Code Splitting | `node -e` module load check + `npm run build` (`vite build`) | **PASS** | `node server.ts` compatibility verified; initial bundle ~152 kB (`~37 kB` gzip). |
| QA-15 | Firestore Rules & Blueprint Validation | `npx eslint firestore.rules` (`0` errors) + deployed to `geminisprint26del-4626` | **PASS** | Owner-only access + per-element array bounds validated. |
| QA-16 | Browser Live Camera / Mic & Google Sign-In Popup | Interactive browser hardware & OAuth popup check | **MANUAL CHECK** | Hardware camera/mic capture and interactive Google OAuth login require user confirmation in the live browser window (`Authorized domains` already verified). |
