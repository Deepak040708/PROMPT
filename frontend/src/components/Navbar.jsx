import React from 'react';
import { Sparkles, History, Bookmark, Settings as SettingsIcon, Sun, Moon } from 'lucide-react';
import LogoMark from './LogoMark';

export default function Navbar({ currentTab, setCurrentTab, savedCount = 0, theme = 'light', toggleTheme }) {
  const navItems = [
    { id: 'home', label: 'Create', icon: Sparkles },
    { id: 'history', label: 'History', icon: History },
    { id: 'saved', label: 'Saved', icon: Bookmark, badge: savedCount > 0 ? savedCount : null },
  ];

  const isDark = theme === 'dark';

  return (
    <>
      {/* Slim Top Header */}
      <header className="sticky top-0 z-40 w-full border-b border-craft-cardBorder/80 bg-craft-surface/90 backdrop-blur-md transition-colors">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setCurrentTab('home')}
            className="flex items-center gap-2.5 cursor-pointer group select-none"
          >
            <div className="w-8 h-8 rounded-xl bg-craft-input border border-craft-cardBorder flex items-center justify-center group-hover:border-craft-primary transition-colors">
              <LogoMark className="w-5 h-5 group-hover:scale-105 transition-transform duration-200" />
            </div>
            <span className="font-serif text-lg sm:text-xl tracking-wide text-craft-mainText group-hover:text-craft-primary transition-colors">
              PromptCraft
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Desktop Navigation: 3 Core Tabs */}
            <nav className="hidden sm:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentTab(item.id)}
                    className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all select-none cursor-pointer ${
                      isActive
                        ? 'text-craft-mainText bg-craft-cardInset border border-craft-cardBorder'
                        : 'text-craft-mutedText hover:text-craft-mainText hover:bg-craft-surfaceHover'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-craft-primary' : 'text-craft-mutedText'}`} />
                    <span>{item.label}</span>
                    {Boolean(item.badge) && (
                      <span className={`px-1.5 text-[10px] font-medium rounded-full ${
                        isActive 
                          ? 'bg-craft-primary text-craft-bg' 
                          : 'bg-craft-cardInset text-craft-mutedText border border-craft-cardBorder'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Quiet Utility Icons: Theme & Preferences */}
            <div className="flex items-center gap-1.5 sm:pl-1.5 sm:border-l sm:border-craft-cardBorder/60">
              {toggleTheme && (
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="p-2 rounded-xl bg-craft-input hover:bg-craft-surfaceHover border border-craft-cardBorder text-craft-mutedText hover:text-craft-mainText transition-all flex items-center justify-center min-w-[36px] min-h-[36px] cursor-pointer active:scale-95 select-none"
                  title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                >
                  {isDark ? (
                    <Sun className="w-4 h-4 text-craft-accent" />
                  ) : (
                    <Moon className="w-4 h-4 text-craft-primary" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setCurrentTab('settings')}
                className={`p-2 rounded-xl border transition-all flex items-center justify-center min-w-[36px] min-h-[36px] cursor-pointer active:scale-95 select-none ${
                  currentTab === 'settings'
                    ? 'bg-craft-cardInset border-craft-primary text-craft-primary'
                    : 'bg-craft-input hover:bg-craft-surfaceHover border-craft-cardBorder text-craft-mutedText hover:text-craft-mainText'
                }`}
                title="Preferences"
                aria-label="Preferences"
              >
                <SettingsIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar: Clean 3-Tab Thumb Bar */}
      <nav 
        aria-label="Mobile Navigation" 
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-craft-surface/95 backdrop-blur-xl border-t border-craft-cardBorder px-3 py-1 flex items-center justify-around shadow-lg"
        style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrentTab(item.id)}
              className={`flex-1 py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-all relative select-none min-h-[48px] active:scale-95 cursor-pointer ${
                isActive
                  ? 'text-craft-highlight font-semibold'
                  : 'text-craft-mutedText hover:text-craft-mainText'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon className={`w-5 h-5 transition-colors ${isActive ? 'text-craft-primary' : 'text-craft-mutedText'}`} />
                {Boolean(item.badge) && (
                  <span className="absolute -top-1 -right-2 px-1 text-[9px] font-bold bg-craft-primary text-craft-bg rounded-full min-w-[14px] text-center leading-tight">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
