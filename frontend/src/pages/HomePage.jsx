import React, { useState, useRef, useEffect } from 'react';
import { 
  Sparkles, 
  Copy, 
  Check, 
  RotateCw, 
  Bookmark, 
  Edit3, 
  Save, 
  X, 
  HelpCircle,
  AlertCircle,
  Download,
  Mic,
  MicOff,
  SlidersHorizontal,
  Send,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Share2,
  Plus,
  MoreHorizontal
} from 'lucide-react';
import { api } from '../api/client';
import { copyTextToClipboard } from '../utils/clipboard';
import { downloadPromptAsMarkdown } from '../utils/exportPrompt';

const DRAFT_STORAGE_KEY = 'promptcraft_draft_idea';

const REFINE_PRESETS = [
  {
    id: 'concise',
    label: 'Shorter',
    instruction: 'Make the generated prompt much more concise, punchy, and direct while preserving every core requirement.'
  },
  {
    id: 'clearer',
    label: 'Clearer',
    instruction: 'Rewrite the generated prompt with simpler wording and crystal-clear structure so anyone can follow it effortlessly.'
  },
  {
    id: 'friendlier',
    label: 'Friendlier',
    instruction: 'Adjust the tone of the generated prompt to be warm, approachable, and conversational.'
  },
  {
    id: 'step-by-step',
    label: 'Step by step',
    instruction: 'Restructure the generated prompt into clear, numbered sequential steps.'
  },
  {
    id: 'detailed',
    label: 'More detailed',
    instruction: 'Expand the generated prompt with deeper specifics, helpful context, and edge-case considerations.'
  }
];

const STARTER_EXAMPLES = [
  {
    label: 'Explain a topic simply',
    idea: 'Explain how compound interest works using simple everyday examples for beginners'
  },
  {
    label: 'Write a clear work email',
    idea: 'Draft a polite follow-up email to a client checking on project feedback without sounding pushy'
  },
  {
    label: 'Plan a weekly study routine',
    idea: 'Create a realistic weekly study schedule for exam preparation with daily breaks and review sessions'
  }
];

const AI_TARGETS = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    buildUrl: (text) => `https://chatgpt.com/?q=${encodeURIComponent(text)}`,
    fallbackUrl: 'https://chatgpt.com/',
    supportsQuery: true
  },
  {
    id: 'claude',
    name: 'Claude',
    buildUrl: (text) => `https://claude.ai/new?q=${encodeURIComponent(text)}`,
    fallbackUrl: 'https://claude.ai/new',
    supportsQuery: true
  },
  {
    id: 'gemini',
    name: 'Gemini',
    buildUrl: () => 'https://gemini.google.com/app',
    fallbackUrl: 'https://gemini.google.com/app',
    supportsQuery: false
  }
];

