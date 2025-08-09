import React, { createContext, useContext, useEffect, useState } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeType = 'light' | 'dark';

interface ThemeContextProps {
  theme: ThemeType;
  setTheme: (theme: ThemeType) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextProps>({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  console.log('ThemeProvider rendered');
  const [theme, setThemeState] = useState<ThemeType>('light');

  useEffect(() => {
    (async () => {
      const storedTheme = await AsyncStorage.getItem('app_theme');
      if (storedTheme === 'dark' || storedTheme === 'light') {
        setThemeState(storedTheme);
      } else {
        // Use system preference as default
        const colorScheme = Appearance.getColorScheme();
        setThemeState(colorScheme === 'dark' ? 'dark' : 'light');
      }
    })();
  }, []);

  useEffect(() => {
    console.log('ThemeProvider: theme changed to', theme);
  }, [theme]);

  const setTheme = (t: ThemeType) => {
    setThemeState(t);
    AsyncStorage.setItem('app_theme', t);
  };

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext); 