/**
 * @fileoverview Full Test-Paper Check panel (C1).
 *
 * Allows Class 5–10 students to upload 1–4 solved notebook photos (auto-downscaled)
 * or a single PDF test paper. Displays uploaded pages with persistent SVG red rings
 * on the first wrong line of every wrong/partial answer, CBSE-style score estimates,
 * grouped mistake categories, L1 Socratic hints with "Explain" & "Retry this question"
 * controls, and 3 targeted Twin Drills.
 */

import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  HelpCircle,
  ImagePlus,
  RotateCcw,
  ScanEye,
  Trash2,
  XCircle,
} from 'lucide-react';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import type { TutorLocaleStrings } from '../i18n/tutorStrings';
import { MistakeBoxOverlay } from './MistakeBoxOverlay';
import type {
  ClassLevel,
  MistakeBox,
  TestPaperCheckResult,
  TestPaperPageUpload,
  TestPaperQuestionResult,
  TestPaperTwinDrill,
  TutorLanguage,
} from '../types/guru';

interface TestPaperCheckerPanelProps {
  classLevel: ClassLevel;
  language: TutorLanguage;
  strings: TutorLocaleStrings['testPaper'];
  onRetryQuestion: (q: TestPaperQuestionResult) => void;
  onPracticeTwin: (drill: TestPaperTwinDrill) => void;
  onSavePaperReport?: (result: TestPaperCheckResult) => Promise<void>;
}

async function downscaleImageFile(file: File): Promise<TestPaperPageUpload> {
  const { maxImageWidthPx, imageJpegQuality } = GURU_CLIENT_CONFIG.testPaper;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image'));
    el.src = dataUrl;
  });

  const scale = img.width > maxImageWidthPx ? maxImageWidthPx / img.width : 1;
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const stripped = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    return {
      id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      base64: stripped,
      previewUrl: dataUrl,
    };
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const jpegUrl = canvas.toDataURL('image/jpeg', imageJpegQuality);
  return {
    id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    mimeType: 'image/jpeg',
    base64: jpegUrl.replace(/^data:image\/jpeg;base64,/, ''),
    previewUrl: jpegUrl,
  };
}

async function readPdfFile(file: File): Promise<TestPaperPageUpload> {
  if (file.size > GURU_CLIENT_CONFIG.testPaper.maxPdfBytes) {
    throw new Error('PDF exceeds 6 MB limit. Please upload a smaller PDF or up to 4 page photos.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read PDF'));
    };
    reader.onerror = () => reject(new Error('Failed to read PDF file'));
    reader.readAsDataURL(file);
  });
  return {
    id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    mimeType: 'application/pdf',
    base64: dataUrl.replace(/^data:application\/pdf;base64,/, ''),
  };
}

