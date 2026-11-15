'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import en from '../../locales/en.json';
import hi from '../../locales/hi.json';
import pa from '../../locales/pa.json';
import mr from '../../locales/mr.json';
import ta from '../../locales/ta.json';
import bn from '../../locales/bn.json';

export type Language = 'en' | 'hi' | 'pa' | 'mr' | 'ta' | 'bn';

export const LANGUAGES: { code: Language; name: string; nativeName: string }[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' }
];

const dictionaries: Record<string, Record<string, any>> = {
  en,
  hi,
  pa,
  mr,
  ta,
  bn
};

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextType>({
  language: 'en',
  setLanguage: () => {},
  t: (key) => key
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('nagrikone_lang') as Language;
      if (saved && (dictionaries[saved] || ['en', 'hi', 'pa', 'mr', 'ta', 'bn'].includes(saved))) {
        setLanguageState(saved);
      }
    } catch {
      // Ignore localStorage access failures
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('nagrikone_lang', lang);
    } catch {}
  };

  const t = (key: string, params?: Record<string, string | number>): string => {
    const dict = dictionaries[language] || dictionaries.en;
    const parts = key.split('.');
    let val: any = dict;
    for (const p of parts) {
      if (val && typeof val === 'object' && p in val) {
        val = val[p];
      } else {
        let fallbackVal: any = dictionaries.en;
        for (const fp of parts) {
          if (fallbackVal && typeof fallbackVal === 'object' && fp in fallbackVal) {
            fallbackVal = fallbackVal[fp];
          } else {
            return key;
          }
        }
        val = fallbackVal;
        break;
      }
    }

    if (typeof val !== 'string') return key;

    if (params) {
      return Object.entries(params).reduce((acc, [k, v]) => {
        return acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }, val);
    }

    return val;
  };

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useTranslation() {
  return useContext(I18nContext);
}
