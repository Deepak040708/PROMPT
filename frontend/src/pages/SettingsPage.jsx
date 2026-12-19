import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  RefreshCw, 
  ShieldCheck, 
  Sun,
  Moon,
  Monitor,
  Check
} from 'lucide-react';
import { api, getPreferredWritingStyle, setPreferredWritingStyle } from '../api/client';

const WRITING_STYLES = [
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Fast & Everyday',
    badge: 'Recommended',
    description: 'Quick, clear prompts in a few seconds — great for daily notes and tasks.'
  },
  {
    id: 'gemini-3.1-flash-lite-preview',
    name: 'Balanced & Multilingual',
    badge: 'Smooth',
    description: 'Handles casual phrasing, mixed languages, and Thanglish naturally.'
  },
  {
    id: 'gemini-3-flash-preview',
    name: 'Deep & Detailed',
    badge: 'Thorough',
    description: 'Takes a bit longer for richer structure, examples, and nuance.'
  },
  {
    id: 'gemini-flash-lite-latest',
    name: 'Always Up-to-Date',
    badge: 'Auto',
    description: 'Stays on the newest fast writing engine automatically.'
  }
];

export default function SettingsPage({ addToast, theme = 'light', setTheme }) {
  const [selectedModel, setSelectedModel] = useState(
    () => getPreferredWritingStyle() || 'gemini-3.5-flash-lite'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);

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

  const handleSelectStyle = async (modelId) => {
    if (isSaving || selectedModel === modelId) return;
    const previous = selectedModel;
    setSelectedModel(modelId);
    setPreferredWritingStyle(modelId);
    setIsSaving(true);
    try {
      await api.updateSettings({ model: modelId });
      addToast('Writing style saved for this device.', 'success');
    } catch {
      // Even if remote runtime update fails, local X-AI-Model persistence still works;
      // keep user choice unless unexpected validation error occurs
      if (!previous) setSelectedModel(modelId);
      addToast('Writing style saved for this device.', 'success');
    } finally {
      setIsSaving(false);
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
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg text-craft-mainText">Writing Style</h2>
          {isSaving && (
            <span className="text-xs text-craft-mutedText">Saving...</span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {WRITING_STYLES.map((style) => {
            const isSelected = selectedModel === style.id;
            return (
              <button
                key={style.id}
                type="button"
                disabled={isSaving}
                onClick={() => handleSelectStyle(style.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.99] disabled:opacity-70 ${
                  isSelected
                    ? 'bg-craft-cardInset border-craft-primary'
                    : 'bg-craft-input border-craft-inputBorder hover:border-craft-primary/50 hover:bg-craft-surfaceHover'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-xs sm:text-sm text-craft-mainText">{style.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                    isSelected
                      ? 'bg-craft-primary/15 text-craft-highlight border border-craft-primary/30'
                      : 'bg-craft-surface text-craft-mutedText border border-craft-inputBorder'
                  }`}>
                    {isSelected ? 'Active' : style.badge}
                  </span>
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
          <li>Your history, saved prompts, and preferences stay private to this device — no account needed.</li>
          <li>Built-in automatic fallback keeps prompt generation fast even during busy hours.</li>
        </ul>
      </div>
    </div>
  );
}
