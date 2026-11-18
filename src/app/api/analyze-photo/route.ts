import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { recordPhotoVerdict, getStoredPhotoVerdict } from '@/lib/photo-verdict-store';

export const maxDuration = 60; // Allow primary + fallback models to complete on Vercel

export interface PhotoAnalysisResult {
  is_civic_issue: boolean;
  category: string;
  category_confidence: number;
  severity: 1 | 2 | 3;
  reject_reason: 'not_civic' | 'screenshot' | 'selfie' | 'indoor' | 'blurry' | null;
  summary: string;
  photo_verdict: 'pass' | 'soft_pass' | 'blocked' | 'unchecked';
  needs_review: boolean;
  photo_hash: string;
}

function normalizeCivicCategory(rawCategory: any): string {
  if (!rawCategory) return 'other';
  const c = String(rawCategory).toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (['pothole', 'potholes', 'road_damage', 'bad_road', 'crater'].includes(c)) return 'pothole';
  if (['waterlogging', 'water_logging', 'water_logged', 'flooded_road', 'flooding', 'flood', 'waterlogged'].includes(c)) return 'waterlogging';
  if (['garbage', 'garbage_dump', 'trash', 'waste', 'overflowing_bin', 'rubbish', 'litter', 'dump', 'garbage_bin'].includes(c)) return 'garbage';
  if (['streetlight', 'street_light', 'broken_streetlight', 'broken_street_light', 'street_lamp', 'dark_street', 'light'].includes(c)) return 'streetlight';
  if (['water_leak', 'water_leakage', 'leakage', 'burst_pipe', 'pipe_leak', 'pipe_burst', 'broken_pipe'].includes(c)) return 'water_leak';
  if (['open_manhole', 'broken_manhole', 'manhole', 'uncovered_manhole'].includes(c)) return 'open_manhole';
  if (['drain_blockage', 'blocked_drain', 'clogged_drain', 'drainage', 'drain_block', 'blocked_gutter'].includes(c)) return 'drain_blockage';
  if (['footpath', 'broken_footpath', 'sidewalk', 'pavement', 'damaged_footpath'].includes(c)) return 'footpath';
  if (['fallen_tree', 'fallen_branch', 'tree_fall', 'fallen_trees', 'tree_branch'].includes(c)) return 'fallen_tree';
  if (['road_marking', 'road_markings', 'faded_road_marking', 'faded_markings', 'zebra_crossing'].includes(c)) return 'road_marking';
  if (c === 'none') return 'none';
  return 'other';
}

const SYSTEM_PROMPT = `You are a strict civic-issue photo validator for an Indian city app. Decide if the image shows a real, physical civic problem in a public place.
Valid civic problems:
- pothole
- waterlogging / flooded road
- garbage dump / overflowing bin
- broken or non-working streetlight
- water leak or burst pipe
- open or broken manhole
- blocked drain
- broken footpath
- fallen tree / branch
- faded road marking

Invalid (MUST REJECT):
- notebooks, notebook pages, documents, papers, handwriting, books
- screenshots, photos of computer/phone screens, text graphics, digital images
- selfies, portraits, people as the main subject, faces
- pets, animals (unless trapped in an open manhole/drain), wildlife
- food, plates, fruits, meals, beverages
- indoor rooms, furniture, ceilings, personal belongings
- products, vehicles, memes, blurry, completely dark or blank images
- anything not a physical civic problem in a public outdoor street/space.

Return ONLY a valid JSON object matching this schema without any markdown formatting or backticks:
{
  "is_civic_issue": boolean,
  "category": "pothole" | "waterlogging" | "garbage" | "streetlight" | "water_leak" | "open_manhole" | "drain_blockage" | "footpath" | "fallen_tree" | "road_marking" | "other" | "none",
  "category_confidence": number (between 0.0 and 1.0),
  "severity": 1 (minor) | 2 (moderate) | 3 (dangerous),
  "reject_reason": "not_civic" | "screenshot" | "selfie" | "indoor" | "blurry" | null,
  "summary": "short description of what is visible"
}`;

