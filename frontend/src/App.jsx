import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import Toast from './components/Toast';
import HomePage from './pages/HomePage';
import HistoryPage from './pages/HistoryPage';
import SavedPage from './pages/SavedPage';
import SettingsPage from './pages/SettingsPage';
import { api } from './api/client';

const TAB_HASHES = {
  home: '#create',
  history: '#history',
  saved: '#saved',
  settings: '#preferences',
};

function getTabFromHash() {
  if (typeof window === 'undefined') return 'home';
  const hash = window.location.hash.toLowerCase();
  if (hash === '#history') return 'history';
  if (hash === '#saved') return 'saved';
  if (hash === '#preferences' || hash === '#settings') return 'settings';
  return 'home';
}

export default function App() {
  const [currentTab, setCurrentTab] = useState(getTabFromHash);

  const navigateTab = useCallback((nextTab) => {
    const normalized = TAB_HASHES[nextTab] ? nextTab : 'home';
    const targetHash = TAB_HASHES[normalized];
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setCurrentTab(normalized);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onHashChange = () => {
      setCurrentTab(getTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const [currentPrompt, setCurrentPrompt] = useState(null);
  const [versionStack, setVersionStack] = useState({
    promptId: null,
    items: [],
    index: 0
  });
  const [savedCount, setSavedCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      const saved = localStorage.getItem('promptcraft_theme');
      return saved === 'dark' || saved === 'auto' ? saved : 'light';
    } catch {
      return 'light';
    }
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = theme === 'auto' ? (systemPrefersDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    const isDark = resolvedTheme === 'dark';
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
  }, [theme, resolvedTheme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const currentIsDark = prev === 'auto' ? systemPrefersDark : prev === 'dark';
      return currentIsDark ? 'light' : 'dark';
    });
  }, [systemPrefersDark]);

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
      setVersionStack({ promptId: null, items: [], index: 0 });
    }
    api.getSaved('', 1, 0).then((data) => setSavedCount(data.total || 0)).catch(() => {});
  };

  const handleHistoryCleared = () => {
    setCurrentPrompt(null);
    setVersionStack({ promptId: null, items: [], index: 0 });
    setSavedCount(0);
  };

  const handleSelectPromptForHome = (prompt) => {
    setCurrentPrompt(prompt);
    if (versionStack.promptId !== prompt?.id) {
      setVersionStack({
        promptId: prompt?.id || null,
        items: prompt ? [prompt] : [],
        index: 0
      });
    }
    navigateTab('home');
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-craft-bg text-craft-mainText selection:bg-craft-primary/30 selection:text-craft-highlight font-sans">
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={navigateTab}
        savedCount={savedCount}
        theme={resolvedTheme}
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
            versionStack={versionStack}
            setVersionStack={setVersionStack}
          />
        )}

        {currentTab === 'history' && (
          <HistoryPage
            onSelectPromptForHome={handleSelectPromptForHome}
            onPromptUpdated={handlePromptUpdated}
            onPromptDeleted={handlePromptDeleted}
            addToast={addToast}
            navigateToTab={navigateTab}
          />
        )}

        {currentTab === 'saved' && (
          <SavedPage
            onSelectPromptForHome={handleSelectPromptForHome}
            onPromptUpdated={handlePromptUpdated}
            onPromptDeleted={handlePromptDeleted}
            addToast={addToast}
            navigateToTab={navigateTab}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsPage
            addToast={addToast}
            theme={theme}
            setTheme={setTheme}
            onHistoryCleared={handleHistoryCleared}
          />
        )}
      </main>

      {/* Toast Notification Container */}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
