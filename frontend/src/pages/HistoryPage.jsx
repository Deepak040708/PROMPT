import React, { useState, useEffect } from 'react';
import { Search, History as HistoryIcon, Bookmark, RefreshCw, X, Download, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import PromptCard from '../components/PromptCard';
import DeleteModal from '../components/DeleteModal';
import { downloadPromptsCollectionAsMarkdown } from '../utils/exportPrompt';

export default function HistoryPage({
  onSelectPromptForHome,
  onPromptUpdated,
  onPromptDeleted,
  addToast,
  navigateToTab
}) {
  const [prompts, setPrompts] = useState([]);
  const [search, setSearch] = useState('');
  const [savedFilter, setSavedFilter] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState(0);

  // Deletion modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const PAGE_SIZE = 50;

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = savedFilter
          ? await api.getSaved(search, PAGE_SIZE, 0)
          : await api.getHistory(search, PAGE_SIZE, 0);
        if (active) {
          setPrompts(data.prompts || []);
          setTotal(data.total || 0);
        }
      } catch (err) {
        if (active) {
          addToast(err.message || 'Failed to load history.', 'error');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, savedFilter, addToast]);

  const handleLoadMore = async () => {
    if (loadingMore || prompts.length >= total) return;
    setLoadingMore(true);
    try {
      const data = savedFilter
        ? await api.getSaved(search, PAGE_SIZE, prompts.length)
        : await api.getHistory(search, PAGE_SIZE, prompts.length);
      const nextItems = data.prompts || [];
      setPrompts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        return [...prev, ...nextItems.filter((p) => !existingIds.has(p.id))];
      });
      setTotal(data.total ?? total);
    } catch (err) {
      addToast(err.message || 'Failed to load more prompts.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaveToggle = async (prompt) => {
    try {
      const res = await api.toggleSavePrompt(prompt.id);
      setPrompts((prev) =>
        prev.map((p) => (p.id === res.id ? res : p))
      );
      if (onPromptUpdated) onPromptUpdated(res);
      addToast(res.is_saved ? 'Saved to your favorites.' : 'Removed from favorites.', 'success');
    } catch {
      addToast("Couldn't update your bookmark right now.", 'error');
    }
  };

  const handleRegenerate = async (prompt) => {
    try {
      const res = await api.regeneratePrompt(prompt.id, prompt.original_idea);
      setPrompts((prev) =>
        prev.map((p) => (p.id === res.id ? res : p))
      );
      if (onPromptUpdated) onPromptUpdated(res);
      addToast("Here's a fresh take!", 'success');
    } catch {
      addToast("Couldn't refresh right now. Please try again.", 'error');
    }
  };

  const handleUpdateText = async (id, newText) => {
    const res = await api.updatePrompt(id, newText);
    setPrompts((prev) =>
      prev.map((p) => (p.id === res.id ? res : p))
    );
    if (onPromptUpdated) onPromptUpdated(res);
    addToast('Saved your edits.', 'success');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await api.deletePrompt(deleteTarget.id);
      setPrompts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setTotal((prev) => Math.max(0, prev - 1));
      if (onPromptDeleted) onPromptDeleted(deleteTarget.id);
      addToast('Removed from history.', 'success');
      setDeleteTarget(null);
    } catch {
      addToast("Couldn't remove that prompt. Please try again.", 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-4xl text-craft-mainText flex items-center gap-2.5 sm:gap-3">
            <HistoryIcon className="w-6 h-6 sm:w-8 sm:h-8 text-craft-primary" />
            <span>Your History</span>
          </h1>
          <p className="text-xs sm:text-sm text-craft-mutedText mt-1">
            Everything you&apos;ve created on this device — search, tweak, or revisit anytime.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {prompts.length > 0 && (
            <button
              type="button"
              onClick={() => {
                downloadPromptsCollectionAsMarkdown(prompts, 'PromptCraft History');
                addToast(`Downloaded ${prompts.length} prompt(s) as Markdown.`, 'success');
              }}
              className="text-xs font-medium text-craft-mainText hover:text-craft-highlight px-3 py-1.5 bg-craft-surface hover:bg-craft-surfaceHover border border-craft-cardBorder rounded-xl flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              title="Download visible history as Markdown"
            >
              <Download className="w-3.5 h-3.5 text-craft-primary" />
              <span>Download all</span>
            </button>
          )}
          <div className="text-xs text-craft-mutedText px-3 py-1.5 bg-craft-surface border border-craft-inputBorder rounded-xl">
            {total} {total === 1 ? 'prompt' : 'prompts'}
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-craft-mutedText/60 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your past ideas or prompts..."
            className="w-full pl-10 sm:pl-11 pr-10 py-2.5 sm:py-3 bg-craft-input border border-craft-inputBorder rounded-xl sm:rounded-2xl text-base sm:text-sm text-craft-mainText placeholder:text-craft-mutedText/50 focus:outline-none focus:border-craft-primary focus:ring-2 focus:ring-craft-primary/20 transition-all"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-craft-mutedText hover:text-craft-mainText p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSavedFilter(false)}
            className={`flex-1 sm:flex-initial px-4 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl text-xs font-semibold transition-all cursor-pointer min-h-[42px] flex items-center justify-center ${
              !savedFilter
                ? 'bg-craft-primary text-craft-bg shadow-sm'
                : 'bg-craft-surface hover:bg-craft-surfaceHover text-craft-mutedText border border-craft-inputBorder'
            }`}
          >
            All
          </button>
          <button
            onClick={() => setSavedFilter(true)}
            className={`flex-1 sm:flex-initial px-4 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px] ${
              savedFilter
                ? 'bg-craft-accent text-craft-bg shadow-sm'
                : 'bg-craft-surface hover:bg-craft-surfaceHover text-craft-mutedText border border-craft-inputBorder'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Saved</span>
          </button>
        </div>
      </div>

      {/* Prompts List */}
      {loading ? (
        <div className="py-16 text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-craft-primary animate-spin mx-auto" />
          <p className="text-sm text-craft-mutedText">Loading your history...</p>
        </div>
      ) : prompts.length === 0 ? (
        <div className="p-12 text-center bg-craft-surface/60 border border-craft-inputBorder rounded-3xl space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-craft-card border border-craft-cardBorder flex items-center justify-center mx-auto text-craft-mutedText">
            <HistoryIcon className="w-6 h-6 text-craft-primary" />
          </div>
          <h3 className="font-serif text-lg text-craft-mainText">Nothing here yet</h3>
          <p className="text-sm text-craft-mutedText max-w-sm mx-auto leading-relaxed">
            {search
              ? `No prompts matched "${search}". Try another keyword.`
              : 'Once you shape a prompt, it will stay right here on this device so you can revisit it anytime.'}
          </p>
          {!search && navigateToTab && (
            <button
              type="button"
              onClick={() => navigateToTab('home')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-craft-primary hover:bg-craft-primaryHover active:scale-95 text-craft-bg text-xs font-semibold rounded-xl transition-all shadow-sm cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-craft-bg" />
              <span>Create Your First Prompt</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {prompts.map((p) => (
            <PromptCard
              key={p.id}
              prompt={p}
              onCopy={() => addToast('Copied! Ready to paste anywhere.', 'success')}
              onSaveToggle={handleSaveToggle}
              onRegenerate={handleRegenerate}
              onDeleteRequest={(item) => setDeleteTarget(item)}
              onUpdateText={handleUpdateText}
              onOpenInHome={(item) => onSelectPromptForHome(item)}
              addToast={addToast}
            />
          ))}

          {prompts.length < total && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="px-5 py-2.5 bg-craft-surface hover:bg-craft-surfaceHover border border-craft-cardBorder text-craft-mainText text-xs font-semibold rounded-xl transition-all inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer active:scale-95 min-h-[42px]"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-craft-primary ${loadingMore ? 'animate-spin' : ''}`} />
                <span>
                  {loadingMore ? 'Loading...' : `Load More (${total - prompts.length} remaining)`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <DeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        promptTitle={deleteTarget?.original_idea}
        isDeleting={isDeleting}
      />
    </div>
  );
}
