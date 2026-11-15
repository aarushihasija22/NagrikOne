'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { syncOfflineQueue, getQueuedReports } from '@/lib/offline-queue';

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    // 1. Register Service Worker
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          console.log('[PWA] Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.warn('[PWA] Service Worker registration failed:', err);
        });
    }

    // 2. Track Online/Offline Status
    const handleOnline = async () => {
      setIsOffline(false);
      setIsSyncing(true);
      try {
        const res = await syncOfflineQueue();
        if (res.synced > 0) {
          console.log(`[PWA] Synced ${res.synced} offline report(s) successfully.`);
        }
      } finally {
        setIsSyncing(false);
        const remaining = await getQueuedReports();
        setQueuedCount(remaining.length);
      }
    };

    const handleOffline = async () => {
      setIsOffline(true);
      const queued = await getQueuedReports();
      setQueuedCount(queued.length);
    };

    if (typeof window !== 'undefined') {
      setIsOffline(!navigator.onLine);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      // Check if there are existing queued items on start
      getQueuedReports().then((q) => setQueuedCount(q.length));
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, []);

  return (
    <>
      {/* Offline Alert Strip */}
      {isOffline && (
        <div className="bg-amber-600 text-white text-xs font-medium px-4 py-2 flex items-center justify-between sticky top-0 z-50 shadow-md">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-200 shrink-0" />
            <span>
              You are currently offline. New reports will be saved locally and submitted automatically when reconnected.
            </span>
          </div>
          {queuedCount > 0 && (
            <span className="bg-amber-800/80 px-2 py-0.5 rounded text-[11px] font-bold">
              {queuedCount} queued
            </span>
          )}
        </div>
      )}

      {/* Syncing Alert Strip */}
      {isSyncing && (
        <div className="bg-blue-600 text-white text-xs font-medium px-4 py-2 flex items-center gap-2 sticky top-0 z-50 shadow-md">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-200" />
          <span>Reconnected! Syncing offline civic reports with municipal servers...</span>
        </div>
      )}

      {children}
    </>
  );
}
