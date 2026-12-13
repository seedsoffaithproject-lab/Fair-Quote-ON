import React, { useEffect, useState } from 'react';
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  FileText,
  MapPin,
  Pause,
  Play,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ActiveTab } from '../types';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  targetTab: ActiveTab;
  tabLabel: string;
  Icon: typeof MapPin;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'region_trade',
    title: 'Pick Region & Trade',
    description:
      'Choose your Ontario region (editable starting estimates) and one of the 5 trade presets or Custom Trade.',
    targetTab: 'quote',
    tabLabel: 'Header Selectors',
    Icon: MapPin,
  },
  {
    id: 'quote_profit',
    title: 'Quote & Profit Check',
    description:
      'Check net hourly take-home after supplies, vehicle quoting yardstick ($0.73/km default, editable), and tax set-aside; compare against local price ranges and adjust Basic / Standard / Thorough tiers.',
    targetTab: 'quote',
    tabLabel: 'Quote Tab',
    Icon: Calculator,
  },
  {
    id: 'invoices_payments',
    title: 'Invoices & Payments',
    description:
      'Enable any mix of e-Transfer, PayPal, Cash, Cheque, and Other inside My Business Info, share reference-coded invoices, and log deposits or full payments.',
    targetTab: 'invoices',
    tabLabel: 'Invoices Tab',
    Icon: FileText,
  },
  {
    id: 'expenses_routes',
    title: 'Expenses & Saved Routes',
    description:
      'Bought "Need to buy" supplies log straight into CRA Form T2125 categories; tap saved round-trip routes to track business km.',
    targetTab: 'expenses',
    tabLabel: 'Expenses Tab',
    Icon: Receipt,
  },
  {
    id: 'tax_radar',
    title: 'Tax Radar',
    description:
      'Watch your suggested tax/CPP set-aside and rolling 4-quarter $30,000 HST bar, toggle HST Registered (13%) only if registered, and export a CSV summary anytime.',
    targetTab: 'tax',
    tabLabel: 'Tax Radar Tab',
    Icon: ShieldCheck,
  },
];

const AUTO_ADVANCE_MS = 5000;

interface FirstTimeTourProps {
  isOpen: boolean;
  onSkip: () => void;
  onFinish: () => void;
  onSwitchTab: (tab: ActiveTab) => void;
}

export const FirstTimeTour: React.FC<FirstTimeTourProps> = ({
  isOpen,
  onSkip,
  onFinish,
  onSwitchTab,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [isPlaying, setIsPlaying] = useState(false);

  // Reset to Step 1 whenever tour opens
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setDirection('next');
      setIsPlaying(false);
    }
  }, [isOpen]);

  // Sync active tab behind the bottom card as step changes
  useEffect(() => {
    if (!isOpen) return;
    const step = TOUR_STEPS[stepIndex];
    if (step) {
      onSwitchTab(step.targetTab);
      if (stepIndex === 0 && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [isOpen, stepIndex, onSwitchTab]);

  // Optional 5-second auto-advance interval
  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    if (stepIndex >= TOUR_STEPS.length - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setDirection('next');
      setStepIndex((prev) => {
        if (prev >= TOUR_STEPS.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [isOpen, isPlaying, stepIndex]);

  // Escape key dismisses tour cleanly
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onSkip]);

  if (!isOpen) return null;

  const currentStep = TOUR_STEPS[stepIndex];
  const StepIcon = currentStep.Icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const goToStep = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= TOUR_STEPS.length || nextIndex === stepIndex) {
      return;
    }
    setDirection(nextIndex > stepIndex ? 'next' : 'prev');
    setStepIndex(nextIndex);
  };

  const handleTogglePlay = () => {
    if (!isPlaying && isLast) {
      setDirection('next');
      setStepIndex(0);
      setIsPlaying(true);
      return;
    }
    setIsPlaying((prev) => !prev);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="FairQuote ON quick walkthrough"
      className="no-print fixed inset-x-0 bottom-[4.5rem] sm:bottom-20 z-50 px-3 sm:px-6 pointer-events-none flex justify-center"
    >
      <div className="fq-tour-sheet-enter pointer-events-auto w-full max-w-lg rounded-2xl bg-white/95 backdrop-blur-md border border-slate-300 shadow-2xl overflow-hidden">
        {/* Top bar: step indicator, Play/Pause auto-advance, and close/skip icon */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[11px] font-bold text-teal-800 tabular-nums">
              Step {stepIndex + 1} / {TOUR_STEPS.length}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] font-medium text-slate-600 truncate">
              {currentStep.tabLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-pressed={isPlaying}
              className={`min-h-[32px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isPlaying
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
              title={isPlaying ? 'Pause 5s auto-advance' : 'Auto-advance every 5 seconds'}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>Auto (5s)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onSkip}
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors"
              aria-label="Skip tour"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Animated Step Body */}
        <div className="px-4 pt-4 pb-3">
          <div
            key={`${currentStep.id}_${direction}`}
            className={
              direction === 'next' ? 'fq-tour-step-next' : 'fq-tour-step-prev'
            }
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 mt-0.5">
                <StepIcon className="h-4 w-4 text-teal-800" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                  {currentStep.title}
                </h2>
                <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-slate-600">
                  {currentStep.description}
                </p>
              </div>
            </div>
          </div>

          {/* Progress Dot Bar */}
          <div
            className="mt-3.5 flex items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Tour steps"
          >
            {TOUR_STEPS.map((step, idx) => {
              const active = idx === stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to step ${idx + 1}: ${step.title}`}
                  onClick={() => {
                    setIsPlaying(false);
                    goToStep(idx);
                  }}
                  className="p-1.5 flex items-center justify-center"
                >
                  <span
                    className={`block h-2 rounded-full transition-all duration-200 ${
                      active ? 'w-5 bg-teal-700' : 'w-2 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <button
            type="button"
            onClick={onSkip}
            className="min-h-[40px] rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => {
                setIsPlaying(false);
                goToStep(stepIndex - 1);
              }}
              className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onFinish}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
              >
                <span>Done — start quoting</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  goToStep(stepIndex + 1);
                }}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
