'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

interface ConfirmationBadgeContextType {
  needsConfirmationCount: number;
  setNeedsConfirmationCount: React.Dispatch<React.SetStateAction<number>>;
  refreshCount: () => Promise<void>;
}

const ConfirmationBadgeContext = createContext<ConfirmationBadgeContextType>({
  needsConfirmationCount: 0,
  setNeedsConfirmationCount: () => {},
  refreshCount: async () => {},
});

export function ConfirmationBadgeProvider({ children }: { children: React.ReactNode }) {
  const [needsConfirmationCount, setNeedsConfirmationCount] = useState<number>(0);

  const refreshCount = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setNeedsConfirmationCount(0);
        return;
      }
      const res = await fetch('/api/my-issues/count', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.needs_my_confirmation === 'number') {
          setNeedsConfirmationCount(data.needs_my_confirmation);
        }
      }
    } catch {
      // Ignore network errors
    }
  }, []);

  useEffect(() => {
    // 1. Initial auth check
    refreshCount();

    // 2. Listen to session changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        refreshCount();
      } else {
        setNeedsConfirmationCount(0);
      }
    });

    // 3. Listen to window focus & custom confirmation events
    const handleFocus = () => {
      refreshCount();
    };
    const handleConfirmationUpdated = () => {
      refreshCount();
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('nagrikone:confirmation_updated', handleConfirmationUpdated);

    return () => {
      subscription?.unsubscribe();
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('nagrikone:confirmation_updated', handleConfirmationUpdated);
    };
  }, [refreshCount]);

  return (
    <ConfirmationBadgeContext.Provider
      value={{ needsConfirmationCount, setNeedsConfirmationCount, refreshCount }}
    >
      {children}
    </ConfirmationBadgeContext.Provider>
  );
}

export function useConfirmationBadge() {
  return useContext(ConfirmationBadgeContext);
}