async function callGeminiVision(
  model: string,
  base64Data: string,
  mimeType: string,
  apiKey: string,
  timeoutMs = 15000,
  maxRetries = 1
): Promise<any> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const payload = {
    contents: [
      {
        parts: [
          {
            text: SYSTEM_PROMPT
          },
          {
            inlineData: {
              mimeType: mimeType || 'image/jpeg',
              data: base64Data
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  let lastError: any = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text();
        const status = res.status;
        const err = new Error(`Gemini API error (${status}): ${errText}`);
        (err as any).status = status;

        if (attempt < maxRetries && [429, 500, 502, 503, 504].includes(status)) {
          console.warn(`[AI Vision] Model ${model} returned ${status} on attempt ${attempt + 1}. Retrying in 1200ms...`);
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        throw err;
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('No candidate content received from Gemini');

      // Clean any markdown backticks if present
      const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      return JSON.parse(cleaned);
    } catch (err: any) {
      clearTimeout(timer);
      lastError = err;
      const isAbortOrTimeout = err.name === 'AbortError' || err.message?.includes('aborted');
      if (attempt < maxRetries && isAbortOrTimeout) {
        console.warn(`[AI Vision] Model ${model} timed out after ${timeoutMs}ms on attempt ${attempt + 1}. Retrying in 800ms...`);
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      if (attempt >= maxRetries) {
        throw err;
      }
    }
  }

  throw lastError;
}

export async function POST(req: NextRequest) {
  try {
    let base64Data = '';
    let imageBuffer: Buffer;
    let mimeType = 'image/jpeg';

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const json = await req.json();
      let raw = json.image || '';
      if (raw.includes(',')) {
        raw = raw.split(',')[1];
      }
      base64Data = raw;
      imageBuffer = Buffer.from(raw, 'base64');
      mimeType = json.mimeType || 'image/jpeg';
    } else if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'No file provided' }, { status: 400 });
      }
      const arrayBuffer = await file.arrayBuffer();
      imageBuffer = Buffer.from(arrayBuffer);
      base64Data = imageBuffer.toString('base64');
      mimeType = file.type || 'image/jpeg';
    } else {
      return NextResponse.json({ error: 'Unsupported Content-Type' }, { status: 400 });
    }

    // Compute SHA-256 hash strictly from the raw image bytes on the server
    const photoHash = crypto.createHash('sha256').update(imageBuffer).digest('hex');

    // Security Guard: Simulation hooks are strictly disabled in production.
    // They can ONLY be invoked when the server environment explicitly enables ALLOW_TEST_SIMULATION
    // AND the request presents the matching private TEST_SIMULATION_TOKEN known only to the test harness.
    const isTestSimulationAllowed =
      process.env.ALLOW_TEST_SIMULATION === 'true' &&
      Boolean(process.env.TEST_SIMULATION_TOKEN) &&
      req.headers.get('x-test-simulation-token') === process.env.TEST_SIMULATION_TOKEN;

    const simulateGeminiFail = isTestSimulationAllowed && req.headers.get('x-simulate-gemini-fail') === 'true';
    const simulateTimeout = isTestSimulationAllowed && req.headers.get('x-simulate-timeout') === 'true';
    const simulate503 = isTestSimulationAllowed && req.headers.get('x-simulate-503') === 'true';

    // Strictly gated simulation handlers for automated reliability tests
    if (simulateTimeout) {
      return NextResponse.json(
        {
          error: 'AI photo verification timed out. Please tap Retry to analyze again.',
          transient: true,
          photo_hash: photoHash,
          reason: 'Simulated model timeout'
        },
        { status: 504 }
      );
    }

    if (simulate503) {
      return NextResponse.json(
        {
          error: 'AI photo verification is temporarily busy (503). Please tap Retry to analyze again.',
          transient: true,
          photo_hash: photoHash,
          reason: 'Simulated 503 Service Unavailable'
        },
        { status: 503 }
      );
    }

    // Check persistent server-side store (unless simulating failure in test)
    if (!simulateGeminiFail) {
      const cachedVerdict = await getStoredPhotoVerdict(photoHash);
      // Only serve cache if verdict is a definitive determination (blocked, or pass with valid non-'other' category)
      // Do not reuse stale/transient 'unchecked' or degraded 'other' verdicts
      const isDefinitive = cachedVerdict && (
        cachedVerdict.verdict === 'blocked' ||
        (cachedVerdict.verdict === 'pass' && cachedVerdict.category && cachedVerdict.category !== 'other' && cachedVerdict.category !== 'none')
      );
      if (isDefinitive) {
        return NextResponse.json({
          is_civic_issue: cachedVerdict.verdict !== 'blocked',
          category: cachedVerdict.category || 'other',
          category_confidence: cachedVerdict.categoryConfidence ?? 0.8,
          severity: cachedVerdict.severity ?? 2,
          reject_reason: cachedVerdict.rejectReason ?? null,
          summary: cachedVerdict.summary || '',
          photo_verdict: cachedVerdict.verdict,
          needs_review: cachedVerdict.needsReview ?? false,
          photo_hash: photoHash
        });
      }
    }

    const apiKey = simulateGeminiFail ? 'invalid-gemini-key-simulated' : process.env.GEMINI_API_KEY;
    const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || 'gemini-flash-lite-latest';

    let rawAnalysis: any = null;
    let aiFailureReason: string | null = null;

    if (apiKey && apiKey !== 'your-gemini-api-key') {
      try {
        // Try primary model with 15s timeout and automatic retry on transient error
        rawAnalysis = await callGeminiVision(primaryModel, base64Data, mimeType, apiKey, 15000, 1);
      } catch (primaryErr: any) {
        console.warn(`[AI Vision] Primary model (${primaryModel}) failed: ${primaryErr.message}. Attempting fallback (${fallbackModel})...`);
        try {
          // Try fallback model with 15s timeout and automatic retry on transient error
          rawAnalysis = await callGeminiVision(fallbackModel, base64Data, mimeType, apiKey, 15000, 1);
        } catch (fallbackErr: any) {
          console.error(`[AI Vision] Fallback model also failed: ${fallbackErr.message}`);
          aiFailureReason = fallbackErr.message || primaryErr.message;
        }
      }
    } else {
      console.warn('[AI Vision] GEMINI_API_KEY not set or invalid.');
      aiFailureReason = 'GEMINI_API_KEY not configured';
    }

    if (!rawAnalysis) {
      // AI analysis genuinely failed, timed out, or encountered a 503.
      // Return HTTP 503 with a clear transient failure message.
      // Do NOT permanently cache or silently present a generic "other" / "Civic Issue" category.
      return NextResponse.json(
        {
          error: 'AI photo verification is temporarily unavailable. Please tap Retry to analyze again.',
          transient: true,
          photo_hash: photoHash,
          reason: aiFailureReason || 'Model timeout or service unavailable'
        },
        { status: 503 }
      );
    }

    const isCivic = Boolean(rawAnalysis.is_civic_issue);
    const conf = Number(rawAnalysis.category_confidence) || 0;
    const normalizedCat = normalizeCivicCategory(rawAnalysis.category);
    let sev: 1 | 2 | 3 = 1;
    if (rawAnalysis.severity === 2 || rawAnalysis.severity === 3) sev = rawAnalysis.severity;

    let verdict: 'pass' | 'soft_pass' | 'blocked' = 'pass';
    let needsReview = false;

    if (!isCivic && conf >= 0.7) {
      verdict = 'blocked';
    } else if (isCivic && conf >= 0.6 && normalizedCat !== 'none' && normalizedCat !== 'other') {
      verdict = 'pass';
      needsReview = false;
    } else {
      // Soft pass: civic but lower confidence or category 'other'
      verdict = 'soft_pass';
      needsReview = true;
    }

    const result: PhotoAnalysisResult = {
      is_civic_issue: isCivic,
      category: normalizedCat === 'none' ? 'other' : normalizedCat,
      category_confidence: conf,
      severity: sev,
      reject_reason: verdict === 'blocked' ? (rawAnalysis.reject_reason || 'not_civic') : null,
      summary: rawAnalysis.summary || '',
      photo_verdict: verdict,
      needs_review: needsReview,
      photo_hash: photoHash
    };

    // Record in persistent server-side store ONLY for definitive determinations:
    // 1. pass with a recognized specific civic category (never generic 'other' or 'none')
    // 2. blocked for non-civic photos
    if (result.photo_verdict === 'pass' && result.category && result.category !== 'other' && result.category !== 'none') {
      await recordPhotoVerdict(photoHash, {
        verdict: result.photo_verdict,
        category: result.category,
        categoryConfidence: result.category_confidence,
        severity: result.severity,
        rejectReason: result.reject_reason,
        summary: result.summary,
        needsReview: result.needs_review
      });
    } else if (result.photo_verdict === 'blocked') {
      await recordPhotoVerdict(photoHash, {
        verdict: 'blocked',
        category: result.category,
        categoryConfidence: result.category_confidence,
        severity: result.severity,
        rejectReason: result.reject_reason,
        summary: result.summary,
        needsReview: result.needs_review
      });
    }

    return NextResponse.json(result);

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('Fatal error in /api/analyze-photo:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
