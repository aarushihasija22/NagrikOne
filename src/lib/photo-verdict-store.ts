// src/lib/photo-verdict-store.ts
// Persistent Photo Verdict Store backed by Supabase `photo_verdicts` table
// with persistent disk cache for resilience across server restarts.
// Eliminates in-memory state on Vercel serverless.

import fs from 'node:fs';
import path from 'node:path';
import { getServiceSupabase } from './supabase';

export interface StoredVerdict {
  photoHash: string;
  verdict: 'pass' | 'soft_pass' | 'blocked' | 'unchecked';
  category?: string;
  categoryConfidence?: number;
  severity?: 1 | 2 | 3;
  rejectReason?: string | null;
  summary?: string;
  needsReview?: boolean;
  analyzedAt: number;
}

const CACHE_FILE = path.join(process.cwd(), '.photo_verdicts_cache.json');

function readDiskCache(): Record<string, StoredVerdict> {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const data = fs.readFileSync(CACHE_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.warn('[Photo Verdict Store] Failed to read disk cache:', err);
  }
  return {};
}

function writeDiskCache(cache: Record<string, StoredVerdict>) {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Photo Verdict Store] Failed to write disk cache:', err);
  }
}

/**
 * Record a photo verdict permanently in Supabase table `photo_verdicts`
 * and local persistent disk cache.
 */
export async function recordPhotoVerdict(
  hash: string,
  verdictData: Omit<StoredVerdict, 'photoHash' | 'analyzedAt'>
): Promise<StoredVerdict> {
  const entry: StoredVerdict = {
    photoHash: hash,
    ...verdictData,
    analyzedAt: Date.now()
  };

  // 1. Persist to disk cache
  try {
    const cache = readDiskCache();
    cache[hash] = entry;
    writeDiskCache(cache);
  } catch (cacheErr) {
    console.warn('[Photo Verdict Store] Disk cache write failed:', cacheErr);
  }

  // 2. Persist to Supabase `photo_verdicts` table via service role
  try {
    const supabase = getServiceSupabase();
    const { error } = await supabase.from('photo_verdicts').upsert({
      hash,
      verdict: verdictData.verdict,
      category: verdictData.category || null,
      confidence: verdictData.categoryConfidence != null ? Number(verdictData.categoryConfidence.toFixed(3)) : null,
      severity: verdictData.severity || null,
      reject_reason: verdictData.rejectReason || null,
      summary: verdictData.summary || null,
      needs_review: verdictData.needsReview ?? false,
      created_at: new Date().toISOString()
    });

    if (error) {
      console.warn('[Photo Verdict Store] Supabase upsert note:', error.message);
    }
  } catch (dbErr: any) {
    console.warn('[Photo Verdict Store] Supabase connection note:', dbErr.message);
  }

  return entry;
}

/**
 * Retrieve a stored photo verdict by its SHA-256 hash.
 * Checks Supabase `photo_verdicts` table first, with fallback to persistent disk cache.
 */
export async function getStoredPhotoVerdict(hash: string): Promise<StoredVerdict | undefined> {
  if (!hash) return undefined;

  // 1. Try reading from Supabase `photo_verdicts` table
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('photo_verdicts')
      .select('*')
      .eq('hash', hash)
      .maybeSingle();

    if (data && !error) {
      return {
        photoHash: data.hash,
        verdict: data.verdict as any,
        category: data.category || undefined,
        categoryConfidence: data.confidence ? Number(data.confidence) : undefined,
        severity: data.severity ? (data.severity as 1 | 2 | 3) : undefined,
        rejectReason: data.reject_reason || null,
        summary: data.summary || undefined,
        needsReview: data.needs_review ?? false,
        analyzedAt: data.created_at ? new Date(data.created_at).getTime() : Date.now()
      };
    }
  } catch (dbErr: any) {
    // Network or table not yet applied in remote dashboard; fallback to disk cache
  }

  // 2. Fallback to persistent disk cache
  const cache = readDiskCache();
  return cache[hash];
}
