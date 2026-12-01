'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  RotateCcw,
  Send,
} from 'lucide-react';
import Logo from '@/frontend/components/ui/Logo';

export interface ProgramStepDef {
  title: string;
  subtitle?: string;
}

interface ProgramFormShellProps {
  steps: ProgramStepDef[];
  currentStep: number;
  backHref?: string;
  lastSavedAt?: string | null;
  isAutoSaving?: boolean;
  onSaveDraft: () => void;
  toastMessage?: string | null;
  isStepCompleted: (stepNum: number) => boolean;
  onGoToStep: (stepNum: number) => void;
  hasValidationError?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  submitted?: boolean;
  canSubmit?: boolean;
  children: React.ReactNode;
}

export const ProgramFormShell: React.FC<ProgramFormShellProps> = ({
  steps,
  currentStep,
  backHref = '/startup/application',
  lastSavedAt,
  isAutoSaving = false,
  onSaveDraft,
  toastMessage,
  isStepCompleted,
  onGoToStep,
  hasValidationError = false,
  onPrev,
  onNext,
  onSubmit,
  isSubmitting = false,
  submitted = false,
  canSubmit = true,
  children,
}) => {
  const totalSteps = steps.length;
  const activeStep = steps[currentStep - 1];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-between font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition"
              title="Back to programs"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Logo size="sm" href="/" />
          </div>

          <div className="text-xs sm:text-sm font-medium text-slate-700 truncate max-w-xs sm:max-w-md text-center">
            Step {currentStep} of {totalSteps} <span className="text-slate-300 mx-1.5">·</span>{' '}
            <span className="font-semibold text-slate-900">{activeStep?.title}</span>
          </div>

          <div className="flex items-center gap-3">
            {lastSavedAt && (
              <span className="text-xs text-slate-500 hidden sm:inline">
                {isAutoSaving ? 'Saving...' : `Saved ${lastSavedAt}`}
              </span>
            )}
            <button
              onClick={onSaveDraft}
              type="button"
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition shadow-2xs cursor-pointer"
            >
              Save draft
            </button>
          </div>
        </div>

        {/* Single Progress Bar Under Top Bar */}
        <div className="w-full bg-slate-100 h-1">
          <div
            className="bg-blue-600 h-1 transition-all duration-300"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>
      </header>

      {/* Toast Notification Overlay */}
      {toastMessage && (
        <div className="fixed top-16 right-5 z-50 flex items-center gap-2.5 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg border border-slate-700 animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Main Form Container */}
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col pb-32">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 items-start">
          {/* Left Stepper */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3">
            <div className="bg-white rounded-xl border border-slate-200 p-2 shadow-xs">
              <nav className="space-y-0.5">
                {steps.map((step, index) => {
                  const stepNum = index + 1;
                  const isActive = currentStep === stepNum;
                  const completed = isStepCompleted(stepNum);

                  return (
                    <button
                      key={stepNum}
                      onClick={() => onGoToStep(stepNum)}
                      type="button"
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2.5 cursor-pointer relative ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 font-semibold border-l-2 border-blue-600 rounded-l-none'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] shrink-0 ${
                          isActive
                            ? 'bg-blue-600 text-white font-semibold'
                            : completed
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {completed && !isActive ? (
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : (
                          stepNum
                        )}
                      </span>
                      <span className="truncate">{step.title}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          {/* Form Content Card */}
          <section className="lg:col-span-8 xl:col-span-9 flex flex-col h-full">
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs flex-1 flex flex-col justify-between">
              <div>
                <div className="mb-6 pb-4 border-b border-slate-100">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h1 className="text-xl font-semibold text-slate-900">{activeStep?.title}</h1>
                      {activeStep?.subtitle && (
                        <p className="text-sm text-slate-500 mt-0.5">{activeStep.subtitle}</p>
                      )}
                    </div>
                    {hasValidationError && (
                      <span className="text-xs font-medium text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200 flex items-center gap-1 shrink-0">
                        <AlertCircle className="w-3.5 h-3.5" /> Required fields missing
                      </span>
                    )}
                  </div>
                </div>

                {children}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Sticky Bottom Action Controls */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 px-4 sm:px-8 py-3.5 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onPrev}
            disabled={currentStep === 1 || submitted}
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-4 py-2 rounded-lg border transition-colors cursor-pointer ${
              currentStep === 1 || submitted
                ? 'opacity-40 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-2xs'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <div>
            {currentStep < totalSteps ? (
              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-2xs transition-colors cursor-pointer"
              >
                <span>Next step</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSubmit || isSubmitting || submitted}
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-5 py-2.5 rounded-lg transition-colors shadow-2xs ${
                  canSubmit && !isSubmitting && !submitted
                    ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Submit application</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