export function TestPaperCheckerPanel({
  classLevel,
  language,
  strings,
  onRetryQuestion,
  onPracticeTwin,
  onSavePaperReport,
}: TestPaperCheckerPanelProps) {
  const [pages, setPages] = useState<TestPaperPageUpload[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<TestPaperCheckResult | null>(null);
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState<number | null>(null);
  const [explainReplies, setExplainReplies] = useState<Record<number, string>>({});
  const [explainingIdx, setExplainingIdx] = useState<number | null>(null);
  const [savingReport, setSavingReport] = useState(false);
  const [savedReportDone, setSavedReportDone] = useState(false);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setErrorMsg(null);
    setResult(null);
    setSelectedQuestionIdx(null);
    setExplainReplies({});
    setSavedReportDone(false);

    try {
      const pdfFile = fileList.find((f) => f.type === 'application/pdf');
      if (pdfFile) {
        const pdfUpload = await readPdfFile(pdfFile);
        setPages([pdfUpload]);
        setActivePageIndex(0);
        return;
      }

      const imageFiles = fileList.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        setErrorMsg('Please select JPG/PNG/WebP page photos or a PDF file.');
        return;
      }

      const existingImages = pages.filter((p) => p.mimeType !== 'application/pdf');
      const remainingSlots = GURU_CLIENT_CONFIG.testPaper.maxPages - existingImages.length;
      if (remainingSlots <= 0) {
        setErrorMsg(`Maximum ${GURU_CLIENT_CONFIG.testPaper.maxPages} pages allowed per test paper.`);
        return;
      }

      const toProcess = imageFiles.slice(0, remainingSlots);
      const processed = await Promise.all(toProcess.map((f) => downscaleImageFile(f)));
      const nextPages = [...existingImages, ...processed];
      setPages(nextPages);
      setActivePageIndex(Math.min(activePageIndex, nextPages.length - 1));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load uploaded pages.');
    }
  };

  const handleRemovePage = (idx: number) => {
    const next = pages.filter((_, i) => i !== idx);
    setPages(next);
    setResult(null);
    setSelectedQuestionIdx(null);
    setExplainReplies({});
    setActivePageIndex((prev) => Math.max(0, Math.min(prev, next.length - 1)));
  };

  const handleClearAll = () => {
    setPages([]);
    setResult(null);
    setSelectedQuestionIdx(null);
    setExplainReplies({});
    setErrorMsg(null);
    setActivePageIndex(0);
    setSavedReportDone(false);
  };

  const handleCheckPaper = async () => {
    if (pages.length === 0 || checking) return;
    setChecking(true);
    setErrorMsg(null);
    setSelectedQuestionIdx(null);
    setExplainReplies({});
    setSavedReportDone(false);

    try {
      const response = await fetch('/api/tutor/check-test-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel,
          language,
          pages: pages.map((p) => ({
            mimeType: p.mimeType,
            dataBase64: p.base64,
            name: p.name,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not evaluate test paper.');
      }

      const graded = data as TestPaperCheckResult;
      setResult(graded);
      const firstWrongIdx = graded.questions.findIndex(
        (q) => q.status !== 'correct' && q.firstWrongLineBox
      );
      if (firstWrongIdx >= 0) {
        setSelectedQuestionIdx(firstWrongIdx);
        setActivePageIndex(graded.questions[firstWrongIdx].pageIndex);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Test paper evaluation failed.');
    } finally {
      setChecking(false);
    }
  };

  const handleExplainQuestion = async (q: TestPaperQuestionResult, idx: number) => {
    if (explainingIdx !== null) return;
    setExplainingIdx(idx);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/tutor/ask-hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: `Student clicked Explain on test paper ${q.questionNumber} (${q.mistakeCategory}). First wrong line: "${q.firstWrongLineText || 'see wrong step'}". Explain WHY that line goes wrong as a Socratic Level 2 pointer without giving the final answer.`,
          problemStatement: q.problemStatement,
          topic: q.topic,
          classLevel,
          language,
          hintLevel: 2,
          previousSteps: q.firstWrongLineText
            ? [{ stepNumber: 1, expressionRead: q.firstWrongLineText, verdict: 'mistake' }]
            : [],
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not fetch explanation.');
      }
      setExplainReplies((prev) => ({
        ...prev,
        [idx]: String(data.reply || q.l1Hint),
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to explain step.');
    } finally {
      setExplainingIdx(null);
    }
  };

  const handleSaveToReports = async () => {
    if (!result || !onSavePaperReport || savingReport || savedReportDone) return;
    setSavingReport(true);
    try {
      await onSavePaperReport(result);
      setSavedReportDone(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save paper summary.');
    } finally {
      setSavingReport(false);
    }
  };

  const activePage = pages[activePageIndex] || null;
  const wrongQuestionsOnPage = result
    ? result.questions
        .map((q, idx) => ({ q, idx }))
        .filter(
          ({ q }) =>
            q.pageIndex === activePageIndex && q.status !== 'correct' && Boolean(q.firstWrongLineBox)
        )
    : [];
  const activeFocusedBox: MistakeBox | null =
    result &&
    selectedQuestionIdx !== null &&
    result.questions[selectedQuestionIdx]?.pageIndex === activePageIndex
      ? result.questions[selectedQuestionIdx]?.firstWrongLineBox || null
      : null;

  return (
    <div className="space-y-6">
      {/* Header & Upload Bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="text-xs font-medium text-amber-700">
            {classLevel} · {language}
          </div>
          <h2 className="text-lg font-semibold text-slate-900">{strings.heading}</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{strings.subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100 cursor-pointer whitespace-nowrap min-h-[40px]">
            <ImagePlus className="w-4 h-4 text-amber-600" />
            {strings.addPages}
            <input
              type="file"
              accept="image/*,application/pdf"
              multiple
              onChange={(e) => void handleFilesSelected(e)}
              className="hidden"
            />
          </label>

          {pages.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 whitespace-nowrap min-h-[40px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {strings.clearAll}
              </button>

              <button
                type="button"
                onClick={() => void handleCheckPaper()}
                disabled={checking}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap min-h-[40px]"
              >
                <ScanEye className="w-4 h-4" />
                {checking ? strings.checkingButton : strings.checkButton}
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Empty Upload Dropzone */}
      {pages.length === 0 ? (
        <label className="block rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer p-10 text-center">
          <input
            type="file"
            accept="image/*,application/pdf"
            multiple
            onChange={(e) => void handleFilesSelected(e)}
            className="hidden"
          />
          <ImagePlus className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <div className="text-sm font-semibold text-slate-900 mb-1">{strings.uploadPrompt}</div>
          <div className="text-xs text-slate-500">{strings.uploadSubprompt}</div>
        </label>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Stage: Answer-Sheet Page Viewer + Persistent Red Rings */}
          <div className="lg:col-span-6 space-y-3">
            {pages.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
                {pages.map((p, idx) => (
                  <div key={p.id} className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setActivePageIndex(idx)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap min-h-[34px] ${
                        activePageIndex === idx
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {strings.pageLabel} {idx + 1}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activePage && (
              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="truncate font-medium text-slate-700">{activePage.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemovePage(activePageIndex)}
                    className="text-red-600 hover:underline font-medium shrink-0"
                  >
                    Remove
                  </button>
                </div>

                {activePage.mimeType === 'application/pdf' ? (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-8 text-center space-y-2">
                    <FileText className="w-10 h-10 text-amber-600 mx-auto" />
                    <div className="text-sm font-semibold text-slate-900">{activePage.name}</div>
                    <div className="text-xs text-slate-500">
                      PDF uploaded cleanly for full question-by-question grading.
                    </div>
                  </div>
                ) : (
                  <div className="relative inline-block w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    <img
                      src={activePage.previewUrl}
                      alt={`Test paper page ${activePageIndex + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto block object-contain"
                    />
                    {/* Persistent red rings for every wrong/partial question on this page */}
                    {wrongQuestionsOnPage.length > 0 && (
                      <svg
                        viewBox="0 0 1000 1000"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 w-full h-full z-10"
                        aria-hidden="true"
                      >
                        {wrongQuestionsOnPage.map(({ q, idx }) => {
                          if (!q.firstWrongLineBox) return null;
                          const [ymin, xmin, ymax, xmax] = q.firstWrongLineBox;
                          const isSelected = selectedQuestionIdx === idx;
                          return (
                            <g key={idx}>
                              <rect
                                x={Math.max(4, xmin - 8)}
                                y={Math.max(4, ymin - 6)}
                                width={Math.min(992 - xmin, Math.max(36, xmax - xmin + 16))}
                                height={Math.min(992 - ymin, Math.max(24, ymax - ymin + 12))}
                                rx={12}
                                fill={isSelected ? 'rgba(220, 38, 38, 0.12)' : 'rgba(220, 38, 38, 0.06)'}
                                stroke="#DC2626"
                                strokeWidth={isSelected ? 5 : 3}
                              />
                              <rect
                                x={Math.max(4, xmin - 8)}
                                y={Math.max(4, ymin - 28)}
                                width={54}
                                height={20}
                                rx={4}
                                fill="#DC2626"
                              />
                              <text
                                x={Math.max(10, xmin)}
                                y={Math.max(18, ymin - 14)}
                                fill="#FFFFFF"
                                fontSize="13"
                                fontWeight="700"
                              >
                                {q.questionNumber}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    )}

                    {/* Pulse overlay when student selects a specific wrong question */}
                    <MistakeBoxOverlay
                      box={activeFocusedBox}
                      label={
                        selectedQuestionIdx !== null && result?.questions[selectedQuestionIdx]
                          ? result.questions[selectedQuestionIdx].questionNumber
                          : undefined
                      }
                    />
                  </div>
                )}

                {result && wrongQuestionsOnPage.length > 0 && (
                  <p className="text-xs text-slate-500">{strings.highlightMissingNote}</p>
                )}
              </div>
            )}
          </div>

          {/* Right Deck: Score Estimate, Grouped Mistakes, Question Check, 3 Twin Drills */}
          <div className="lg:col-span-6 space-y-5">
            {!result ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-2">
                <ScanEye className="w-8 h-8 text-amber-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-900">
                  {pages.length} {pages.length === 1 ? 'page' : 'pages'} ready to grade
                </div>
                <p className="text-xs text-slate-600">
                  Click “{strings.checkButton}” above to mark each question, circle the first wrong line, and generate 3 targeted twin drills.
                </p>
              </div>
            ) : (
              <>
                {/* Score Estimate & Paper Summary */}
                <div className="rounded-xl bg-slate-900 text-white p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-amber-400 font-medium mb-0.5">
                        {strings.scoreEstimateLabel}
                      </div>
                      <h3 className="text-base font-semibold text-white">{result.paperTitle}</h3>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold font-mono-math tabular-nums text-amber-400">
                        {result.totalAwarded} / {result.totalPossible}
                      </div>
                      <div className="text-[11px] text-slate-400">{strings.scoreDisclaimer}</div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{result.overallSummary}</p>
                  {onSavePaperReport && (
                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={savingReport || savedReportDone}
                        onClick={() => void handleSaveToReports()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        {savedReportDone
                          ? 'Saved to Weak-Spot Reports'
                          : savingReport
                            ? 'Saving...'
                            : 'Save Paper Summary to Reports'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Grouped Mistake Categories */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-900">
                    {strings.groupedMistakesTitle}
                  </h4>
                  {result.groupedMistakes.length === 0 ? (
                    <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {strings.noMistakesNote}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {result.groupedMistakes.map((grp) => (
                        <div
                          key={grp.category}
                          className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {grp.category}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {grp.questionNumbers.join(', ')}
                            </div>
                          </div>
                          <span className="text-sm font-bold font-mono-math tabular-nums text-red-700 shrink-0">
                            {grp.count}×
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Question-by-Question Check */}
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-slate-900">{strings.questionsTitle}</h4>
                  {result.questions.map((q, idx) => {
                    const isWrongOrPartial = q.status !== 'correct';
                    const isSelected = selectedQuestionIdx === idx;
                    return (
                      <div
                        key={`${q.questionNumber}-${idx}`}
                        className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                          isSelected
                            ? 'bg-red-50/40 border-red-300'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedQuestionIdx(idx);
                                setActivePageIndex(q.pageIndex);
                              }}
                              className="font-bold font-mono-math text-slate-900 hover:underline"
                            >
                              {q.questionNumber}
                            </button>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600">{q.topic}</span>
                          </div>

                          <div className="flex items-center gap-3 text-xs">
                            <span className="font-mono-math font-semibold tabular-nums text-slate-800">
                              {q.awardedMarks}/{q.possibleMarks}
                            </span>
                            {q.status === 'correct' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {strings.statusCorrect}
                              </span>
                            ) : q.status === 'partial' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <AlertCircle className="w-3.5 h-3.5" />
                                {strings.statusPartial}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                <XCircle className="w-3.5 h-3.5" />
                                {strings.statusWrong}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-xs font-mono-math text-slate-800">
                          {q.problemStatement}
                        </div>

                        {isWrongOrPartial && (
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                            {q.firstWrongLineText && (
                              <div className="text-xs text-red-800 font-mono-math">
                                Spot ({q.mistakeCategory}): “{q.firstWrongLineText}”
                              </div>
                            )}
                            <div className="text-xs text-slate-800 leading-relaxed">
                              <span className="font-semibold text-amber-800">
                                {strings.l1HintLabel}:
                              </span>{' '}
                              {q.l1Hint}
                            </div>

                            {explainReplies[idx] && (
                              <div className="p-2.5 rounded-lg bg-white border border-amber-200 text-xs text-slate-800 leading-relaxed">
                                {explainReplies[idx]}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={explainingIdx !== null}
                                onClick={() => void handleExplainQuestion(q, idx)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 min-h-[34px]"
                              >
                                <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                                {explainingIdx === idx
                                  ? strings.explainingButton
                                  : strings.explainButton}
                              </button>

                              <button
                                type="button"
                                onClick={() => onRetryQuestion(q)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[34px]"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                {strings.retryButton}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 3 Targeted Twin Drills */}
                {result.twinDrills.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {strings.twinDrillsTitle}
                    </h4>
                    <div className="space-y-2.5">
                      {result.twinDrills.map((drill, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-lg bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="text-xs text-slate-500">
                              {drill.topic} · {drill.targetsMistake}
                            </div>
                            <div className="text-sm font-semibold text-slate-900">{drill.title}</div>
                            <div className="text-xs font-mono-math text-slate-700">
                              {drill.problemStatement}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onPracticeTwin(drill)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 whitespace-nowrap shrink-0 min-h-[38px]"
                          >
                            {strings.practiceTwinButton}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
