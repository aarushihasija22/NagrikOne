// src/lib/offline-queue.ts
// IndexedDB client-side report queue for offline civic issue reporting
import { supabase } from './supabase';

const DB_NAME = 'nagrikone_offline_db';
const STORE_NAME = 'queued_reports';
const DB_VERSION = 1;

export interface OfflineReportItem {
  id: string;
  timestamp: string;
  payload: any;
  status: 'queued' | 'syncing' | 'synced' | 'failed';
  error?: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in current environment'));
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: any) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Enqueue report into local IndexedDB when network is offline
 */
export async function enqueueOfflineReport(payload: any): Promise<OfflineReportItem> {
  const item: OfflineReportItem = {
    id: `offline_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    payload,
    status: 'queued',
  };

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    // Fallback to localStorage if IndexedDB is blocked
    try {
      const existing = JSON.parse(localStorage.getItem('nagrikone_offline_queue') || '[]');
      existing.push(item);
      localStorage.setItem('nagrikone_offline_queue', JSON.stringify(existing));
    } catch {}
  }

  return item;
}

/**
 * Fetch all queued offline reports
 */
export async function getQueuedReports(): Promise<OfflineReportItem[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      return JSON.parse(localStorage.getItem('nagrikone_offline_queue') || '[]');
    } catch {
      return [];
    }
  }
}

/**
 * Remove an item from the queue after successful synchronization
 */
export async function removeQueuedReport(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const existing: OfflineReportItem[] = JSON.parse(
        localStorage.getItem('nagrikone_offline_queue') || '[]'
      );
      const filtered = existing.filter((i) => i.id !== id);
      localStorage.setItem('nagrikone_offline_queue', JSON.stringify(filtered));
    } catch {}
  }
}

/**
 * Attempt to drain and synchronize the offline queue when online
 */
export async function syncOfflineQueue(): Promise<{ synced: number; failed: number; authRequired?: boolean }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }

  const queued = await getQueuedReports();
  if (queued.length === 0) return { synced: 0, failed: 0 };

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    // Session is invalid or user is logged out: do NOT drop the queue! Retain reports.
    return { synced: 0, failed: 0, authRequired: true };
  }

  let synced = 0;
  let failed = 0;

  for (const item of queued) {
    try {
      const res = await fetch('/api/reports/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(item.payload),
      });

      if (res.ok) {
        await removeQueuedReport(item.id);
        synced++;
      } else if (res.status === 401) {
        // Session invalid: do not drop queue, prompt login
        return { synced, failed, authRequired: true };
      } else {
        failed++;
      }
    } catch (err) {
      failed++;
    }
  }

  return { synced, failed };
}
