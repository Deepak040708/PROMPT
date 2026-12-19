import React, { useState, useEffect } from 'react';
import { Bookmark, Search, RefreshCw, X, Sparkles, Download } from 'lucide-react';
import { api } from '../api/client';
import PromptCard from '../components/PromptCard';
import DeleteModal from '../components/DeleteModal';
import { downloadPromptsCollectionAsMarkdown } from '../utils/exportPrompt';

export default function SavedPage({
  onSelectPromptForHome,
  onPromptUpdated,
  onPromptDeleted,
  addToast,
  navigateToTab
}) {
  const [prompts, setPrompts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const PAGE_SIZE = 50;

  useEffect(() => {
    let active = true;
    const fetchSaved = async () => {
      try {
        const data = await api.getSaved(search, PAGE_SIZE, 0);
        if (active) {
          setPrompts(data.prompts || []);
          setTotal(data.total || 0);
        }
      } catch (err) {
        if (active) {
          addToast(err.message || 'Failed to load saved prompts.', 'error');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    if (!search.trim()) {
      void fetchSaved();
      return () => {
        active = false;
      };
    }

    const timer = setTimeout(() => {
      void fetchSaved();
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, addToast]);

  const handleLoadMore = async () => {
    if (loadingMore || prompts.length >= total) return;
    setLoadingMore(true);
    try {
      const data = await api.getSaved(search, PAGE_SIZE, prompts.length);
      const nextItems = data.prompts || [];
      setPrompts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        return [...prev, ...nextItems.filter((p) => !existingIds.has(p.id))];
      });
      setTotal(data.total ?? total);
    } catch (err) {
      addToast(err.message || 'Failed to load more saved prompts.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaveToggle = async (prompt) => {
    try {
      const res = await api.toggleSavePrompt(prompt.id);
      setPrompts((prev) => prev.filter((p) => p.id !== prompt.id));
      setTotal((prev) => Math.max(0, prev - 1));
      if (onPromptUpdated) onPromptUpdated(res);
      addToast('Removed from favorites.', 'success');
    } catch {
      addToast("Couldn't update your bookmark right now.", 'error');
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

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await api.deletePrompt(deleteTarget.id);
      setPrompts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setTotal((prev) => Math.max(0, prev - 1));
      if (onPromptDeleted) onPromptDeleted(deleteTarget.id);
      addToast('Removed from saved prompts.', 'success');
      setDeleteTarget(null);
    } catch {
      addToast("Couldn't remove that prompt. Please try again.", 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-4xl text-craft-mainText flex items-center gap-2.5 sm:gap-3">
            <Bookmark className="w-6 h-6 sm:w-8 sm:h-8 text-craft-accent fill-craft-accent/20" />
            <span>Saved Prompts</span>
          </h1>
          <p className="text-xs sm:text-sm text-craft-mutedText mt-1">
            Your favorite prompts, kept close at hand whenever you need them.
          </p>
        </div>
        {(prompts.length > 0 || total > 0) && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {prompts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  downloadPromptsCollectionAsMarkdown(prompts, 'PromptCraft Saved Prompts');
                  addToast(`Downloaded ${prompts.length} saved prompt(s) as Markdown.`, 'success');
                }}
                className="text-xs font-medium text-craft-mainText hover:text-craft-highlight px-3 py-1.5 bg-craft-surface hover:bg-craft-surfaceHover border border-craft-cardBorder rounded-xl flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
                title="Download saved prompts as Markdown"
              >
                <Download className="w-3.5 h-3.5 text-craft-accent" />
                <span>Download all</span>
              </button>
            )}
            <div className="text-xs text-craft-accent px-3 py-1.5 bg-craft-surface border border-craft-inputBorder rounded-xl font-semibold">
              {total} saved
            </div>
          </div>
        )}
      </div>

      {/* Search Input (only shown when there are saved prompts or an active search) */}
      {(total > 0 || search.trim().length > 0) && (
        <div className="relative">
          <Search className="w-4 h-4 text-craft-mutedText/60 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your saved prompts..."
            className="w-full pl-10 sm:pl-11 pr-10 py-2.5 sm:py-3 bg-craft-input border border-craft-inputBorder rounded-xl sm:rounded-2xl text-base sm:text-sm text-craft-mainText placeholder:text-craft-mutedText/50 focus:outline-none focus:border-craft-accent focus:ring-2 focus:ring-craft-accent/20 transition-all"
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
      )}

      {/* Content */}
      {loading ? (
        <div className="py-16 text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-craft-accent animate-spin mx-auto" />
          <p className="text-sm text-craft-mutedText">Loading your favorites...</p>
        </div>
      ) : prompts.length === 0 ? (
        <div className="p-12 text-center bg-craft-surface/60 border border-craft-inputBorder rounded-3xl space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-craft-card border border-craft-cardBorder flex items-center justify-center mx-auto text-craft-accent">
            <Bookmark className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-lg text-craft-mainText">No saved prompts yet</h3>
          <p className="text-sm text-craft-mutedText max-w-sm mx-auto leading-relaxed">
            {search
              ? `No saved prompts matched "${search}".`
              : 'Tap the bookmark icon on any prompt you like to keep it here for quick access.'}
          </p>
          {!search && (
            <button
              onClick={() => navigateToTab('home')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-craft-primary hover:bg-craft-primaryHover text-craft-bg text-xs font-semibold rounded-xl transition-all shadow-sm cursor-pointer active:scale-95"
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
                <RefreshCw className={`w-3.5 h-3.5 text-craft-accent ${loadingMore ? 'animate-spin' : ''}`} />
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
