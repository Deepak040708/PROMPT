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
  Sliders,
  Send
} from 'lucide-react';
import { api } from '../api/client';
import { copyTextToClipboard } from '../utils/clipboard';
import { downloadPromptAsMarkdown, estimateTokens } from '../utils/exportPrompt';

const REFINE_PRESETS = [
  {
    id: 'concise',
    label: '⚡ Concise',
    instruction: 'Make the generated prompt much more concise, punchy, and direct while preserving every core requirement.'
  },
  {
    id: 'step-by-step',
    label: '📐 Step-by-Step',
    instruction: 'Restructure the generated prompt into clear, numbered sequential execution phases with checklists.'
  },
  {
    id: 'technical',
    label: '💻 Technical Spec',
    instruction: 'Add deeper software engineering specifics, edge-case handling, data modeling, and architecture considerations.'
  },
  {
    id: 'beginner',
    label: '🌱 Beginner-Friendly',
    instruction: 'Simplify jargon and frame the prompt with clear guidance, examples, and accessible language.'
  }
];

export default function HomePage({
  currentPrompt,
  setCurrentPrompt,
  onPromptUpdated,
  addToast
}) {
  const [idea, setIdea] = useState(currentPrompt?.original_idea || '');

  // In-flight state management to prevent duplicate requests
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [activeRefineLabel, setActiveRefineLabel] = useState(null);
  const [showCustomRefine, setShowCustomRefine] = useState(false);
  const [customInstruction, setCustomInstruction] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isTogglingSave, setIsTogglingSave] = useState(false);
  const [copied, setCopied] = useState(false);

  // Optional Voice Input (Web Speech API)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const resultRef = useRef(null);

  const supportsSpeech =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  // Cleanup speech recognition on unmount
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
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(' ')
        .trim();
      if (transcript) {
        setIdea((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      addToast('Could not capture voice input. Please check microphone permissions.', 'error');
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
      addToast('Please enter an idea before generating a prompt.', 'error');
      return;
    }

    setGenerationError(null);
    setIsGenerating(true);
    try {
      const result = await api.generatePrompt(trimmed);
      setCurrentPrompt(result);
      setEditText(result.generated_prompt);
      setIsEditing(false);
      addToast('Prompt crafted successfully!', 'success');
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    } catch (err) {
      const msg = err.message || 'Failed to generate prompt. Please retry in a moment.';
      setGenerationError(msg);
      addToast(msg, 'error');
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
        instruction
      );
      setCurrentPrompt(result);
      setEditText(result.generated_prompt);
      setIsEditing(false);
      if (onPromptUpdated) onPromptUpdated(result);
      if (instruction) {
        setShowCustomRefine(false);
        setCustomInstruction('');
        addToast('Prompt refined successfully!', 'success');
      } else {
        addToast('Alternative prompt generated!', 'success');
      }
    } catch (err) {
      addToast(err.message || 'Failed to regenerate prompt.', 'error');
    } finally {
      setIsRegenerating(false);
      setActiveRefineLabel(null);
    }
  };

  const handleCustomRefineSubmit = (e) => {
    e.preventDefault();
    const trimmed = customInstruction.trim();
    if (!trimmed || isRegenerating) return;
    handleRegenerate(trimmed, 'custom');
  };

  const handleCopy = async () => {
    if (!currentPrompt) return;
    const textToCopy = isEditing ? editText : currentPrompt.generated_prompt;
    const success = await copyTextToClipboard(textToCopy);
    if (success) {
      setCopied(true);
      addToast('Prompt copied to clipboard!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      addToast('Could not access clipboard automatically. Please copy manually.', 'error');
    }
  };

  const handleDownload = () => {
    if (!currentPrompt) return;
    const promptSnapshot = isEditing
      ? { ...currentPrompt, generated_prompt: editText }
      : currentPrompt;
    downloadPromptAsMarkdown(promptSnapshot);
    addToast('Prompt downloaded as Markdown (.md)', 'success');
  };

  const handleSaveToggle = async () => {
    if (!currentPrompt || isTogglingSave) return;
    setIsTogglingSave(true);
    try {
      const updated = await api.toggleSavePrompt(currentPrompt.id);
      setCurrentPrompt(updated);
      if (onPromptUpdated) onPromptUpdated(updated);
      addToast(
        updated.is_saved ? 'Prompt saved to bookmarks!' : 'Prompt removed from bookmarks.',
        'success'
      );
    } catch {
      addToast('Failed to update bookmark state.', 'error');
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
      addToast('Changes saved successfully!', 'success');
    } catch {
      addToast('Failed to save changes.', 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleGenerate();
    }
  };

  const setSampleIdea = (sample) => {
    setIdea(sample);
  };

  const promptWordCount = currentPrompt?.generated_prompt
    ? currentPrompt.generated_prompt.trim().split(/\s+/).length
    : 0;
  const promptTokens = estimateTokens(currentPrompt?.generated_prompt || '');

  return (
    <div className="max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 space-y-6 sm:space-y-8">
      {/* Hero Section */}
      <div className="text-center space-y-3 sm:space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-craft-surface border border-craft-cardBorder text-craft-accent text-[11px] sm:text-xs font-mono font-medium tracking-wide">
          <Sparkles className="w-3.5 h-3.5 text-craft-accent" />
          <span>AI Prompt Engineering</span>
        </div>
        <h1 className="font-serif text-2xl sm:text-4xl md:text-5xl text-craft-mainText leading-tight tracking-normal">
          Turn rough thoughts into <br className="hidden sm:inline" />
          <span className="text-craft-accent italic">
            precision AI prompts
          </span>
        </h1>
        <p className="max-w-2xl mx-auto text-xs sm:text-base text-craft-mutedText leading-relaxed px-1">
          Enter an idea in any language, Thanglish, or casual phrasing. PromptCraft analyzes your intent, preserves your constraints, and outputs structured, high-impact prompts ready for AI tools.
        </p>
      </div>

      {/* Main Input Form */}
      <div className="bg-craft-surface border border-craft-inputBorder rounded-2xl sm:rounded-3xl p-4 sm:p-7 shadow-xl relative">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="relative">
            <textarea
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={4}
              placeholder="What's on your mind? (e.g. enaku oru study app venum students ku useful ah irukanum)"
              className="w-full p-3.5 sm:p-5 pr-12 bg-craft-input border border-craft-inputBorder rounded-xl sm:rounded-2xl text-craft-mainText placeholder:text-craft-mutedText/60 focus:outline-none focus:border-craft-primary focus:ring-2 focus:ring-craft-primary/20 transition-all text-base sm:text-lg leading-relaxed resize-y min-h-[120px]"
            />
            <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex flex-col gap-1.5">
              {idea && (
                <button
                  type="button"
                  onClick={() => setIdea('')}
                  className="p-1.5 text-craft-mutedText hover:text-craft-mainText bg-craft-surfaceHover rounded-lg transition-colors cursor-pointer"
                  title="Clear input"
                  aria-label="Clear input"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {supportsSpeech && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isListening
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 animate-pulse'
                      : 'bg-craft-surfaceHover text-craft-mutedText hover:text-craft-primary'
                  }`}
                  title={isListening ? 'Stop voice dictation' : 'Dictate idea with voice'}
                  aria-label="Voice input"
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>

          {/* Quick sample chips */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-1 text-xs">
            <span className="text-craft-mutedText font-medium text-[11px] sm:text-xs">Try:</span>
            <button
              type="button"
              onClick={() => setSampleIdea('enaku oru study app venum students ku useful ah irukanum')}
              className="px-2.5 py-1.5 bg-craft-surfaceHover hover:bg-craft-surfaceActive active:scale-95 border border-craft-inputBorder rounded-lg text-craft-mutedText hover:text-craft-mainText transition-all text-[11px] sm:text-xs min-h-[32px] flex items-center cursor-pointer"
            >
              🎓 Student Study App
            </button>
            <button
              type="button"
              onClick={() => setSampleIdea('Create an automated customer support triage system that tags urgent tickets')}
              className="px-2.5 py-1.5 bg-craft-surfaceHover hover:bg-craft-surfaceActive active:scale-95 border border-craft-inputBorder rounded-lg text-craft-mutedText hover:text-craft-mainText transition-all text-[11px] sm:text-xs min-h-[32px] flex items-center cursor-pointer"
            >
              ⚡ Support Ticket Triage
            </button>
            <button
              type="button"
              onClick={() => setSampleIdea('oru personal finance budget tracker thevai, monthly savings target maintain panna')}
              className="px-2.5 py-1.5 bg-craft-surfaceHover hover:bg-craft-surfaceActive active:scale-95 border border-craft-inputBorder rounded-lg text-craft-mutedText hover:text-craft-mainText transition-all text-[11px] sm:text-xs min-h-[32px] flex items-center cursor-pointer"
            >
              💰 Monthly Budget Tracker
            </button>
          </div>

          {/* Toolbar: Counter & Generate Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-craft-inputBorder/80">
            <div className="flex items-center justify-between sm:justify-start gap-3 text-xs text-craft-mutedText font-mono">
              <span className={charCount > 5000 ? 'text-craft-accent' : ''}>
                {charCount.toLocaleString()} chars
              </span>
              <span>•</span>
              <span>{wordCount} words</span>
              <span className="hidden sm:inline-block text-craft-mutedText/60">
                (Press Ctrl + Enter to generate)
              </span>
            </div>

            <button
              type="submit"
              disabled={isGenerating || !idea.trim()}
              className="w-full sm:w-auto px-6 py-3 bg-craft-primary hover:bg-craft-primaryHover active:scale-[0.98] text-craft-bg font-bold rounded-xl shadow-md transition-all duration-200 flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:cursor-not-allowed select-none min-h-[48px] text-sm sm:text-base cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <span className="w-4 h-4 border-2 border-craft-bg/30 border-t-craft-bg rounded-full animate-spin"></span>
                  <span>Architecting Prompt...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-craft-bg" />
                  <span>Generate Prompt</span>
                </>
              )}
            </button>
          </div>

          {/* Inline Error with 1-Click Retry */}
          {generationError && (
            <div className="flex items-center justify-between gap-3 p-3.5 bg-rose-950/50 border border-rose-500/40 rounded-xl text-xs text-rose-200 animate-fade-in mt-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="leading-snug">{generationError}</span>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 active:scale-95 text-rose-100 border border-rose-500/30 rounded-lg font-medium transition-all shrink-0 cursor-pointer disabled:opacity-50"
              >
                Retry Now
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Shimmer Skeleton Preview while Generating */}
      {isGenerating && (
        <div className="bg-craft-card/70 border border-craft-cardBorder/60 rounded-2xl sm:rounded-3xl p-5 sm:p-7 space-y-4 animate-fade-in">
          <div className="flex items-center justify-between">
            <div className="h-5 w-44 bg-craft-surfaceHover rounded-lg animate-pulse"></div>
            <div className="h-7 w-28 bg-craft-surfaceHover rounded-lg animate-pulse"></div>
          </div>
          <div className="p-4 sm:p-5 bg-[#152741]/80 rounded-xl sm:rounded-2xl border border-craft-cardBorder/40 space-y-2.5">
            <div className="h-3.5 w-3/4 bg-craft-surfaceHover rounded animate-pulse"></div>
            <div className="h-3.5 w-full bg-craft-surfaceHover rounded animate-pulse"></div>
            <div className="h-3.5 w-5/6 bg-craft-surfaceHover rounded animate-pulse"></div>
            <div className="h-3.5 w-2/3 bg-craft-surfaceHover rounded animate-pulse"></div>
          </div>
        </div>
      )}

      {/* Generated Result Card (Deep Slate Blue #1C3150 with #365477 Border) */}
      {!isGenerating && currentPrompt && (
        <div ref={resultRef} className="space-y-4 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl sm:text-2xl text-craft-mainText flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-craft-accent animate-pulse"></span>
              Generated Prompt
            </h2>

            {/* Detected Language & Length Metrics */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              {currentPrompt.language_detected && (
                <span className="px-2.5 py-1 rounded-full bg-craft-surface border border-craft-cardBorder text-craft-highlight">
                  {currentPrompt.language_detected}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-craft-surface border border-craft-inputBorder text-craft-mutedText">
                {promptWordCount} words • ~{promptTokens} tokens
              </span>
            </div>
          </div>

          {/* Clarification banner if needed */}
          {currentPrompt.clarification_question && (
            <div className="p-3.5 sm:p-4 bg-craft-surface border border-craft-accent/30 rounded-2xl flex items-start gap-3 text-craft-mainText text-sm">
              <HelpCircle className="w-5 h-5 text-craft-accent shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-craft-accent font-serif text-base">Clarification Question</p>
                <p className="leading-relaxed text-xs sm:text-sm text-craft-mutedText">{currentPrompt.clarification_question}</p>
              </div>
            </div>
          )}

          <div className="bg-craft-card border border-craft-cardBorder rounded-2xl sm:rounded-3xl p-4 sm:p-7 shadow-2xl space-y-4">
            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-craft-cardBorder/60">
              <div className="text-[11px] sm:text-xs text-craft-mutedText font-mono font-medium">
                Ready for ChatGPT, Claude, Gemini, Copilot
              </div>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
                {/* Copy Button */}
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`px-3 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 min-h-[40px] active:scale-95 cursor-pointer ${
                    copied
                      ? 'bg-craft-primary/20 text-craft-highlight border border-craft-primary/30'
                      : 'bg-craft-surface hover:bg-craft-surfaceHover text-craft-mainText border border-craft-cardBorder/60'
                  }`}
                >
                  {copied ? <Check className="w-4 h-4 text-craft-primary" /> : <Copy className="w-4 h-4 text-craft-mutedText" />}
                  <span>{copied ? 'Copied!' : 'Copy'}</span>
                </button>

                {/* Download .md Button */}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold bg-craft-surface hover:bg-craft-surfaceHover text-craft-mainText border border-craft-cardBorder/60 transition-all flex items-center justify-center gap-1.5 min-h-[40px] active:scale-95 cursor-pointer"
                  title="Download as Markdown (.md)"
                >
                  <Download className="w-4 h-4 text-craft-mutedText" />
                  <span>Export .md</span>
                </button>

                {/* Edit Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    if (!isEditing) {
                      setEditText(currentPrompt.generated_prompt);
                    }
                    setIsEditing(!isEditing);
                  }}
                  className={`px-3 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 min-h-[40px] active:scale-95 cursor-pointer ${
                    isEditing
                      ? 'bg-craft-accent/20 text-craft-accent border border-craft-accent/40'
                      : 'bg-craft-surface hover:bg-craft-surfaceHover text-craft-mainText border border-craft-cardBorder/60'
                  }`}
                >
                  <Edit3 className="w-4 h-4 text-craft-mutedText" />
                  <span>{isEditing ? 'Editing' : 'Edit'}</span>
                </button>

                {/* Regenerate Button */}
                <button
                  type="button"
                  onClick={() => handleRegenerate(null, 'regenerate')}
                  disabled={isRegenerating}
                  className="px-3 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold bg-craft-surface hover:bg-craft-surfaceHover text-craft-mainText border border-craft-cardBorder/60 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 min-h-[40px] active:scale-95 cursor-pointer"
                  title="Generate alternative variation"
                >
                  <RotateCw className={`w-4 h-4 text-craft-primary ${isRegenerating && activeRefineLabel === 'regenerate' ? 'animate-spin' : ''}`} />
                  <span>{isRegenerating && activeRefineLabel === 'regenerate' ? 'Working...' : 'Regenerate'}</span>
                </button>

                {/* Save Toggle */}
                <button
                  type="button"
                  onClick={handleSaveToggle}
                  disabled={isTogglingSave}
                  className={`col-span-2 sm:col-span-1 px-3 py-2.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 min-h-[40px] active:scale-95 cursor-pointer ${
                    currentPrompt.is_saved
                      ? 'bg-craft-accent/20 text-craft-accent border border-craft-accent/40'
                      : 'bg-craft-surface hover:bg-craft-surfaceHover text-craft-mainText border border-craft-cardBorder/60'
                  } disabled:opacity-50`}
                >
                  <Bookmark className={`w-4 h-4 ${currentPrompt.is_saved ? 'fill-craft-accent text-craft-accent' : 'text-craft-mutedText'}`} />
                  <span>{currentPrompt.is_saved ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            </div>

            {/* Prompt Content Area */}
            {isEditing ? (
              <div className="space-y-3">
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  rows={8}
                  className="w-full p-3.5 sm:p-4 bg-craft-surface border border-craft-primary/50 rounded-xl sm:rounded-2xl text-base sm:text-sm font-mono text-craft-promptText leading-relaxed focus:outline-none focus:ring-2 focus:ring-craft-primary/20 transition-all resize-y"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditText(currentPrompt.generated_prompt);
                      setIsEditing(false);
                    }}
                    disabled={isSavingEdit}
                    className="px-4 py-2.5 text-xs font-medium text-craft-mutedText hover:text-craft-mainText bg-craft-surface hover:bg-craft-surfaceHover border border-craft-cardBorder rounded-xl transition-all cursor-pointer min-h-[40px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={isSavingEdit || !editText.trim()}
                    className="px-4 py-2.5 text-xs font-semibold text-craft-bg bg-craft-primary hover:bg-craft-primaryHover active:scale-95 rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[40px]"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingEdit ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-5 bg-[#152741] rounded-xl sm:rounded-2xl border border-craft-cardBorder/60 text-craft-promptText font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap selection:bg-craft-primary/40 selection:text-craft-highlight select-text overflow-x-auto break-words">
                {currentPrompt.generated_prompt}
              </div>
            )}

            {/* 1-Click Quick Refine Bar */}
            {!isEditing && (
              <div className="pt-2 space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] font-mono text-craft-mutedText flex items-center gap-1 mr-1">
                    <Sliders className="w-3 h-3 text-craft-accent" />
                    <span>Refine:</span>
                  </span>
                  {REFINE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isRegenerating}
                      onClick={() => handleRegenerate(preset.instruction, preset.id)}
                      className="px-2.5 py-1.5 bg-craft-surface hover:bg-craft-surfaceHover active:scale-95 border border-craft-cardBorder/60 rounded-lg text-[11px] sm:text-xs text-craft-mutedText hover:text-craft-mainText transition-all disabled:opacity-50 cursor-pointer min-h-[32px]"
                    >
                      {isRegenerating && activeRefineLabel === preset.id ? 'Refining...' : preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={isRegenerating}
                    onClick={() => setShowCustomRefine(!showCustomRefine)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs border transition-all cursor-pointer min-h-[32px] ${
                      showCustomRefine
                        ? 'bg-craft-primary/20 text-craft-highlight border-craft-primary/40'
                        : 'bg-craft-surface hover:bg-craft-surfaceHover text-craft-mutedText hover:text-craft-mainText border-craft-cardBorder/60'
                    }`}
                  >
                    💬 Custom Tweak
                  </button>
                </div>

                {showCustomRefine && (
                  <form onSubmit={handleCustomRefineSubmit} className="flex flex-col sm:flex-row gap-2 animate-fade-in">
                    <input
                      type="text"
                      value={customInstruction}
                      onChange={(e) => setCustomInstruction(e.target.value)}
                      placeholder="e.g. Make it target Python developers, or add JSON output format..."
                      className="flex-1 px-3.5 py-2 bg-craft-surface border border-craft-inputBorder rounded-xl text-base sm:text-xs text-craft-mainText placeholder:text-craft-mutedText/50 focus:outline-none focus:border-craft-primary"
                    />
                    <button
                      type="submit"
                      disabled={isRegenerating || !customInstruction.trim()}
                      className="px-4 py-2 bg-craft-primary hover:bg-craft-primaryHover active:scale-95 text-craft-bg font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[38px]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isRegenerating && activeRefineLabel === 'custom' ? 'Applying...' : 'Apply Tweak'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Original Idea Reference */}
            <div className="pt-3 border-t border-craft-cardBorder/40 flex items-start gap-2 text-xs text-craft-mutedText">
              <span className="font-semibold text-craft-mutedText shrink-0">Based on:</span>
              <span className="italic text-craft-mainText break-words">"{currentPrompt.original_idea}"</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
