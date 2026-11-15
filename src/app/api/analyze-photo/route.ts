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
  timeoutMs = 8000
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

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
      throw new Error(`Gemini API error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('No candidate content received from Gemini');

    // Clean any markdown backticks if present
    const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned);
  } catch (err: any) {
    clearTimeout(timer);
    throw err;
  }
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

    // Check persistent server-side store
    const cachedVerdict = await getStoredPhotoVerdict(photoHash);
    if (cachedVerdict) {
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

    const apiKey = process.env.GEMINI_API_KEY;
    const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash';

    let rawAnalysis: any = null;

    if (apiKey && apiKey !== 'your-gemini-api-key') {
      try {
        // Try primary model with 5s timeout (total wait strictly under 10s)
        rawAnalysis = await callGeminiVision(primaryModel, base64Data, mimeType, apiKey, 5000);
      } catch (primaryErr: any) {
        console.warn(`[AI Vision] Primary model (${primaryModel}) failed: ${primaryErr.message}. Attempting fallback (${fallbackModel})...`);
        try {
          // Try fallback model with 4s timeout (total wait strictly 9s < 10s)
          rawAnalysis = await callGeminiVision(fallbackModel, base64Data, mimeType, apiKey, 4000);
        } catch (fallbackErr: any) {
          console.error(`[AI Vision] Fallback model also failed: ${fallbackErr.message}`);
        }
      }
    } else {
      console.warn('[AI Vision] GEMINI_API_KEY not set or invalid.');
    }

    let result: PhotoAnalysisResult;

    if (!rawAnalysis) {
      // AI unavailable: Fallback per spec 8.1 - do not punish citizens
      result = {
        is_civic_issue: true,
        category: 'other',
        category_confidence: 0.5,
        severity: 2,
        reject_reason: null,
        summary: 'AI verification unavailable, queued for officer review.',
        photo_verdict: 'unchecked',
        needs_review: true,
        photo_hash: photoHash
      };
    } else {
      const isCivic = Boolean(rawAnalysis.is_civic_issue);
      const conf = Number(rawAnalysis.category_confidence) || 0;
      const cat = String(rawAnalysis.category || 'other').toLowerCase();
      let sev: 1 | 2 | 3 = 1;
      if (rawAnalysis.severity === 2 || rawAnalysis.severity === 3) sev = rawAnalysis.severity;

      let verdict: 'pass' | 'soft_pass' | 'blocked' = 'pass';
      let needsReview = false;

      if (!isCivic && conf >= 0.7) {
        verdict = 'blocked';
      } else if (isCivic && conf >= 0.6 && cat !== 'none' && cat !== 'other') {
        verdict = 'pass';
        needsReview = false;
      } else {
        // Soft pass: civic but lower confidence or category 'other'
        verdict = 'soft_pass';
        needsReview = true;
      }

      result = {
        is_civic_issue: isCivic,
        category: cat === 'none' ? 'other' : cat,
        category_confidence: conf,
        severity: sev,
        reject_reason: verdict === 'blocked' ? (rawAnalysis.reject_reason || 'not_civic') : null,
        summary: rawAnalysis.summary || '',
        photo_verdict: verdict,
        needs_review: needsReview,
        photo_hash: photoHash
      };
    }

    // Record in persistent server-side store
    await recordPhotoVerdict(photoHash, {
      verdict: result.photo_verdict,
      category: result.category,
      categoryConfidence: result.category_confidence,
      severity: result.severity,
      rejectReason: result.reject_reason,
      summary: result.summary,
      needsReview: result.needs_review
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('Fatal error in /api/analyze-photo:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
