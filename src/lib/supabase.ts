import { createClient } from '@supabase/supabase-js';

function cleanSupabaseUrl(url?: string): string {
  if (!url) return '';
  return url.trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
}

const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Client-side Supabase instance (browser)
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'sb-kfztydypvwqxgumqmpkn-auth-token',
    },
  }
);

// Server-side privileged client (API routes / server actions)
export function getServiceSupabase() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY environment variable is required');
  }
  return createClient(supabaseUrl, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

// Utility to parse PostGIS EWKB hex Point into lat / lng
export function parsePostGISPoint(hex: string | null | undefined): { lat: number; lng: number } | null {
  if (!hex || typeof hex !== 'string' || hex.length < 50) return null;
  try {
    const buf = Buffer.from(hex, 'hex');
    const isLittleEndian = buf.readUInt8(0) === 1;
    const lng = isLittleEndian ? buf.readDoubleLE(9) : buf.readDoubleBE(9);
    const lat = isLittleEndian ? buf.readDoubleLE(17) : buf.readDoubleBE(17);
    if (isNaN(lat) || isNaN(lng)) return null;
    return { lat, lng };
  } catch (err) {
    return null;
  }
}
