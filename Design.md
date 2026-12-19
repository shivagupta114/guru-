# Guru — Design & Architecture Documentation

**Tagline:** *An AI tutor that watches you solve, not solves for you.*  
**Target Audience:** Indian Class 6–10 Maths Students (CBSE / NCERT & State Boards), Parents, and Teachers.

---

## 1. Core Product Philosophy

Most homework apps immediately return the final answer, encouraging passive copying rather than conceptual mastery. **Guru** flips the workflow:
1. **Watches each working step** via live phone/webcam, an interactive digital ruled notebook, or step-by-step photo uploads.
2. **Points directly at the failing line (P1)** using a visual red bounding-box overlay (`mistakeBox`) over the camera video, notebook canvas, or uploaded photo.
3. **Escalates gently with an L1–L3 Hint Ladder (P4)** — Socratic nudge → column/sign pointer → worked example of a *different* analogous problem — never revealing the student's final answer.
4. **Guards against answer copying (P6)** via Copy-proof mode (`"Answer toh likh diya — batao yeh kaise aaya?"`) and flips roles with **Teach Guru (P5)** so students catch Guru's deliberate mistakes.
5. **Reinforces weak spots with Twin Problems (P2)** & **Today's 3 Daily Revision (P9)** in **Hinglish**, **Hindi**, **English**, and **Tamil (P9)**.
6. **Closes every session with a Weak-Spot Report** featuring **CBSE Step-Marks Estimates (P3)**, **Independence Scores (P4)**, and a **Parent Voice Note (P7)** via Gemini TTS.

---

## 2. System Architecture & File Map

### Centralized Configuration
- `server/config.ts` (`GURU_SERVER_CONFIG`): Single source of truth for Gemini model names (`gemini-4-hydrogen`, `gemini-4-live`, `gemini-3.8-flash-lite-tts`), Live API audio/video MIME types, thinking levels (`low` / `medium`), pedagogy rules (`antiCopyMinStepGap`, `maxHintLevel`), payload limits, and retry settings.
- `src/config/tutorConfig.ts` (`GURU_CLIENT_CONFIG`): Single source of truth for client audio rates (`16000` Hz / `24000` Hz), 1 FPS video frames, visual highlight fade duration (`6000` ms), hesitation idle threshold (`20000` ms), notebook geometry, languages (`Hinglish`, `Hindi`, `English`, `Tamil`), and Firestore query bounds.

### Backend (`server.ts` & `server/*`)
- `server.ts`: Express + HTTP + Vite middleware entry point on port `3000`.
- `server/logger.ts`: Structured JSON `INFO` logger (`logFunctionCall`, `logGenAiCall`) automatically redacting inline base64 media (`stripInlineData`).
- `server/geminiClient.ts`: Shared `GoogleGenAI` clients (`ai`, `v1beta` `liveAi`, `v1beta` `audioAi`), `buildSocraticSystemInstruction`, input sanitizers, and `withRetry`.
- `server/services/tutorService.ts`: Gemini business logic + strict JSON schemas + ephemeral server-only stores for Twin `expectedAnswer` and Teach Guru `mistakeStepNumber`.
- `server/routes/tutorRoutes.ts`:
  - `GET /api/health`
  - `POST /api/tutor/analyze-step`: Returns `stepIndex`, `mistakeBox`, `explainRequired`, `twinSolved`.
  - `POST /api/tutor/ask-hint`: Supports L1–L3 Hint Ladder.
  - `POST /api/tutor/twin-problem` & `POST /api/tutor/verify-twin`: Keeps `expectedAnswer` strictly server-side until solved.
  - `POST /api/tutor/weak-spot-report`: Outputs CBSE `stepMarks` estimate + `independenceScore`.
  - `POST /api/tutor/teach-guru/start` & `POST /api/tutor/teach-guru/check`: Role-reversal mode.
  - `POST /api/tutor/verify-explanation`: Copy-proof explanation check.
  - `POST /api/tutor/parent-voice-note`: Gemini TTS (`gemini-3.8-flash-lite-tts`) WAV audio synthesis.
  - `POST /api/tutor/textbook-import` & `POST /api/tutor/daily-revision`: Textbook snap import & Today's 3 drills.
- `server/live/liveBridge.ts`: WebSocket bridge at `/ws/live` for `gemini-4-live` with `box`, `stepIndex`, `explainRequired` on `logStepObservation`, plus `teach` mode and hesitation check-in context updates.

### Frontend (`src/*`) & Evaluation (`scripts/eval.ts`)
- `src/App.tsx`: Main workspace coordinating 4 modes (`Ruled Notebook`, `Live Camera`, `Photo-per-Step`, `Teach Guru`), Copy-proof toggle, Twin drills, Hint Ladder, Hesitation monitor, Daily Revision, Textbook Snap Import, and hidden `/#eval` route.
- `src/components/MistakeBoxOverlay.tsx`: Animated red highlight overlay over Live Camera, Ruled Notebook, and Step Photo.
- `src/components/TeachGuruPanel.tsx`, `src/components/DailyRevisionCard.tsx`, `src/components/EvalResultsView.tsx`.
- `scripts/eval.ts`: Evaluation harness (`npm run eval`) writing `eval-results.json` & `public/eval-results.json`.

---

## 3. Database Schema & Security (`firebase-blueprint.json` & `firestore.rules`)

All data is persisted in Cloud Firestore (`ai-studio-395dae5c-0224-439c-886b-ccac7c7c3ea7`) and isolated per verified Google Sign-In user:
1. `users/{userId}`: Student class level (`Class 6`–`Class 10`) and preferred language (`Hinglish`, `Hindi`, `English`, `Tamil`).
2. `users/{userId}/dailyRevisions/{dateKey}`: Cached Today's 3 daily revision drills and completion status.
3. `sessions/{sessionId}`: Active/completed problem sessions (`solve` | `teach`, `copyProofMode`, `teachCaught`, `teachAttempts`).
4. `sessions/{sessionId}/steps/{stepId}`: Step logs including `stepIndex`, `hintLevel`, `explainRequired`, `explainStatus`, and `isTwinFixed`.
5. `weakSpotReports/{reportId}`: Diagnostic reports including `stepMarks`, `independenceScore`, `hintsUsedByLevel`, `teachSummary`, and `copyProofSummary`. (Parent Voice Note audio is kept transient client-side and never written to Firestore.)
