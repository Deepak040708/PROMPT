import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import Toast from './components/Toast';
import HomePage from './pages/HomePage';
import HistoryPage from './pages/HistoryPage';
import SavedPage from './pages/SavedPage';
import SettingsPage from './pages/SettingsPage';
import { api } from './api/client';
import { Lock } from 'lucide-react';
import LogoMark from './components/LogoMark';

export default function App() {
  const [currentTab, setCurrentTab] = useState('home');
  const [currentPrompt, setCurrentPrompt] = useState(null);
  const [savedCount, setSavedCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      return localStorage.getItem('promptcraft_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#101414' : '#FAF8F5');
    }
    try {
      localStorage.setItem('promptcraft_theme', theme);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Toast notification helper
  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let active = true;
    const loadSavedCount = async () => {
      try {
        const savedData = await api.getSaved('', 1, 0);
        if (active) {
          setSavedCount(savedData.total || 0);
        }
      } catch (err) {
        console.warn('Initial fetch error:', err.message);
      }
    };
    void loadSavedCount();
    return () => {
      active = false;
    };
  }, []);

  // Handlers for synchronizing state across tabs
  const handlePromptUpdated = (updated) => {
    if (currentPrompt?.id === updated.id) {
      setCurrentPrompt(updated);
    }
    api.getSaved('', 1, 0).then((data) => setSavedCount(data.total || 0)).catch(() => {});
  };

  const handlePromptDeleted = (deletedId) => {
    if (currentPrompt?.id === deletedId) {
      setCurrentPrompt(null);
    }
    api.getSaved('', 1, 0).then((data) => setSavedCount(data.total || 0)).catch(() => {});
  };

  const handleSelectPromptForHome = (prompt) => {
    setCurrentPrompt(prompt);
    setCurrentTab('home');
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-craft-bg text-craft-mainText selection:bg-craft-primary/30 selection:text-craft-highlight font-sans">
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        savedCount={savedCount}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      {/* Main Content View */}
      <main className="flex-1 pb-24 sm:pb-16">
        {currentTab === 'home' && (
          <HomePage
            currentPrompt={currentPrompt}
            setCurrentPrompt={setCurrentPrompt}
            onPromptUpdated={handlePromptUpdated}
            addToast={addToast}
          />
        )}

        {currentTab === 'history' && (
          <HistoryPage
            onSelectPromptForHome={handleSelectPromptForHome}
            onPromptUpdated={handlePromptUpdated}
            onPromptDeleted={handlePromptDeleted}
            addToast={addToast}
            navigateToTab={setCurrentTab}
          />
        )}

        {currentTab === 'saved' && (
          <SavedPage
            onSelectPromptForHome={handleSelectPromptForHome}
            onPromptUpdated={handlePromptUpdated}
            onPromptDeleted={handlePromptDeleted}
            addToast={addToast}
            navigateToTab={setCurrentTab}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsPage addToast={addToast} />
        )}
      </main>

      {/* Warm Human Footer */}
      <footer className="mb-16 sm:mb-0 border-t border-craft-borderSubtle bg-craft-surface/60 py-6 sm:py-8 text-xs text-craft-mutedText">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <LogoMark className="w-4 h-4" />
            <span className="font-semibold text-craft-mainText">PromptCraft</span>
            <span className="text-craft-mutedText">— Turn rough ideas into clear words</span>
          </div>

          <div className="flex items-center gap-2 text-craft-mutedText text-xs">
            <Lock className="w-3.5 h-3.5 text-craft-primary" />
            <span>Private to this device</span>
          </div>
        </div>
      </footer>

      {/* Toast Notification Container */}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
