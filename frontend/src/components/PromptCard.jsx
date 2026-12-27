import React, { useState, useRef, useEffect } from 'react';
import { 
  Copy, 
  Check, 
  Bookmark, 
  RotateCw, 
  Edit3, 
  Trash2, 
  Clock, 
  HelpCircle, 
  Save, 
  X,
  ExternalLink,
  Download,
  MoreHorizontal,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { formatDate } from '../utils/formatDate';
import { copyTextToClipboard } from '../utils/clipboard';
import { downloadPromptAsMarkdown } from '../utils/exportPrompt';

export default function PromptCard({
  prompt,
  onCopy,
  onSaveToggle,
  onRegenerate,
  onDeleteRequest,
  onUpdateText,
  onOpenInHome,
  addToast
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(prompt.generated_prompt);
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isTogglingSave, setIsTogglingSave] = useState(false);
  const menuRef = useRef(null);
  const previewRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const handleCopy = async () => {
    const textToCopy = isEditing ? editText : prompt.generated_prompt;
    const success = await copyTextToClipboard(textToCopy);
    if (success) {
      setCopied(true);
      if (onCopy) onCopy(prompt);
      else if (addToast) addToast('Copied! Ready to paste anywhere.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else if (addToast) {
      addToast('Could not copy automatically — please select and copy the text.', 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editText.trim() || isSavingEdit) return;
    setIsSavingEdit(true);
    try {
      if (onUpdateText) {
        await onUpdateText(prompt.id, editText.trim());
      }
      setIsEditing(false);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCancelEdit = () => {
    setEditText(prompt.generated_prompt);
    setIsEditing(false);
  };

  const handleSaveToggleClick = async () => {
    if (isTogglingSave) return;
    setIsTogglingSave(true);
    try {
      if (onSaveToggle) {
        await onSaveToggle(prompt);
      }
    } finally {
      setIsTogglingSave(false);
    }
  };

  const handleRegenerateClick = async () => {
    if (isRegenerating) return;
    setMenuOpen(false);
    setIsRegenerating(true);
    try {
      if (onRegenerate) {
        await onRegenerate(prompt);
      }
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleDownload = () => {
    setMenuOpen(false);
    const snapshot = isEditing ? { ...prompt, generated_prompt: editText } : prompt;
    downloadPromptAsMarkdown(snapshot);
    if (addToast) addToast('Downloaded as a Markdown file.', 'success');
  };

  useEffect(() => {
    if (isEditing || isExpanded) return undefined;
    const el = previewRef.current;
    if (!el) return undefined;

    const measure = () => {
      setIsTruncated(el.scrollHeight > el.clientHeight + 2);
    };
    measure();

    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [prompt.generated_prompt, isEditing, isExpanded]);

  const wordCount = prompt.generated_prompt
    ? prompt.generated_prompt.trim().split(/\s+/).length
    : 0;
  const showExpandToggle = isTruncated || isExpanded;
  const clarificationText =
    prompt.clarification_question &&
    prompt.clarification_question.trim().toLowerCase() !== 'null'
      ? prompt.clarification_question
      : null;

  return (
    <div className="group relative bg-craft-card border border-craft-cardBorder hover:border-craft-primary/50 rounded-2xl p-4 sm:p-5 transition-all duration-200 shadow-sm dark:shadow-md">
      {/* Compact Header: Date + Quiet Meta + 3 Clean Actions */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-craft-mutedText">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-craft-primary" />
            <span>{formatDate(prompt.created_at)}</span>
          </span>
          <span>•</span>
          <span>{wordCount} words</span>
          {prompt.language_detected && (
            <>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline">{prompt.language_detected}</span>
            </>
          )}
        </div>

        {/* 3 Clean Controls: Save, Copy, More */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSaveToggleClick}
            disabled={isTogglingSave}
            className={`p-2 rounded-xl min-w-[36px] min-h-[36px] flex items-center justify-center active:scale-95 cursor-pointer transition-all ${
              prompt.is_saved
                ? 'text-craft-accent bg-craft-accent/10 border border-craft-accent/30 hover:bg-craft-accent/20'
                : 'text-craft-mutedText hover:text-craft-mainText hover:bg-craft-surfaceHover'
            } disabled:opacity-50`}
            title={prompt.is_saved ? 'Remove from favorites' : 'Save to favorites'}
            aria-label="Bookmark prompt"
          >
            <Bookmark className={`w-4 h-4 ${prompt.is_saved ? 'fill-craft-accent' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className={`p-2 rounded-xl min-w-[36px] min-h-[36px] flex items-center justify-center active:scale-95 cursor-pointer transition-all ${
              copied
                ? 'text-craft-success bg-craft-success/15 border border-craft-success/30'
                : 'text-craft-mutedText hover:text-craft-mainText hover:bg-craft-surfaceHover'
            }`}
            title="Copy prompt"
            aria-label="Copy prompt"
          >
            {copied ? <Check className="w-4 h-4 text-craft-success" /> : <Copy className="w-4 h-4" />}
          </button>

          {/* More Actions Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              className={`p-2 rounded-xl min-w-[36px] min-h-[36px] flex items-center justify-center active:scale-95 cursor-pointer transition-all ${
                menuOpen
                  ? 'bg-craft-surfaceHover text-craft-mainText'
                  : 'text-craft-mutedText hover:text-craft-mainText hover:bg-craft-surfaceHover'
              }`}
              title="More options"
              aria-label="More options"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-craft-surface border border-craft-cardBorder rounded-xl shadow-lg py-1.5 z-30 animate-fade-in">
                {onOpenInHome && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenInHome(prompt);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-craft-primary" />
                    <span>Open in editor</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditText(prompt.generated_prompt);
                    setIsEditing(!isEditing);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-craft-mutedText" />
                  <span>{isEditing ? 'Cancel edit' : 'Edit text'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRegenerateClick}
                  disabled={isRegenerating}
                  className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className={`w-3.5 h-3.5 text-craft-primary ${isRegenerating ? 'animate-spin' : ''}`} />
                  <span>{isRegenerating ? 'Refreshing...' : 'Try another version'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full px-3.5 py-2 text-left text-xs text-craft-mainText hover:bg-craft-surfaceHover flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-craft-mutedText" />
                  <span>Download (.md)</span>
                </button>

                {onDeleteRequest && (
                  <>
                    <div className="my-1 border-t border-craft-cardBorder/60"></div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteRequest(prompt);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Original Note Heading */}
      <p className="text-sm font-medium text-craft-mainText leading-snug mb-3 break-words">
        &ldquo;{prompt.original_idea}&rdquo;
      </p>

      {/* Clarification Notice if expanded and present */}
      {isExpanded && clarificationText && (
        <div className="mb-3 p-3 bg-craft-input border border-craft-accent/30 rounded-xl flex items-start gap-2 text-xs text-craft-mainText">
          <HelpCircle className="w-4 h-4 text-craft-accent shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed text-craft-mutedText">{clarificationText}</div>
        </div>
      )}

      {/* Prompt Preview / Editor */}
      {isEditing ? (
        <div className="space-y-3">
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={7}
            className="w-full p-3.5 bg-craft-input border border-craft-primary/60 rounded-xl text-base sm:text-sm text-craft-promptText font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-craft-primary/20 transition-all resize-y"
            placeholder="Edit your prompt..."
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancelEdit}
              disabled={isSavingEdit}
              className="px-3.5 py-2 text-xs font-medium text-craft-mutedText hover:text-craft-mainText bg-craft-input hover:bg-craft-surfaceHover border border-craft-inputBorder rounded-lg transition-all flex items-center gap-1.5 cursor-pointer min-h-[36px]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              disabled={isSavingEdit || !editText.trim()}
              className="px-4 py-2 text-xs font-semibold text-craft-bg bg-craft-primary hover:bg-craft-primaryHover active:scale-95 rounded-lg shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer min-h-[36px]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingEdit ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div>
          <div
            ref={previewRef}
            className={`p-3.5 bg-craft-cardInset rounded-xl border border-craft-cardBorder/80 text-sm font-sans text-craft-promptText leading-relaxed whitespace-pre-wrap selection:bg-craft-primary/30 selection:text-craft-highlight break-words overflow-x-auto ${
              !isExpanded ? 'line-clamp-4' : ''
            }`}
          >
            {prompt.generated_prompt}
          </div>

          {showExpandToggle && (
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="mt-2 text-xs font-medium text-craft-primary hover:text-craft-primaryHover flex items-center gap-1 cursor-pointer"
            >
              {isExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Show less</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Show full prompt</span>
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