function readSavedDraft() {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(DRAFT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

const PLACEHOLDER_REGEX = /\[([A-Za-z][^[\]\n]{0,44})\](?!\()/g;

function extractPlaceholders(text) {
  if (!text) return [];
  const seen = new Set();
  const list = [];
  for (const match of text.matchAll(PLACEHOLDER_REGEX)) {
    const label = match[1].trim();
    if (label && !seen.has(label)) {
      seen.add(label);
      list.push(label);
      if (list.length >= 12) break;
    }
  }
  return list;
}

function applyPlaceholderValues(text, values) {
  if (!text || !values) return text;
  return text.replace(PLACEHOLDER_REGEX, (full, inner) => {
    const key = inner.trim();
    const val = values[key];
    return val && val.trim() ? val.trim() : full;
  });
}

function saveDraftToStorage(value) {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      localStorage.setItem(DRAFT_STORAGE_KEY, value);
    } else {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

export default function HomePage({
  currentPrompt,
  setCurrentPrompt,
  onPromptUpdated,
  addToast,
  versionStack,
  setVersionStack
}) {
  const [idea, setIdea] = useState(() => currentPrompt?.original_idea || readSavedDraft());

  // In-flight & UI states
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [activeRefineLabel, setActiveRefineLabel] = useState(null);
  const [showRefinePanel, setShowRefinePanel] = useState(false);
  const [customInstruction, setCustomInstruction] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isTogglingSave, setIsTogglingSave] = useState(false);
  const [copied, setCopied] = useState(false);
  const [openMenuVisible, setOpenMenuVisible] = useState(false);
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const [placeholderState, setPlaceholderState] = useState({ promptKey: '', open: false, values: {} });

  // Optional Voice Input (Web Speech API)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const resultRef = useRef(null);
  const openMenuRef = useRef(null);
  const moreMenuRef = useRef(null);

  const supportsSpeech =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const supportsShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors during unmount
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!openMenuVisible && !moreMenuVisible) return;
    const handleOutside = (e) => {
      if (openMenuRef.current && !openMenuRef.current.contains(e.target)) {
        setOpenMenuVisible(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreMenuVisible(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setOpenMenuVisible(false);
        setMoreMenuVisible(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuVisible, moreMenuVisible]);

  const updateIdea = (nextValue) => {
    setIdea(nextValue);
    saveDraftToStorage(nextValue);
  };

  const handleStartNew = () => {
    updateIdea('');
    setCurrentPrompt(null);
    setGenerationError(null);
    setShowRefinePanel(false);
    setIsEditing(false);
    setVersionStack({ promptId: null, items: [], index: 0 });
  };

  const charCount = idea.length;
  const wordCount = idea.trim() ? idea.trim().split(/\s+/).length : 0;

  const toggleVoiceInput = () => {
    if (!supportsSpeech) return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language : 'en-US';
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(' ')
        .trim();
      if (transcript) {
        setIdea((prev) => {
          const next = prev.trim() ? `${prev.trim()} ${transcript}` : transcript;
          saveDraftToStorage(next);
          return next;
        });
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      addToast('Could not hear you clearly. Please check microphone permissions.', 'error');
    };
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleGenerate = async (e) => {
    if (e) e.preventDefault();
    if (isGenerating) return;

    const trimmed = idea.trim();
    if (!trimmed) {
      addToast('Write a quick thought first so we have something to work with.', 'error');
      return;
    }

    setGenerationError(null);
    setIsGenerating(true);
    try {
      const result = await api.generatePrompt(trimmed);
      setCurrentPrompt(result);
      setEditText(result.generated_prompt);
      setIsEditing(false);
      setShowRefinePanel(false);
      setVersionStack({ promptId: result.id, items: [result], index: 0 });
      saveDraftToStorage('');
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    } catch (err) {
      const msg = err.message || "Something didn't go through. Please try again in a moment.";
      setGenerationError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerate = async (instruction = null, label = null) => {
    if (!currentPrompt || isRegenerating) return;
    setIsRegenerating(true);
    setActiveRefineLabel(label);
    try {
      const result = await api.regeneratePrompt(
        currentPrompt.id,
        currentPrompt.original_idea,
        instruction,
        {},
        currentPrompt.generated_prompt
      );
      setVersionStack((prev) => {
        const baseItems =
          prev.promptId === currentPrompt.id && prev.items.length > 0
            ? prev.items.slice(0, prev.index + 1)
            : [currentPrompt];
        const nextItems = [...baseItems, result];
        return {
          promptId: result.id,
          items: nextItems,
          index: nextItems.length - 1
        };
      });
      setCurrentPrompt(result);
      setEditText(result.generated_prompt);
      setIsEditing(false);
      if (onPromptUpdated) onPromptUpdated(result);
      if (instruction) {
        setCustomInstruction('');
      }
    } catch (err) {
      addToast(err.message || "Couldn't refresh right now. Please try again.", 'error');
    } finally {
      setIsRegenerating(false);
      setActiveRefineLabel(null);
    }
  };

  const handleSwitchVersion = (delta) => {
    if (versionStack.promptId !== currentPrompt?.id) return;
    const nextIdx = versionStack.index + delta;
    if (nextIdx < 0 || nextIdx >= versionStack.items.length) return;
    const target = versionStack.items[nextIdx];
    setVersionStack((prev) => ({ ...prev, index: nextIdx }));
    setCurrentPrompt(target);
    setEditText(target.generated_prompt);
    setIsEditing(false);
    // Keep database aligned silently with the selected version
    api.updatePrompt(target.id, target.generated_prompt)
      .then((updated) => {
        if (onPromptUpdated) onPromptUpdated(updated);
      })
      .catch(() => {});
  };

  const handleCustomRefineSubmit = (e) => {
    e.preventDefault();
    const trimmed = customInstruction.trim();
    if (!trimmed || isRegenerating) return;
    handleRegenerate(trimmed, 'custom');
  };

  const handleCopy = async () => {
    if (!currentPrompt) return;
    const textToCopy = isEditing ? editText : resolvedPromptText;
    const success = await copyTextToClipboard(textToCopy);
    if (success) {
      setCopied(true);
      addToast('Copied! Ready to paste anywhere.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      addToast('Could not copy automatically — please select and copy the text.', 'error');
    }
  };

  const handleOpenInAI = async (target) => {
    if (!currentPrompt) return;
    setOpenMenuVisible(false);
    const textToSend = isEditing ? editText : resolvedPromptText;
    await copyTextToClipboard(textToSend);

    const candidateUrl = target.buildUrl(textToSend);
    const useDirectQuery = target.supportsQuery && candidateUrl.length <= 3500;
    const finalUrl = useDirectQuery ? candidateUrl : target.fallbackUrl;

    window.open(finalUrl, '_blank', 'noopener,noreferrer');
    if (!useDirectQuery) {
      addToast(`Copied! Paste into ${target.name}.`, 'success');
    }
  };

  const handleShare = async () => {
    if (!currentPrompt || !supportsShare) return;
    const textToShare = isEditing ? editText : resolvedPromptText;
    try {
      await navigator.share({
        title: 'PromptCraft Prompt',
        text: textToShare
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        addToast('Could not open share sheet.', 'error');
      }
    }
  };

  const handleDownload = () => {
    if (!currentPrompt) return;
    const promptSnapshot = isEditing
      ? { ...currentPrompt, generated_prompt: editText }
      : { ...currentPrompt, generated_prompt: resolvedPromptText };
    downloadPromptAsMarkdown(promptSnapshot);
    addToast('Downloaded as a Markdown file.', 'success');
  };

  const handleSaveToggle = async () => {
    if (!currentPrompt || isTogglingSave) return;
    setIsTogglingSave(true);
    try {
      const updated = await api.toggleSavePrompt(currentPrompt.id);
      setCurrentPrompt(updated);
      if (onPromptUpdated) onPromptUpdated(updated);
      addToast(
        updated.is_saved ? 'Saved to your favorites.' : 'Removed from favorites.',
        'success'
      );
    } catch {
      addToast("Couldn't update your bookmark right now.", 'error');
    } finally {
      setIsTogglingSave(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!currentPrompt || !editText.trim() || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      const updated = await api.updatePrompt(currentPrompt.id, editText.trim());
      setCurrentPrompt(updated);
      if (onPromptUpdated) onPromptUpdated(updated);
      setIsEditing(false);
    } catch {
      addToast("Couldn't save your changes. Please try again.", 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleGenerate();
    }
  };

  const rawGeneratedPrompt = currentPrompt?.generated_prompt || '';
  const promptKey = currentPrompt ? `${currentPrompt.id}:${rawGeneratedPrompt}` : '';
  const activePlaceholderValues =
    placeholderState.promptKey === promptKey ? placeholderState.values : {};
  const showBlankFiller = placeholderState.promptKey === promptKey && placeholderState.open;

  const detectedPlaceholders = extractPlaceholders(rawGeneratedPrompt);
  const resolvedPromptText = applyPlaceholderValues(rawGeneratedPrompt, activePlaceholderValues);

  const toggleBlankFiller = () => {
    const nextOpen = placeholderState.promptKey === promptKey ? !placeholderState.open : true;
    if (nextOpen) {
      setShowRefinePanel(false);
    }
    setPlaceholderState((prev) => ({
      promptKey,
      open: nextOpen,
      values: prev.promptKey === promptKey ? prev.values : {}
    }));
  };

  const updatePlaceholderValue = (label, value) => {
    setPlaceholderState((prev) => {
      const baseValues = prev.promptKey === promptKey ? prev.values : {};
      return {
        promptKey,
        open: true,
        values: { ...baseValues, [label]: value }
      };
    });
  };

  const promptWordCount = resolvedPromptText
    ? resolvedPromptText.trim().split(/\s+/).length
    : 0;

  const clarificationText =
    currentPrompt?.clarification_question &&
    currentPrompt.clarification_question.trim().toLowerCase() !== 'null'
      ? currentPrompt.clarification_question
      : null;

  const showStarterExamples = !idea.trim() && !currentPrompt && !isGenerating;
  const hasVersions =
    versionStack.promptId === currentPrompt?.id && versionStack.items.length > 1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Compact, Universal Headline */}
      <div className="text-center">
        <h1 className="font-serif text-2xl sm:text-4xl text-craft-mainText leading-tight tracking-normal">
          Turn rough thoughts into{' '}
          <span className="text-craft-accent italic">clear prompts</span>
        </h1>
      </div>

      {/* Main Input Form */}
      <div className="bg-craft-surface border border-craft-inputBorder rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm dark:shadow-lg relative">
        <form onSubmit={handleGenerate} className="space-y-3.5">
          <div className="relative">
            <textarea
              value={idea}
              onChange={(e) => updateIdea(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={4}
              placeholder="Write whatever is on your mind — an idea, task, email, or question..."
              className="w-full p-3.5 sm:p-4 pr-11 bg-craft-input border border-craft-inputBorder rounded-xl sm:rounded-2xl text-craft-mainText placeholder:text-craft-mutedText/60 focus:outline-none focus:border-craft-primary focus:ring-2 focus:ring-craft-primary/15 transition-all text-base sm:text-lg leading-relaxed resize-y min-h-[120px]"
            />
            {idea && (
              <button
                type="button"
                onClick={() => updateIdea('')}
                className="absolute top-3 right-3 p-1.5 text-craft-mutedText hover:text-craft-mainText bg-craft-surfaceHover rounded-lg transition-colors cursor-pointer"
                title="Clear text"
                aria-label="Clear text"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Starter examples — shown only when empty and idle */}
          {showStarterExamples && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5 text-xs">
              <span className="text-craft-mutedText/80 text-[11px] sm:text-xs">Try:</span>
              {STARTER_EXAMPLES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => updateIdea(sample.idea)}
                  className="px-2.5 py-1.5 bg-craft-input hover:bg-craft-surfaceHover active:scale-95 border border-craft-inputBorder rounded-lg text-craft-mutedText hover:text-craft-mainText transition-all text-[11px] sm:text-xs min-h-[32px] flex items-center cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}

          {/* Toolbar: Quiet Word Count & Primary Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 text-xs text-craft-mutedText min-h-[20px]">
              {wordCount > 0 && (
                <span>
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
              )}
              {charCount > 4000 && (
                <>
                  <span>•</span>
                  <span className="text-craft-accent">{charCount.toLocaleString()} characters</span>
                </>
              )}
              {currentPrompt && (
                <button
                  type="button"
                  onClick={handleStartNew}
                  className="inline-flex items-center gap-1 text-craft-primary hover:text-craft-primaryHover font-medium cursor-pointer"
                  title="Clear draft and result to start a new prompt"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {supportsSpeech && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`px-3.5 py-3 rounded-xl border transition-all flex items-center justify-center gap-1.5 min-h-[46px] active:scale-95 cursor-pointer shrink-0 ${
                    isListening
                      ? 'bg-rose-50 text-rose-600 border-rose-300 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/40 animate-pulse'
                      : 'bg-craft-input hover:bg-craft-surfaceHover text-craft-mutedText hover:text-craft-mainText border-craft-inputBorder'
                  }`}
                  title={isListening ? 'Stop listening' : 'Speak your idea'}
                  aria-label="Voice input"
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span className="text-xs font-medium">{isListening ? 'Listening...' : 'Speak'}</span>
                </button>
              )}

              <button
                type="submit"
                disabled={isGenerating || !idea.trim()}
                className="flex-1 sm:flex-initial px-6 py-3 bg-craft-primary hover:bg-craft-primaryHover active:scale-[0.98] text-craft-bg font-semibold rounded-xl shadow-sm transition-all duration-200 flex items-center justify-center gap-2 border border-transparent disabled:bg-craft-cardInset disabled:text-craft-mutedText disabled:border-craft-cardBorder disabled:shadow-none disabled:cursor-not-allowed select-none min-h-[46px] text-sm sm:text-base cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <span className="w-4 h-4 border-2 border-craft-bg/30 border-t-craft-bg rounded-full animate-spin"></span>
                    <span>Shaping your idea...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-current" />
                    <span>Shape My Prompt</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Inline Error with 1-Click Retry */}
          {generationError && (
            <div className="flex items-center justify-between gap-3 p-3.5 bg-rose-50 border border-rose-200 text-rose-900 dark:bg-rose-950/50 dark:border-rose-500/40 dark:text-rose-200 rounded-xl text-xs animate-fade-in mt-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="leading-snug">{generationError}</span>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 active:scale-95 dark:text-rose-100 dark:border-rose-500/30 rounded-lg font-medium transition-all shrink-0 cursor-pointer disabled:opacity-50"
              >
                Try Again
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Shimmer Skeleton Preview while Generating */}
      {isGenerating && (
        <div className="bg-craft-card border border-craft-cardBorder/80 rounded-2xl sm:rounded-3xl p-5 sm:p-6 space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <div className="h-5 w-36 bg-craft-surfaceHover rounded-lg animate-pulse"></div>
            <div className="h-7 w-24 bg-craft-surfaceHover rounded-lg animate-pulse"></div>
          </div>
          <div className="p-4 sm:p-5 bg-craft-cardInset rounded-xl sm:rounded-2xl border border-craft-cardBorder/40 space-y-2.5">
            <div className="h-3.5 w-3/4 bg-craft-surfaceHover rounded animate-pulse"></div>
            <div className="h-3.5 w-full bg-craft-surfaceHover rounded animate-pulse"></div>
            <div className="h-3.5 w-5/6 bg-craft-surfaceHover rounded animate-pulse"></div>
            <div className="h-3.5 w-2/3 bg-craft-surfaceHover rounded animate-pulse"></div>
          </div>
        </div>
      )}

      {/* Focused Result Card */}
      {!isGenerating && currentPrompt && (
        <div ref={resultRef} className="space-y-3 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-xl sm:text-2xl text-craft-mainText flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-craft-success"></span>
                <span>Your Prompt</span>
              </h2>

              {/* Non-destructive Version Stepper (appears only after Try Another / Refine) */}
              {hasVersions && (
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-craft-surface border border-craft-cardBorder text-xs text-craft-mutedText">
                  <button
                    type="button"
                    onClick={() => handleSwitchVersion(-1)}
                    disabled={versionStack.index === 0}
                    className="p-0.5 hover:text-craft-mainText disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    title="Previous version"
                    aria-label="Previous version"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1 font-medium text-craft-mainText">
                    v{versionStack.index + 1}/{versionStack.items.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSwitchVersion(1)}
                    disabled={versionStack.index === versionStack.items.length - 1}
                    className="p-0.5 hover:text-craft-mainText disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    title="Next version"
                    aria-label="Next version"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <span className="text-xs text-craft-mutedText">
              {currentPrompt.language_detected ? `${currentPrompt.language_detected} • ` : ''}
              {promptWordCount} words
            </span>
          </div>

          {clarificationText && (
            <div className="p-3.5 bg-craft-surface border border-craft-accent/30 rounded-2xl flex items-start gap-2.5 text-craft-mainText text-xs sm:text-sm">
              <HelpCircle className="w-4 h-4 text-craft-accent shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-semibold text-craft-accent">Helpful tip: </span>
                <span className="text-craft-mutedText">{clarificationText}</span>
              </div>
            </div>
          )}

          <div className="bg-craft-card border border-craft-cardBorder rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm dark:shadow-lg space-y-4">
            {/* Streamlined Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-craft-cardBorder/60">
              <div className="flex flex-wrap items-center gap-2">
                {/* Primary Copy CTA */}
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 min-h-[38px] active:scale-95 cursor-pointer ${
                    copied
                      ? 'bg-craft-success/15 text-craft-success border border-craft-success/30'
                      : 'bg-craft-primary hover:bg-craft-primaryHover text-craft-bg shadow-sm'
                  }`}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied!' : 'Copy'}</span>
                </button>

                {/* Open in AI Launcher */}
                <div className="relative" ref={openMenuRef}>
                  <button
                    type="button"
                    onClick={() => setOpenMenuVisible(!openMenuVisible)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 min-h-[38px] active:scale-95 cursor-pointer border ${
                      openMenuVisible
                        ? 'bg-craft-surfaceHover border-craft-primary text-craft-mainText'
                        : 'bg-craft-input hover:bg-craft-surfaceHover text-craft-mainText border-craft-cardBorder'
                    }`}
                    title="Copy & open directly in an AI app"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-craft-primary" />
                    <span>Open in</span>
                    <ChevronDown className="w-3.5 h-3.5 text-craft-mutedText" />
                  </button>

                  {openMenuVisible && (
                    <div className="absolute left-0 mt-1.5 w-44 bg-white dark:bg-[#1E2626] border border-craft-cardBorder rounded-xl shadow-2xl ring-1 ring-black/5 dark:ring-white/10 py-1.5 z-50 animate-fade-in">
                      {AI_TARGETS.map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() => handleOpenInAI(target)}
                          className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center justify-between cursor-pointer"
                        >
                          <span>{target.name}</span>
                          <ExternalLink className="w-3 h-3 text-craft-mutedText" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Save Toggle */}
                <button
                  type="button"
                  onClick={handleSaveToggle}
                  disabled={isTogglingSave}
                  className={`px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 min-h-[38px] active:scale-95 cursor-pointer border ${
                    currentPrompt.is_saved
                      ? 'bg-craft-accent/15 text-craft-accent border-craft-accent/40'
                      : 'bg-craft-input hover:bg-craft-surfaceHover text-craft-mainText border-craft-cardBorder'
                  } disabled:opacity-50`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${currentPrompt.is_saved ? 'fill-craft-accent text-craft-accent' : 'text-craft-mutedText'}`} />
                  <span>{currentPrompt.is_saved ? 'Saved' : 'Save'}</span>
                </button>

                {/* Refine Toggle */}
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextOpen = !showRefinePanel;
                      if (nextOpen && showBlankFiller) {
                        setPlaceholderState((prev) => ({ ...prev, open: false }));
                      }
                      setShowRefinePanel(nextOpen);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 min-h-[38px] active:scale-95 cursor-pointer border ${
                      showRefinePanel
                        ? 'bg-craft-primary/15 text-craft-highlight border-craft-primary/40'
                        : 'bg-craft-input hover:bg-craft-surfaceHover text-craft-mainText border-craft-cardBorder'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Refine</span>
                  </button>
                )}
              </div>

              {/* Quiet More Menu: Try Another, Edit, Share, Download */}
              <div className="relative" ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => setMoreMenuVisible(!moreMenuVisible)}
                  className={`p-2 rounded-xl border transition-all min-w-[38px] min-h-[38px] flex items-center justify-center active:scale-95 cursor-pointer ${
                    moreMenuVisible
                      ? 'bg-craft-surfaceHover border-craft-primary text-craft-mainText'
                      : 'bg-craft-input hover:bg-craft-surfaceHover text-craft-mutedText hover:text-craft-mainText border-craft-cardBorder'
                  }`}
                  title="More actions"
                  aria-label="More actions"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {moreMenuVisible && (
                  <div className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-[#1E2626] border border-craft-cardBorder rounded-xl shadow-2xl ring-1 ring-black/5 dark:ring-white/10 py-1.5 z-50 animate-fade-in">
                    <button
                      type="button"
                      disabled={isRegenerating}
                      onClick={() => {
                        setMoreMenuVisible(false);
                        handleRegenerate(null, 'regenerate');
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCw className={`w-3.5 h-3.5 text-craft-primary ${isRegenerating && activeRefineLabel === 'regenerate' ? 'animate-spin' : ''}`} />
                      <span>{isRegenerating && activeRefineLabel === 'regenerate' ? 'Refreshing...' : 'Try another version'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuVisible(false);
                        if (!isEditing) {
                          setEditText(resolvedPromptText);
                        }
                        setIsEditing(!isEditing);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-craft-mutedText" />
                      <span>{isEditing ? 'Cancel edit' : 'Edit text'}</span>
                    </button>

                    {supportsShare && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuVisible(false);
                          handleShare();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 text-craft-mutedText" />
                        <span>Share</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuVisible(false);
                        handleDownload();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-craft-mutedText" />
                      <span>Download (.md)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Collapsible Refine Strip (Hidden by default) */}
            {showRefinePanel && !isEditing && (
              <div className="p-3 bg-craft-input rounded-xl border border-craft-inputBorder space-y-2.5 animate-fade-in">
                <div className="flex flex-wrap items-center gap-1.5">
                  {REFINE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isRegenerating}
                      onClick={() => handleRegenerate(preset.instruction, preset.id)}
                      className="px-2.5 py-1.5 bg-craft-surface hover:bg-craft-surfaceHover active:scale-95 border border-craft-cardBorder rounded-lg text-xs text-craft-mutedText hover:text-craft-mainText transition-all disabled:opacity-50 cursor-pointer min-h-[32px]"
                    >
                      {isRegenerating && activeRefineLabel === preset.id ? 'Updating...' : preset.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCustomRefineSubmit} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customInstruction}
                    onChange={(e) => setCustomInstruction(e.target.value)}
                    placeholder="Ask for a specific change (e.g. make it shorter, use bullet points)..."
                    className="flex-1 px-3 py-2 bg-craft-surface border border-craft-inputBorder rounded-xl text-base sm:text-xs text-craft-mainText placeholder:text-craft-mutedText/50 focus:outline-none focus:border-craft-primary"
                  />
                  <button
                    type="submit"
                    disabled={isRegenerating || !customInstruction.trim()}
                    className="px-4 py-2 bg-craft-primary hover:bg-craft-primaryHover active:scale-95 text-craft-bg font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[36px]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isRegenerating && activeRefineLabel === 'custom' ? 'Updating...' : 'Apply'}</span>
                  </button>
                </form>
              </div>
            )}

            {/* Collapsible Placeholder Filler Strip (Only when [brackets] exist) */}
            {detectedPlaceholders.length > 0 && !isEditing && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={toggleBlankFiller}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-craft-surface hover:bg-craft-surfaceHover border border-craft-cardBorder text-xs font-medium text-craft-mutedText hover:text-craft-mainText transition-colors cursor-pointer"
                  >
                    <span>
                      {showBlankFiller
                        ? 'Hide blanks'
                        : `Fill in ${detectedPlaceholders.length} blank${detectedPlaceholders.length === 1 ? '' : 's'}`}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showBlankFiller ? 'rotate-180' : ''}`} />
                  </button>
                  {Object.values(activePlaceholderValues).some((v) => v && v.trim()) && (
                    <button
                      type="button"
                      onClick={() => setPlaceholderState({ promptKey, open: showBlankFiller, values: {} })}
                      className="text-xs text-craft-mutedText hover:text-craft-mainText transition-colors cursor-pointer"
                    >
                      Reset blanks
                    </button>
                  )}
                </div>

                {showBlankFiller && (
                  <div className="p-3 bg-craft-input rounded-xl border border-craft-inputBorder grid grid-cols-1 sm:grid-cols-2 gap-2.5 animate-fade-in">
                    {detectedPlaceholders.map((label) => (
                      <label key={label} className="block space-y-1">
                        <span className="block text-[11px] font-medium text-craft-mutedText truncate">
                          {label}
                        </span>
                        <input
                          type="text"
                          value={activePlaceholderValues[label] || ''}
                          onChange={(e) => updatePlaceholderValue(label, e.target.value)}
                          placeholder={`Enter ${label}...`}
                          className="w-full px-3 py-1.5 bg-craft-surface border border-craft-inputBorder rounded-lg text-sm sm:text-xs text-craft-mainText placeholder:text-craft-mutedText/50 focus:outline-none focus:border-craft-primary"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Prompt Content Area */}
            {isEditing ? (
              <div className="space-y-3">
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  rows={8}
                  className="w-full p-3.5 sm:p-4 bg-craft-input border border-craft-primary/50 rounded-xl sm:rounded-2xl text-base sm:text-sm font-sans text-craft-promptText leading-relaxed focus:outline-none focus:ring-2 focus:ring-craft-primary/20 transition-all resize-y"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditText(resolvedPromptText);
                      setIsEditing(false);
                    }}
                    disabled={isSavingEdit}
                    className="px-4 py-2 text-xs font-medium text-craft-mutedText hover:text-craft-mainText bg-craft-input hover:bg-craft-surfaceHover border border-craft-cardBorder rounded-xl transition-all cursor-pointer min-h-[38px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={isSavingEdit || !editText.trim()}
                    className="px-4 py-2 text-xs font-semibold text-craft-bg bg-craft-primary hover:bg-craft-primaryHover active:scale-95 rounded-xl shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[38px]"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingEdit ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-5 bg-craft-cardInset rounded-xl sm:rounded-2xl border border-craft-cardBorder/60 text-craft-promptText font-sans text-sm sm:text-[15px] leading-7 whitespace-pre-wrap selection:bg-craft-primary/30 selection:text-craft-highlight select-text overflow-x-auto break-words">
                {resolvedPromptText}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
