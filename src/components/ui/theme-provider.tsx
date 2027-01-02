"use client";

import { useHydrated } from "@/hooks/use-hydrated";
import { THEME_STORAGE_KEY } from "@/lib/site";
import { createContext, useContext, useEffect, useState, useCallback } from "react";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    if (localStorage.getItem(THEME_STORAGE_KEY) === "light") return "light";
  } catch {
    // Storage can be disabled without preventing the page from rendering.
  }
  return "dark";
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const ready = useHydrated();
  const [preference, setTheme] = useState<Theme>(getInitialTheme);
  const theme = ready ? preference : "dark";

  useEffect(() => {
    if (!ready) return;
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme, ready]);

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* optional preference */ }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
