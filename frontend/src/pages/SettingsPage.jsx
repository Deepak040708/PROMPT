import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  Cpu, 
  Activity, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  ShieldCheck, 
  Lock,
  Save,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { api } from '../api/client';

const HUMAN_PRESETS = [
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Fast & Everyday',
    badge: 'Recommended',
    description: 'Quick, clear prompts in just a few seconds — great for daily ideas.'
  },
  {
    id: 'gemini-3.1-flash-lite-preview',
    name: 'Balanced & Multilingual',
    badge: 'Fast',
    description: 'Smooth with Tamil, Thanglish, and natural mixed-language notes.'
  },
  {
    id: 'gemini-3-flash-preview',
    name: 'Deep & Detailed',
    badge: 'Thoughtful',
    description: 'Takes a bit longer to give richer structure and extra nuance.'
  },
  {
    id: 'gemini-flash-lite-latest',
    name: 'Always Up-to-Date',
    badge: 'Auto',
    description: "Automatically follows Google's newest lightweight release."
  }
];

function getReadableModelName(modelId) {
  const match = HUMAN_PRESETS.find((p) => p.id === modelId);
  return match ? `${match.name} (${modelId})` : modelId;
}

export default function SettingsPage({ addToast }) {
  const [settings, setSettings] = useState(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const data = await api.getSettings();
        if (active) {
          setSettings(data);
          setModelInput(data.model);
        }
      } catch (err) {
        if (active) {
          addToast(err.message || "Couldn't load your preferences right now.", 'error');
        }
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
  }, [addToast]);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await api.testConnection();
      setTestResult({
        success: true,
        message: `Everything is working smoothly (${result.latency_ms} ms response).`,
        preview: result.sample_prompt_preview
      });
      addToast('Connection looks great!', 'success');
    } catch (err) {
      setTestResult({
        success: false,
        message: err.message || "Couldn't reach the writing assistant right now."
      });
      addToast("Couldn't reach the assistant.", 'error');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload = {};
      if (apiKeyInput.trim()) payload.api_key = apiKeyInput.trim();
      if (modelInput.trim()) payload.model = modelInput.trim();

      const updated = await api.updateSettings(payload);
      setSettings(updated);
      setApiKeyInput('');
      addToast('Preferences saved!', 'success');
    } catch (err) {
      addToast(err.message || "Couldn't save your preferences.", 'error');
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-3">
        <RefreshCw className="w-6 h-6 text-craft-primary animate-spin mx-auto" />
        <p className="text-sm text-craft-mutedText">Loading your preferences...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-serif text-2xl sm:text-4xl text-craft-mainText flex items-center gap-2.5 sm:gap-3">
          <SettingsIcon className="w-6 h-6 sm:w-8 sm:h-8 text-craft-primary" />
          <span>Preferences</span>
        </h1>
        <p className="text-xs sm:text-sm text-craft-mutedText mt-1">
          Choose how PromptCraft writes for you and check that everything is running smoothly.
        </p>
      </div>

      {/* Assistant Status Card */}
      <div className="bg-craft-surface border border-craft-inputBorder rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-craft-inputBorder/80">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 ${
              settings?.configured 
                ? 'bg-craft-cardInset border border-craft-cardBorder text-craft-primary' 
                : 'bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400'
            }`}>
              <Cpu className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-serif text-base sm:text-lg text-craft-mainText">Writing Assistant</h3>
                <span className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-medium rounded-full border ${
                  settings?.configured
                    ? 'bg-craft-success/10 border-craft-success/30 text-craft-success'
                    : 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400'
                }`}>
                  {settings?.configured ? 'Ready' : 'Needs Setup'}
                </span>
              </div>
              <p className="text-xs text-craft-mutedText mt-0.5">
                Currently using <span className="text-craft-mainText font-medium">{getReadableModelName(settings?.model || 'gemini-3.5-flash-lite')}</span>
              </p>
            </div>
          </div>

          <button
            onClick={handleTestConnection}
            disabled={isTesting}
            className="w-full sm:w-auto px-4 py-2.5 bg-craft-card hover:bg-craft-cardHover text-craft-mainText text-xs font-semibold rounded-xl border border-craft-cardBorder transition-all flex items-center justify-center gap-2 disabled:opacity-50 min-h-[42px] cursor-pointer active:scale-95"
          >
            <Activity className={`w-4 h-4 text-craft-primary ${isTesting ? 'animate-pulse' : ''}`} />
            <span>{isTesting ? 'Checking...' : 'Check Connection'}</span>
          </button>
        </div>

        {/* Test Result Banner */}
        {testResult && (
          <div className={`p-4 rounded-2xl border text-sm animate-fade-in ${
            testResult.success 
              ? 'bg-teal-50 border-teal-200 text-teal-950 dark:bg-emerald-950/30 dark:border-craft-success/30 dark:text-craft-promptText' 
              : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}>
            <div className="flex items-start gap-2.5">
              {testResult.success ? (
                <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-craft-success shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">{testResult.message}</p>
                {testResult.preview && (
                  <p className="text-xs text-craft-mutedText italic">
                    Quick sample: &ldquo;{testResult.preview}&rdquo;
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Friendly Status Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 bg-craft-input rounded-2xl border border-craft-inputBorder">
            <div className="flex items-center gap-2 text-xs text-craft-mutedText mb-1">
              <Cpu className="w-4 h-4 text-craft-primary" />
              <span>Writing Style</span>
            </div>
            <div className="text-sm font-medium text-craft-mainText">
              {HUMAN_PRESETS.find((p) => p.id === settings?.model)?.name || settings?.model}
            </div>
          </div>

          <div className="p-4 bg-craft-input rounded-2xl border border-craft-inputBorder">
            <div className="flex items-center gap-2 text-xs text-craft-mutedText mb-1">
              <Lock className="w-4 h-4 text-craft-primary" />
              <span>Your History</span>
            </div>
            <div className="text-sm font-medium text-craft-accent">
              Saved privately to this device
            </div>
          </div>
        </div>

        {/* Preferences Form */}
        <form onSubmit={handleSaveSettings} className="space-y-4 pt-4 border-t border-craft-inputBorder/80">
          <div className="space-y-2.5">
            <h4 className="font-serif text-base text-craft-mainText">
              Choose Speed vs. Detail
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {HUMAN_PRESETS.map((preset) => {
                const isSelected = modelInput === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setModelInput(preset.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.99] ${
                      isSelected
                        ? 'bg-craft-card border-craft-primary shadow-md'
                        : 'bg-craft-input border-craft-inputBorder hover:border-craft-primary/50 hover:bg-craft-surfaceHover'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-xs sm:text-sm text-craft-mainText">{preset.name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        isSelected
                          ? 'bg-craft-primary/20 text-craft-highlight border border-craft-primary/40'
                          : 'bg-craft-surface text-craft-accent border border-craft-inputBorder'
                      }`}>
                        {preset.badge}
                      </span>
                    </div>
                    <p className="text-xs text-craft-mutedText leading-snug">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quiet Advanced Toggle for custom model / key */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs text-craft-mutedText hover:text-craft-mainText flex items-center gap-1.5 py-1 cursor-pointer transition-colors"
            >
              {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>Advanced options</span>
            </button>

            {showAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 animate-fade-in">
                <div>
                  <label className="block text-xs font-medium text-craft-mutedText mb-1.5">
                    Custom API Key (optional)
                  </label>
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="Leave blank to keep existing key"
                    className="w-full px-4 py-2.5 bg-craft-input border border-craft-inputBorder rounded-xl text-base sm:text-sm text-craft-mainText placeholder:text-craft-mutedText/40 focus:outline-none focus:border-craft-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-craft-mutedText mb-1.5">
                    Custom Model ID
                  </label>
                  <input
                    type="text"
                    value={modelInput}
                    onChange={(e) => setModelInput(e.target.value)}
                    placeholder="gemini-3.5-flash-lite"
                    className="w-full px-4 py-2.5 bg-craft-input border border-craft-inputBorder rounded-xl text-base sm:text-sm text-craft-mainText font-mono focus:outline-none focus:border-craft-primary"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] bg-craft-primary hover:bg-craft-primaryHover text-craft-bg font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 active:scale-95 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save Preferences'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Plain-English Privacy Card */}
      <div className="bg-craft-surface/60 border border-craft-inputBorder rounded-3xl p-6 space-y-3 text-xs text-craft-mutedText leading-relaxed">
        <h4 className="font-serif text-base text-craft-mainText flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-craft-accent" />
          <span>How your data is handled</span>
        </h4>
        <ul className="list-disc list-inside space-y-1.5 text-craft-mainText">
          <li>
            <strong>Private to your device:</strong> Your history and saved prompts are tied only to this browser/device — no sign-up required.
          </li>
          <li>
            <strong>Built-in reliability:</strong> If one AI route gets busy, PromptCraft automatically switches to another so you can keep working without interruption.
          </li>
          <li>
            <strong>Protected keys:</strong> Any API credentials stay securely on the server and are never exposed in your browser.
          </li>
        </ul>
      </div>
    </div>
  );
}
