/**
 * @fileoverview Interactive HTML5 ruled maths notebook canvas with visual mistake overlay.
 *
 * Supports freehand stylus/finger drawing, erasing, 3 ink colors, keyboard step-line
 * stamping, guided mistake demo loading, JPEG snapshot capture for Gemini Vision,
 * and P1 red bounding-box mistake highlights via `MistakeBoxOverlay`.
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Eraser, PenTool, RotateCcw, Sparkles, Type as TypeIcon, Undo2 } from 'lucide-react';
import { GURU_CLIENT_CONFIG } from '../config/tutorConfig';
import type { MistakeBox } from '../types/guru';
import { MistakeBoxOverlay } from './MistakeBoxOverlay';

export interface RuledNotebookHandle {
  captureJpegBase64: () => string | null;
  clearNotebook: () => void;
  stampSampleProblem: (lines: string[], mistakeLine?: string) => void;
}

interface Stroke {
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

interface TextLine {
  text: string;
  yLineIndex: number;
  color: string;
}

interface RuledNotebookCanvasProps {
  problemStatement: string;
  sampleSteps?: string[];
  sampleMistakeLine?: string;
  loadDemoLabel?: string;
  mistakeBox?: MistakeBox | null;
  mistakeLabel?: string;
  onDismissHighlight?: () => void;
  onStudentActivity?: () => void;
}

const PEN_COLORS = GURU_CLIENT_CONFIG.notebook.penColors;

export const RuledNotebookCanvas = forwardRef<RuledNotebookHandle, RuledNotebookCanvasProps>(
  function RuledNotebookCanvas(
    {
      problemStatement,
      sampleSteps,
      sampleMistakeLine,
      loadDemoLabel = 'Load Guided Mistake Demo',
      mistakeBox = null,
      mistakeLabel,
      onDismissHighlight,
      onStudentActivity,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const textLinesRef = useRef<TextLine[]>([]);
    const activeStrokeRef = useRef<Stroke | null>(null);
    const isDrawingRef = useRef(false);

    const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
    const [penColor, setPenColor] = useState<string>('#0F172A');
    const [typedLine, setTypedLine] = useState('');
    const [strokeCount, setStrokeCount] = useState(0);

    const redraw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      const lineSpacing = GURU_CLIENT_CONFIG.notebook.lineSpacing;
      for (let y = 52; y < h; y += lineSpacing) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(220, 38, 38, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(GURU_CLIENT_CONFIG.notebook.marginX, 0);
      ctx.lineTo(GURU_CLIENT_CONFIG.notebook.marginX, h);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      const headerText =
        problemStatement.length > 78 ? `${problemStatement.slice(0, 78)}...` : problemStatement;
      ctx.fillText(`Q: ${headerText}`, 76, 36);

      for (const item of textLinesRef.current) {
        const yPos = 52 + item.yLineIndex * lineSpacing - 9;
        ctx.fillStyle = item.color;
        ctx.font = '500 20px "IBM Plex Mono", monospace';
        ctx.fillText(item.text, 78, yPos);
      }

      for (const stroke of strokesRef.current) {
        if (stroke.points.length === 0) continue;
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        if (stroke.points.length === 1) {
          ctx.lineTo(stroke.points[0].x + 0.1, stroke.points[0].y + 0.1);
        }
        ctx.stroke();
      }
    }, [problemStatement]);

    useEffect(() => {
      redraw();
    }, [redraw]);

    const getCanvasCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };

    const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      onDismissHighlight?.();
      onStudentActivity?.();
      const pt = getCanvasCoords(e);
      const stroke: Stroke = {
        color: tool === 'eraser' ? '#FFFFFF' : penColor,
        width: tool === 'eraser' ? 20 : 3.2,
        points: [pt],
      };
      activeStrokeRef.current = stroke;
      strokesRef.current.push(stroke);
      redraw();
    };

    const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || !activeStrokeRef.current) return;
      const pt = getCanvasCoords(e);
      activeStrokeRef.current.points.push(pt);
      redraw();
    };

    const handlePointerUp = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      activeStrokeRef.current = null;
      setStrokeCount(strokesRef.current.length + textLinesRef.current.length);
      onStudentActivity?.();
    };

    const handleUndo = () => {
      onDismissHighlight?.();
      onStudentActivity?.();
      if (strokesRef.current.length > 0) {
        strokesRef.current.pop();
      } else if (textLinesRef.current.length > 0) {
        textLinesRef.current.pop();
      }
      setStrokeCount(strokesRef.current.length + textLinesRef.current.length);
      redraw();
    };

    const clearNotebook = useCallback(() => {
      strokesRef.current = [];
      textLinesRef.current = [];
      setStrokeCount(0);
      redraw();
    }, [redraw]);

    const stampSampleProblem = useCallback(
      (lines: string[], mistakeLine?: string) => {
        onDismissHighlight?.();
        onStudentActivity?.();
        strokesRef.current = [];
        const allLines = mistakeLine ? [...lines, mistakeLine] : [...lines];
        textLinesRef.current = allLines.map((txt, idx) => ({
          text: txt,
          yLineIndex: idx + 1,
          color: idx === allLines.length - 1 && mistakeLine ? '#1D4ED8' : '#0F172A',
        }));
        setStrokeCount(textLinesRef.current.length);
        redraw();
      },
      [onDismissHighlight, onStudentActivity, redraw]
    );

    const handleAddTypedLine = () => {
      const clean = typedLine.trim();
      if (!clean) return;
      onDismissHighlight?.();
      onStudentActivity?.();
      const nextIndex = textLinesRef.current.length + 1;
      textLinesRef.current.push({
        text: clean,
        yLineIndex: Math.min(nextIndex, 10),
        color: penColor,
      });
      setTypedLine('');
      setStrokeCount(strokesRef.current.length + textLinesRef.current.length);
      redraw();
    };

    useImperativeHandle(
      ref,
      () => ({
        captureJpegBase64: () => {
          const canvas = canvasRef.current;
          if (!canvas) return null;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
        },
        clearNotebook,
        stampSampleProblem,
      }),
      [clearNotebook, stampSampleProblem]
    );

    return (
      <div className="flex flex-col gap-3">
        {/* Notebook Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTool('pen')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                tool === 'pen'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Pen
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                tool === 'eraser'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Eraser
            </button>

            <div className="h-5 w-px bg-slate-200 mx-1" />

            <div className="flex items-center gap-1.5">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    setPenColor(c.hex);
                    setTool('pen');
                  }}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    penColor === c.hex && tool === 'pen'
                      ? 'border-slate-900 scale-110'
                      : 'border-slate-200 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  aria-label={`Select ${c.label}`}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sampleSteps && sampleSteps.length > 0 && (
              <button
                type="button"
                onClick={() => stampSampleProblem(sampleSteps, sampleMistakeLine)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                {loadDemoLabel}
              </button>
            )}
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokeCount === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={clearNotebook}
              disabled={strokeCount === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        {/* Interactive Ruled Canvas + P1 Mistake Highlight Overlay */}
        <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-white">
          <canvas
            ref={canvasRef}
            width={GURU_CLIENT_CONFIG.notebook.canvasWidth}
            height={GURU_CLIENT_CONFIG.notebook.canvasHeight}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-auto aspect-[2/1] touch-none cursor-crosshair block"
          />
          <MistakeBoxOverlay
            box={mistakeBox}
            label={mistakeLabel}
            onDismiss={onDismissHighlight}
          />
        </div>

        {/* Quick Type-a-Step Line onto Notebook */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <TypeIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={typedLine}
              onChange={(e) => {
                setTypedLine(e.target.value);
                onStudentActivity?.();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTypedLine();
                }
              }}
              placeholder="Or type a maths step onto the notebook (e.g., 3x = 14 - 7)"
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600 font-mono-math"
            />
          </div>
          <button
            type="button"
            onClick={handleAddTypedLine}
            disabled={!typedLine.trim()}
            className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Write Line
          </button>
        </div>
      </div>
    );
  }
);
