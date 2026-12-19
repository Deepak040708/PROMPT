import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="fixed bottom-24 sm:bottom-6 left-0 right-0 sm:left-auto sm:right-6 z-50 flex flex-col gap-2 max-w-md w-full mx-auto sm:mx-0 pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl shadow-xl border backdrop-blur-md transition-all duration-300 animate-slide-up ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/90 dark:border-craft-danger/40 dark:text-rose-100'
              : toast.type === 'success'
              ? 'bg-teal-50 border-teal-200 text-teal-950 dark:bg-emerald-950/90 dark:border-craft-success/40 dark:text-emerald-50'
              : 'bg-craft-surface/95 border-craft-inputBorder text-craft-mainText'
          }`}
        >
          <div className="shrink-0 mt-0.5">
            {toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-craft-danger" />
            ) : toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-craft-success" />
            ) : (
              <Info className="w-5 h-5 text-craft-accent" />
            )}
          </div>
          <div className="flex-1 text-sm font-medium leading-relaxed">
            {toast.message}
          </div>
          <button
            onClick={() => onDismiss(toast.id)}
            className="shrink-0 text-craft-mutedText hover:text-craft-mainText transition-colors p-1"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
