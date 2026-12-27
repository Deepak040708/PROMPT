import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  RefreshCw, 
  ShieldCheck, 
  Sun,
  Moon,
  Monitor,
  Check,
  Trash2
} from 'lucide-react';
import { api, getPreferredWritingStyle, setPreferredWritingStyle } from '../api/client';

const WRITING_STYLES = [
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Fast & Everyday',
    description: 'Quick, clear prompts in a few seconds — great for daily notes, emails, and tasks.'
  },
  {
    id: 'gemini-3.1-flash-lite-preview',
    name: 'Balanced & Multilingual',
    description: 'Understands casual phrasing, shorthand, and mixed everyday languages naturally.'
  },
  {
    id: 'gemini-3-flash-preview',
    name: 'Deep & Detailed',
    description: 'Takes a moment longer for richer structure, examples, and nuance.'
  }
];

export default function SettingsPage({ addToast, theme = 'light', setTheme, onHistoryCleared }) {
  const [selectedModel, setSelectedModel] = useState(
    () => getPreferredWritingStyle() || 'gemini-3.5-flash-lite'
  );
  const [loading, setLoading] = useState(() => !getPreferredWritingStyle());
  const [confirmClear, setConfirmClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const localChoice = getPreferredWritingStyle();
        if (localChoice) {
          if (active) setSelectedModel(localChoice);
          return;
        }
        const data = await api.getSettings();
        if (active && data?.model) {
          setSelectedModel(data.model);
        }
      } catch {
        // Keep local preference or default
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void loadSettings();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectStyle = (modelId) => {
    if (selectedModel === modelId) return;
    setSelectedModel(modelId);
    setPreferredWritingStyle(modelId);
    addToast('Writing style saved for this device.', 'success');
  };

  const handleClearHistory = async () => {
    if (isClearing) return;
    setIsClearing(true);
    try {
      await api.clearAllPrompts();
      setConfirmClear(false);
      if (onHistoryCleared) onHistoryCleared();
      addToast('Cleared all prompts from this device.', 'success');
    } catch {
      addToast("Couldn't clear history right now. Please try again.", 'error');
    } finally {
      setIsClearing(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <RefreshCw className="w-6 h-6 text-craft-primary animate-spin mx-auto" />
        <p className="text-sm text-craft-mutedText">Loading preferences...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl text-craft-mainText flex items-center gap-2.5">
          <SettingsIcon className="w-6 h-6 text-craft-primary" />
          <span>Preferences</span>
        </h1>
        <p className="text-xs sm:text-sm text-craft-mutedText mt-1">
          Personalize how PromptCraft looks and writes for you.
        </p>
      </div>

      {/* Appearance Selector */}
      {setTheme && (
        <div className="bg-craft-surface border border-craft-inputBorder rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm dark:shadow-md space-y-3">
          <h2 className="font-serif text-lg text-craft-mainText">Appearance</h2>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.99] flex items-center justify-between gap-2 ${
                theme === 'light'
                  ? 'bg-craft-cardInset border-craft-primary'
                  : 'bg-craft-input border-craft-inputBorder hover:border-craft-primary/50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sun className="w-4 h-4 text-craft-accent shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-craft-mainText truncate">Light</div>
                  <div className="text-[11px] text-craft-mutedText hidden sm:block">Calm paper</div>
                </div>
              </div>
              {theme === 'light' && <Check className="w-3.5 h-3.5 text-craft-primary shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.99] flex items-center justify-between gap-2 ${
                theme === 'dark'
                  ? 'bg-craft-cardInset border-craft-primary'
                  : 'bg-craft-input border-craft-inputBorder hover:border-craft-primary/50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Moon className="w-4 h-4 text-craft-primary shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-craft-mainText truncate">Dark</div>
                  <div className="text-[11px] text-craft-mutedText hidden sm:block">Pine obsidian</div>
                </div>
              </div>
              {theme === 'dark' && <Check className="w-3.5 h-3.5 text-craft-primary shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => setTheme('auto')}
              className={`p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.99] flex items-center justify-between gap-2 ${
                theme === 'auto'
                  ? 'bg-craft-cardInset border-craft-primary'
                  : 'bg-craft-input border-craft-inputBorder hover:border-craft-primary/50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Monitor className="w-4 h-4 text-craft-mutedText shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-craft-mainText truncate">Auto</div>
                  <div className="text-[11px] text-craft-mutedText hidden sm:block">Match system</div>
                </div>
              </div>
              {theme === 'auto' && <Check className="w-3.5 h-3.5 text-craft-primary shrink-0" />}
            </button>
          </div>
        </div>
      )}

      {/* Writing Style Selector */}
      <div className="bg-craft-surface border border-craft-inputBorder rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm dark:shadow-md space-y-3">
        <h2 className="font-serif text-lg text-craft-mainText">Writing Style</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {WRITING_STYLES.map((style) => {
            const isSelected = selectedModel === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => handleSelectStyle(style.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.99] flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-craft-cardInset border-craft-primary'
                    : 'bg-craft-input border-craft-inputBorder hover:border-craft-primary/50 hover:bg-craft-surfaceHover'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs sm:text-sm text-craft-mainText">{style.name}</span>
                  {isSelected && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-craft-primary/15 text-craft-highlight border border-craft-primary/30 shrink-0">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-craft-mutedText leading-snug">{style.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Simple Privacy Note */}
      <div className="bg-craft-surface/70 border border-craft-inputBorder rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-2.5 text-xs text-craft-mutedText leading-relaxed">
        <h3 className="font-serif text-base text-craft-mainText flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-craft-primary" />
          <span>Privacy &amp; Simplicity</span>
        </h3>
        <ul className="list-disc list-inside space-y-1 text-craft-mutedText">
          <li>Your history, saved prompts, and preferences stay private to this device.</li>
          <li>No account needed — open PromptCraft and start writing right away.</li>
        </ul>

        <div className="pt-2 border-t border-craft-inputBorder/70 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-craft-mutedText">
            Want a fresh start? Remove all saved and recent prompts from this device.
          </span>
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-3 py-1.5 rounded-xl border border-craft-cardBorder bg-craft-input hover:bg-rose-500/10 hover:border-rose-500/40 text-xs font-medium text-craft-mainText hover:text-rose-600 dark:hover:text-rose-400 transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear all history</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isClearing}
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 rounded-xl border border-craft-cardBorder bg-craft-input hover:bg-craft-surfaceHover text-xs font-medium text-craft-mutedText cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isClearing}
                onClick={handleClearHistory}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
              >
                {isClearing ? 'Clearing...' : 'Yes, clear everything'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
