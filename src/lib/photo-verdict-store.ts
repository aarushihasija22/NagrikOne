// src/lib/photo-verdict-store.ts
// Authoritative Photo Verdict Store backed permanently by Supabase.
// Fail-Closed: Rejects reports and returns 5xx if service-role connection is missing
// or Supabase read/write fails.
// Local JSON cache is strictly prohibited when NODE_ENV === 'production'.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

function readDiskCache(): Record<string, StoredVerdict> {
  if (isProduction()) {
    // Local JSON cache is strictly prohibited in production
    return {};
  }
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
  if (isProduction()) {
    // Local JSON cache is strictly prohibited in production
    return;
  }
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Photo Verdict Store] Failed to write disk cache:', err);
  }
}

/**
 * Record a photo verdict in authoritative Supabase store (`photo_verdicts` table).
 * Fails closed if service role is missing or Supabase write fails.
 */
export async function recordPhotoVerdict(
  hash: string,
  verdictData: Omit<StoredVerdict, 'photoHash' | 'analyzedAt'>
): Promise<StoredVerdict> {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing. Authoritative photo verdict store cannot be accessed.');
  }

  const supabase = getServiceSupabase();
  if (!supabase) {
    throw new Error('Supabase client is unavailable. Authoritative photo verdict store cannot be accessed.');
  }

  // Do not record transient unchecked failures to persistent store
  if (verdictData.verdict === 'unchecked') {
    return {
      photoHash: hash,
      ...verdictData,
      analyzedAt: Date.now()
    };
  }

  const entry: StoredVerdict = {
    photoHash: hash,
    ...verdictData,
    analyzedAt: Date.now()
  };

  // 1. Try Supabase `photo_verdicts` table
  const { error: pvError } = await supabase.from('photo_verdicts').upsert({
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

  if (pvError) {
    if (pvError.code === 'PGRST205') {
      // Table photo_verdicts not yet migrated in Supabase Dashboard: persist to Supabase `poi_cache`
      const md5Hex = crypto.createHash('md5').update('pv_' + hash).digest('hex');
      const uuid = `${md5Hex.slice(0, 8)}-${md5Hex.slice(8, 12)}-${md5Hex.slice(12, 16)}-${md5Hex.slice(16, 20)}-${md5Hex.slice(20, 32)}`;
      
      const { error: fbError } = await supabase.from('poi_cache').upsert({
        id: uuid,
        cell: 'photo_verdict',
        type: 'market',
        name: 'pv_' + hash,
        geojson: entry as any
      });

      if (fbError) {
        throw new Error(`Failed to record authoritative photo verdict in Supabase: ${fbError.message}`);
      }
    } else {
      throw new Error(`Failed to record authoritative photo verdict in Supabase: ${pvError.message}`);
    }
  }

  // Update disk cache only in non-production local development
  if (!isProduction()) {
    try {
      const cache = readDiskCache();
      cache[hash] = entry;
      writeDiskCache(cache);
    } catch {}
  }

  return entry;
}

/**
 * Retrieve a stored photo verdict by its SHA-256 hash from authoritative Supabase store.
 * Fails closed if service role is missing or Supabase read fails.
 */
export async function getStoredPhotoVerdict(hash: string): Promise<StoredVerdict | undefined> {
  if (!hash) return undefined;

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is missing. Authoritative photo verdict store cannot be accessed.');
  }

  const supabase = getServiceSupabase();
  if (!supabase) {
    throw new Error('Supabase client is unavailable. Authoritative photo verdict store cannot be accessed.');
  }

  // 1. Try Supabase `photo_verdicts` table
  const { data: pvData, error: pvError } = await supabase
    .from('photo_verdicts')
    .select('*')
    .eq('hash', hash)
    .maybeSingle();

  if (!pvError && pvData) {
    if (pvData.verdict === 'unchecked') {
      return undefined;
    }
    return {
      photoHash: pvData.hash,
      verdict: pvData.verdict as any,
      category: pvData.category || undefined,
      categoryConfidence: pvData.confidence ? Number(pvData.confidence) : undefined,
      severity: pvData.severity ? (pvData.severity as 1 | 2 | 3) : undefined,
      rejectReason: pvData.reject_reason || null,
      summary: pvData.summary || undefined,
      needsReview: pvData.needs_review ?? false,
      analyzedAt: pvData.created_at ? new Date(pvData.created_at).getTime() : Date.now()
    };
  }

  if (pvError) {
    if (pvError.code === 'PGRST205') {
      // Table photo_verdicts not yet migrated in Supabase Dashboard: read from Supabase `poi_cache`
      const { data: fbData, error: fbError } = await supabase
        .from('poi_cache')
        .select('*')
        .eq('name', 'pv_' + hash)
        .maybeSingle();

      if (fbError) {
        throw new Error(`Authoritative Supabase photo verdict read failure: ${fbError.message}`);
      }

      if (fbData && fbData.geojson) {
        const stored = fbData.geojson as StoredVerdict;
        if (stored.verdict === 'unchecked') return undefined;
        return stored;
      }

      // If not in production, can check local disk cache
      if (!isProduction()) {
        const cache = readDiskCache();
        const stored = cache[hash];
        if (stored && stored.verdict === 'unchecked') return undefined;
        return stored;
      }

      return undefined;
    } else {
      throw new Error(`Authoritative Supabase photo verdict read failure: ${pvError.message}`);
    }
  }

  return undefined;
}
