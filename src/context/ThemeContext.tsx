import React, { createContext, useContext, useState } from 'react';
import { applyThemeToDocument, type CampusTheme, CAMPUS_THEMES } from '../lib/themeEngine.ts';

interface ThemeContextValue {
  theme: CampusTheme;
  isLight: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: CAMPUS_THEMES[0],
  isLight: false,
});

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: CampusTheme;
  children: React.ReactNode;
}) {
  const [theme] = useState<CampusTheme>(() => {
    applyThemeToDocument(initialTheme);
    return initialTheme;
  });

  return (
    <ThemeContext.Provider value={{ theme, isLight: theme.mode === 'light' }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
