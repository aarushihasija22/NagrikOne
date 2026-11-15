'use client';

import React from 'react';
import { useTranslation, LANGUAGES, Language } from '@/lib/i18n';
import { Globe } from 'lucide-react';

export function LanguageDropdown({ className = '' }: { className?: string }) {
  const { language, setLanguage } = useTranslation();

  return (
    <div className={`relative inline-flex items-center gap-1.5 ${className}`}>
      <Globe className="w-4 h-4 text-slate-500" aria-hidden="true" />
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
        className="bg-transparent text-sm font-medium text-slate-700 hover:text-slate-900 border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A] cursor-pointer"
        aria-label="Select Language"
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName} ({lang.name})
          </option>
        ))}
      </select>
    </div>
  );
}
