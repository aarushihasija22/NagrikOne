'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import {
  extractExifGps,
  processAndBurnGeotag,
  calculateDistanceMeters,
  GeotagData,
  ProcessedImage
} from '@/lib/geotag';
import {
  computePriorityScore,
  CivicCategory,
  SeverityLevel,
  ScoreBreakdown
} from '@/lib/scoring';
import { enqueueOfflineReport } from '@/lib/offline-queue';
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Eye,
  ShieldCheck,
  Share2,
  Bookmark
} from 'lucide-react';

// Dynamic import for Leaflet map (client-side only)
const LocationPickerMap = dynamic(() => import('@/components/map/LocationPickerMap'), {
  ssr: false,
  loading: () => (
    <div className="h-64 w-full bg-slate-100 animate-pulse rounded-xl flex items-center justify-center text-slate-400 text-sm">
      Loading interactive map...
    </div>
  )
});

const CIVIC_CATEGORIES: { id: CivicCategory; icon: string; nameKey: string }[] = [
  { id: 'pothole', icon: '🕳️', nameKey: 'categories.pothole' },
  { id: 'waterlogging', icon: '🌊', nameKey: 'categories.waterlogging' },
  { id: 'garbage', icon: '🗑️', nameKey: 'categories.garbage' },
  { id: 'streetlight', icon: '💡', nameKey: 'categories.streetlight' },
  { id: 'water_leak', icon: '🚰', nameKey: 'categories.water_leak' },
  { id: 'open_manhole', icon: '⚠️', nameKey: 'categories.open_manhole' },
  { id: 'drain_blockage', icon: '🧱', nameKey: 'categories.drain_blockage' },
  { id: 'footpath', icon: '🚶', nameKey: 'categories.footpath' },
  { id: 'fallen_tree', icon: '🌳', nameKey: 'categories.fallen_tree' },
  { id: 'road_marking', icon: '🛣️', nameKey: 'categories.road_marking' },
  { id: 'other', icon: '📌', nameKey: 'categories.other' }
];

export default function ReportWizardPage() {
  const { t, language } = useTranslation();
  const router = useRouter();
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  // Wizard Step (1 to 4, 5 is Success)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Authentication Guard & Draft Restoration
  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if ((error || !session) && isMounted) {
          router.push('/login?redirect=/report');
          return;
        }
        if (session && isMounted) {
          setSessionToken(session.access_token);
        }

        try {
          const savedDraft = localStorage.getItem('nagrikone_report_draft');
          if (savedDraft && isMounted) {
            const parsed = JSON.parse(savedDraft);
            if (parsed.description) setDescription(parsed.description);
            if (parsed.category) setCategory(parsed.category);
            if (parsed.severityUser) setSeverityUser(parsed.severityUser);
            if (parsed.address) setAddress(parsed.address);
            if (parsed.isAnonymous !== undefined) setIsAnonymous(parsed.isAnonymous);
          }
        } catch {}
      } catch (err) {
        console.error('Report auth check error:', err);
        if (isMounted) router.push('/login?redirect=/report');
      }
    }

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      if (session) {
        setSessionToken(session.access_token);
      } else {
        router.push('/login?redirect=/report');
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, [router]);

  // Device detection: Mobile (coarse pointer / touch) vs Desktop
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mobileCheck =
      navigator.maxTouchPoints > 0 && window.matchMedia('(pointer:coarse)').matches;
    setIsMobile(mobileCheck);
  }, []);

  // Step 1: Photo & AI State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processedPhoto, setProcessedPhoto] = useState<ProcessedImage | null>(null);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  const [photoBlocked, setPhotoBlocked] = useState(false);
  const [photoBlockReason, setPhotoBlockReason] = useState<string | null>(null);
  const [photoAnalysisError, setPhotoAnalysisError] = useState<string | null>(null);

  // Step 2: Location State
  // Default centered near Gurugram DLF Phase 4
  const [pinLocation, setPinLocation] = useState<{ lat: number; lng: number }>({
    lat: 28.4722,
    lng: 77.0871
  });
  const [photoLocation, setPhotoLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationSource, setLocationSource] = useState<'exif' | 'device' | 'manual'>('manual');
  const [locationVerified, setLocationVerified] = useState(true);
  const [pinWarning, setPinWarning] = useState<string | null>(null);
  const [address, setAddress] = useState('Near DLF Phase 4, Gurugram, Haryana');
  const [wardName, setWardName] = useState('Ward 12 - DLF Phase 4');
  const [duplicateFound, setDuplicateFound] = useState<any>(null);
  const [parentIssueId, setParentIssueId] = useState<string | null>(null);
  const [mergedResult, setMergedResult] = useState<{ oldScore: number; newScore: number; scoreBoost: number } | null>(null);

  // Step 3: Details State
  const [category, setCategory] = useState<CivicCategory>('pothole');
  const [detectedCategory, setDetectedCategory] = useState<string | null>(null);
  const [categoryMismatchPrompt, setCategoryMismatchPrompt] = useState<{
    aiCategory: string;
    userCategory: string;
  } | null>(null);
  const [categoryMatchStatus, setCategoryMatchStatus] = useState<'match' | 'mismatch' | 'unchecked'>('unchecked');
  const [severityUser, setSeverityUser] = useState<SeverityLevel>('moderate');
  const [severityAi, setSeverityAi] = useState<SeverityLevel | null>(null);
  const [description, setDescription] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceState, setVoiceState] = useState<'idle' | 'listening' | 'recorded'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeechSupported, setIsSpeechSupported] = useState(false);

  const recognitionRef = useRef<any>(null);
  const basePrefixRef = useRef<string>('');
  const lastDictatedSegmentRef = useRef<string>('');
  const prevLangRef = useRef<string>(language);

  // Check speech recognition browser support on client
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      setIsSpeechSupported(Boolean(SpeechRecognition));
    }
  }, []);

  // Voice allowed only for supported browsers and en/hi languages
  const isVoiceAllowed = isSpeechSupported && (language === 'en' || language === 'hi');

  // Stop recognition if language changes while recording
  useEffect(() => {
    if (prevLangRef.current !== language) {
      prevLangRef.current = language;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onstart = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.abort();
        } catch {}
        recognitionRef.current = null;
        setIsListeningVoice(false);
        setVoiceState('idle');
      }
      setVoiceError(null);
    }
  }, [language]);

  // Clean up recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onstart = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.abort();
        } catch {}
        recognitionRef.current = null;
      }
    };
  }, []);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [onBehalf, setOnBehalf] = useState(false);

  // Step 4: Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedIssue, setSubmittedIssue] = useState<any>(null);
  const [liveScore, setLiveScore] = useState<ScoreBreakdown | null>(null);

  // Live Score Calculator effect whenever parameters change
  useEffect(() => {
    const nearSchool = pinLocation.lat >= 28.468 && pinLocation.lat <= 28.475;
    const onArterial = pinLocation.lat >= 28.465 && pinLocation.lat <= 28.480;

    const res = computePriorityScore({
      category,
      severityUser,
      severityAi,
      categoryMatch: categoryMatchStatus,
      location: {
        nearSchoolOrHospital: nearSchool,
        onArterialRoad: onArterial,
        nearBusStop: false,
        nearMarket: true,
        wardDensityBand: 'high',
        schoolDistanceMeters: nearSchool ? 120 : undefined
      },
      uniqueReporters: 1,
      daysOpen: 0,
      equityAdjustment: 0,
      reopenCount: 0
    });
    setLiveScore(res);
  }, [category, severityUser, severityAi, categoryMatchStatus, pinLocation]);

  // Handle Photo Selection
  const handlePhotoSelect = async (file: File) => {
    setSelectedFile(file);
    setPhotoBlocked(false);
    setIsAnalyzingPhoto(true);

    try {
      // 1. Try EXIF extraction
      let lat: number | null = null;
      let lng: number | null = null;
      let source: 'exif' | 'device' | 'manual' = 'manual';

      const exifCoords = await extractExifGps(file);
      if (exifCoords) {
        lat = exifCoords.lat;
        lng = exifCoords.lng;
        source = 'exif';
      } else if (navigator.geolocation) {
        // Fallback to device GPS at capture time
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 4000
            });
          });
          lat = Number(pos.coords.latitude.toFixed(6));
          lng = Number(pos.coords.longitude.toFixed(6));
          source = 'device';
        } catch {
          // Manual fallback
          lat = 28.4722;
          lng = 77.0871;
          source = 'manual';
        }
      }

      const geotag: GeotagData = {
        lat,
        lng,
        accuracy: source === 'exif' || source === 'device' ? 10 : null,
        timestamp: new Date().toISOString(),
        source,
        verified: source === 'exif' || source === 'device'
      };

      if (lat && lng) {
        setPinLocation({ lat, lng });
        setPhotoLocation({ lat, lng });
      }
      setLocationSource(source);
      setLocationVerified(geotag.verified);

      setPhotoAnalysisError(null);
      setPhotoBlocked(false);
      setPhotoBlockReason(null);

      // 2. Client-side Canvas Compression & Geotag Watermarking
      const processed = await processAndBurnGeotag(file, geotag);
      setProcessedPhoto(processed);

      // 3. Server-side AI Photo Gate Analysis
      const analysisRes = await fetch('/api/analyze-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: processed.dataUrl,
          mimeType: 'image/jpeg'
        })
      });

      const analysis = await analysisRes.json();

      if (!analysisRes.ok || analysis.error) {
        setPhotoAnalysisError(analysis.error || 'AI photo analysis is temporarily unavailable. Please tap Retry.');
        setIsAnalyzingPhoto(false);
        return;
      }

      setAiAnalysis(analysis);

      if (analysis.photo_verdict === 'blocked') {
        setPhotoBlocked(true);
        setPhotoBlockReason(analysis.reject_reason || 'not_civic');
      } else {
        // Pre-select category and severity if recognized
        if (analysis.category && analysis.category !== 'none') {
          if (analysis.category !== 'other') {
            setCategory(analysis.category as CivicCategory);
            setDetectedCategory(analysis.category);
            setCategoryMatchStatus('match');
          } else {
            setDetectedCategory('other');
          }
        }

        if (analysis.severity === 1) setSeverityUser('minor');
        else if (analysis.severity === 2) setSeverityUser('moderate');
        else if (analysis.severity === 3) setSeverityUser('dangerous');

        if (analysis.severity) {
          setSeverityAi(analysis.severity === 1 ? 'minor' : analysis.severity === 2 ? 'moderate' : 'dangerous');
        }
      }
    } catch (err: any) {
      console.error('Error processing photo:', err);
      setPhotoAnalysisError('Network error while analyzing photo. Please tap Retry.');
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  // Re-run AI analysis on already-processed photo if transient error occurs
  const handleRetryAnalysis = async () => {
    if (!processedPhoto) return;
    setIsAnalyzingPhoto(true);
    setPhotoAnalysisError(null);
    setPhotoBlocked(false);
    setPhotoBlockReason(null);

    try {
      const analysisRes = await fetch('/api/analyze-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: processedPhoto.dataUrl,
          mimeType: 'image/jpeg'
        })
      });

      const analysis = await analysisRes.json();

      if (!analysisRes.ok || analysis.error) {
        setPhotoAnalysisError(analysis.error || 'AI photo analysis is temporarily unavailable. Please tap Retry.');
        setIsAnalyzingPhoto(false);
        return;
      }

      setAiAnalysis(analysis);

      if (analysis.photo_verdict === 'blocked') {
        setPhotoBlocked(true);
        setPhotoBlockReason(analysis.reject_reason || 'not_civic');
      } else {
        if (analysis.category && analysis.category !== 'none') {
          if (analysis.category !== 'other') {
            setCategory(analysis.category as CivicCategory);
            setDetectedCategory(analysis.category);
            setCategoryMatchStatus('match');
          } else {
            setDetectedCategory('other');
          }
        }

        if (analysis.severity === 1) setSeverityUser('minor');
        else if (analysis.severity === 2) setSeverityUser('moderate');
        else if (analysis.severity === 3) setSeverityUser('dangerous');

        if (analysis.severity) {
          setSeverityAi(analysis.severity === 1 ? 'minor' : analysis.severity === 2 ? 'moderate' : 'dangerous');
        }
      }
    } catch (err: any) {
      console.error('Error retrying photo analysis:', err);
      setPhotoAnalysisError('Network error while analyzing photo. Please tap Retry.');
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  // Location pin drag handler
  const handlePinLocationChange = (lat: number, lng: number) => {
    setPinLocation({ lat, lng });

    // 100m photo-vs-pin check
    if (photoLocation) {
      const dist = calculateDistanceMeters(photoLocation.lat, photoLocation.lng, lat, lng);
      if (dist > 100) {
        setPinWarning(t('report.pin_mismatch_warning'));
        setLocationVerified(false);
      } else {
        setPinWarning(null);
        setLocationVerified(true);
      }
    }

    // Duplicate detection check (Query live database within 100m)
    fetch(`/api/reports/duplicates?lat=${lat}&lng=${lng}&category=${category}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.duplicates && data.duplicates.length > 0) {
          const dup = data.duplicates[0];
          const dist = Math.round(dup.distance_m ?? 30);
          setDuplicateFound({
            id: dup.issue_id,
            title: `${dup.category.replace('_', ' ')} (Score: ${dup.priority_score})`,
            score: dup.priority_score,
            status: dup.status,
            distanceMeters: dist,
            isFirm: dist <= 50,
            photoUrl: dup.photo_url || `/seed/photos/${dup.category}.jpg`
          });
        } else {
          setDuplicateFound(null);
        }
      })
      .catch(() => setDuplicateFound(null));
  };

  // Category change with Mismatch Check (Section 8.2)
  const handleCategoryChange = (newCat: CivicCategory) => {
    if (detectedCategory && detectedCategory !== newCat && aiAnalysis?.category_confidence >= 0.75) {
      // Trigger Mismatch Prompt
      setCategoryMismatchPrompt({
        aiCategory: detectedCategory,
        userCategory: newCat
      });
    } else {
      setCategory(newCat);
      setCategoryMatchStatus(detectedCategory === newCat ? 'match' : 'mismatch');
    }
  };

  // Stop Voice Recognition
  const stopVoiceRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    }
    setIsListeningVoice(false);
    if (lastDictatedSegmentRef.current && lastDictatedSegmentRef.current.trim().length > 0) {
      setVoiceState('recorded');
    } else {
      setVoiceState('idle');
    }
  };

  // Toggle Voice Recognition (Idle -> Start, Listening -> Stop, Recorded -> Record again)
  const handleVoiceToggle = () => {
    setVoiceError(null);

    // If currently listening, stop
    if (voiceState === 'listening' || isListeningVoice) {
      stopVoiceRecognition();
      return;
    }

    if (!isVoiceAllowed) return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    // Abort any existing instance
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }

    // Determine prefix base
    let currentDesc = description;
    const prevSeg = lastDictatedSegmentRef.current;

    // "Record again" replaces only the previous dictated segment
    if (voiceState === 'recorded' && prevSeg && currentDesc.includes(prevSeg)) {
      const idx = currentDesc.lastIndexOf(prevSeg);
      currentDesc = (currentDesc.slice(0, idx) + currentDesc.slice(idx + prevSeg.length)).trim();
    }

    const basePrefix = currentDesc ? (currentDesc.endsWith(' ') ? currentDesc : currentDesc + ' ') : '';
    basePrefixRef.current = basePrefix;
    lastDictatedSegmentRef.current = '';

    // Check character limit
    if (basePrefix.length >= 280) {
      setVoiceError(t('report.voice_char_limit_reached'));
      return;
    }

    let recognition: any;
    try {
      recognition = new SpeechRecognition();
    } catch {
      setVoiceError(t('report.voice_error_generic'));
      return;
    }

    recognitionRef.current = recognition;
    recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsListeningVoice(true);
      setVoiceState('listening');
      setVoiceError(null);
    };

    recognition.onresult = (event: any) => {
      let fullTranscript = '';
      for (let i = 0; i < event.results.length; ++i) {
        const piece = event.results[i][0]?.transcript || '';
        if (piece) {
          fullTranscript += (fullTranscript ? ' ' : '') + piece.trim();
        }
      }

      const availableChars = Math.max(0, 280 - basePrefixRef.current.length);
      let dictatedText = fullTranscript.trim();

      if (dictatedText.length >= availableChars) {
        dictatedText = dictatedText.slice(0, availableChars);
        const combined = basePrefixRef.current + dictatedText;
        setDescription(combined);
        lastDictatedSegmentRef.current = dictatedText;
        setVoiceError(t('report.voice_char_limit_reached'));
        try {
          recognition.stop();
        } catch {}
        return;
      }

      const combined = basePrefixRef.current + dictatedText;
      setDescription(combined);
      lastDictatedSegmentRef.current = dictatedText;
    };

    recognition.onerror = (event: any) => {
      const errType = event?.error;
      if (errType === 'not-allowed') {
        setVoiceError(t('report.voice_error_not_allowed'));
      } else if (errType === 'no-speech') {
        setVoiceError(t('report.voice_error_no_speech'));
      } else if (errType === 'network') {
        setVoiceError(t('report.voice_error_network'));
      } else if (errType === 'language-not-supported') {
        setVoiceError(t('report.voice_error_language'));
      } else if (errType !== 'aborted') {
        setVoiceError(t('report.voice_error_generic'));
      }
      setIsListeningVoice(false);
      recognitionRef.current = null;
      if (lastDictatedSegmentRef.current && lastDictatedSegmentRef.current.trim().length > 0) {
        setVoiceState('recorded');
      } else {
        setVoiceState('idle');
      }
    };

    recognition.onend = () => {
      setIsListeningVoice(false);
      recognitionRef.current = null;
      if (lastDictatedSegmentRef.current && lastDictatedSegmentRef.current.trim().length > 0) {
        setVoiceState('recorded');
      } else {
        setVoiceState('idle');
      }
    };

    try {
      recognition.start();
    } catch {
      setIsListeningVoice(false);
      recognitionRef.current = null;
      setVoiceState('idle');
      setVoiceError(t('report.voice_error_generic'));
    }
  };

  // Submit Report
  const handleSubmitReport = async () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
      setIsListeningVoice(false);
    }
    if (!processedPhoto) return;
    setIsSubmitting(true);

    const reportPayload = {
      category,
      severityUser,
      severityAi,
      categoryAi: aiAnalysis?.category || null,
      categoryAiConf: aiAnalysis?.category_confidence || null,
      categoryMatch: categoryMatchStatus,
      photoVerdict: aiAnalysis?.photo_verdict || 'unchecked',
      photoHash: aiAnalysis?.photo_hash || 'local_hash',
      photoUrl: processedPhoto.dataUrl,
      description,
      location: {
        lat: pinLocation.lat,
        lng: pinLocation.lng,
        source: locationSource,
        photoLat: photoLocation?.lat,
        photoLng: photoLocation?.lng
      },
      address,
      wardId: 'a1111111-1111-1111-1111-111111111111',
      isAnonymous,
      hide_name_publicly: isAnonymous,
      hideNamePublicly: isAnonymous,
      parentIssueId
    };

    // If device is offline, enqueue directly in IndexedDB queue
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        const queuedItem = await enqueueOfflineReport(reportPayload);
        setSubmittedIssue({
          id: queuedItem.id,
          category,
          score: liveScore?.total || 50,
          score_breakdown: liveScore,
          status: 'queued_offline',
          created_at: new Date().toISOString(),
          photo_url: processedPhoto.dataUrl,
          lat: pinLocation.lat,
          lng: pinLocation.lng,
          offline: true,
        });
        setStep(5);
      } catch (err: any) {
        alert('Offline storage failed: ' + err.message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      let token = sessionToken;
      if (!token) {
        const { data: { session } } = await supabase.auth.getSession();
        token = session?.access_token || null;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch('/api/reports/submit', {
        method: 'POST',
        headers,
        body: JSON.stringify(reportPayload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');

      // Clear persisted draft
      try {
        localStorage.removeItem('nagrikone_report_draft');
      } catch {}

      if (data.merged) {
        setMergedResult({
          oldScore: data.oldScore,
          newScore: data.newScore,
          scoreBoost: data.scoreBoost || (data.newScore - data.oldScore)
        });
      }

      setSubmittedIssue(data.issue);
      setStep(5); // Success Screen
    } catch (err: any) {
      // If network request failed due to connectivity, fallback to offline queue
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueOfflineReport(reportPayload);
        setSubmittedIssue({
          id: `offline_${Date.now()}`,
          category,
          score: liveScore?.total || 50,
          score_breakdown: liveScore,
          status: 'queued_offline',
          created_at: new Date().toISOString(),
          photo_url: processedPhoto.dataUrl,
          lat: pinLocation.lat,
          lng: pinLocation.lng,
          offline: true,
        });
        setStep(5);
      } else {
        alert('Error submitting report: ' + err.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10 w-full">
      {/* Wizard Header Stepper */}
      {step <= 4 && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
            <span>{t('report.title')}</span>
            <span>{t('report.step_counter', { step, total: 4 })}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`h-2 rounded-full transition-all ${
                  s === step
                    ? 'bg-[#1E3A8A]'
                    : s < step
                    ? 'bg-[#16A34A]'
                    : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 1: PHOTO & AI GATE                                                   */}
      {/* ========================================================================= */}
      {step === 1 && (
        <div className="card-nagrik p-6 bg-white space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t('report.step1')}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('report.photo_required')}</p>
          </div>

          {!processedPhoto ? (
            <div className="space-y-4">
              {/* Mobile: 2 Buttons (Take Photo & Upload). Desktop: Upload Dropzone Only */}
              {isMobile ? (
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-[#1E3A8A] rounded-xl bg-blue-50/50 hover:bg-blue-50 cursor-pointer touch-target transition-colors">
                    <Camera className="w-8 h-8 text-[#1E3A8A] mb-2" />
                    <span className="text-sm font-bold text-[#1E3A8A]">
                      {t('report.take_photo')}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handlePhotoSelect(file);
                      }}
                    />
                  </label>

                  <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer touch-target transition-colors">
                    <Upload className="w-8 h-8 text-slate-600 mb-2" />
                    <span className="text-sm font-bold text-slate-700">
                      {t('report.upload_photo')}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handlePhotoSelect(file);
                      }}
                    />
                  </label>
                </div>
              ) : (
                /* Desktop Drag & Drop Zone */
                <label className="flex flex-col items-center justify-center p-10 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/80 hover:bg-blue-50/40 hover:border-[#1E3A8A] cursor-pointer transition-colors group">
                  <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center text-[#1E3A8A] mb-3 group-hover:scale-105 transition-transform">
                    <Upload className="w-7 h-7 text-[#1E3A8A]" />
                  </div>
                  <span className="text-base font-bold text-slate-800">
                    {t('report.upload_photo')}
                  </span>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm text-center">
                    {t('report.drag_drop')}
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handlePhotoSelect(file);
                    }}
                  />
                </label>
              )}

              {/* Demo test seed shortcuts (gated behind NEXT_PUBLIC_ENABLE_DEV_TOOLS; hidden in production) */}
              {process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === 'true' && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-semibold text-slate-400 block mb-2">
                    Or test with sample seed images:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Pothole (Pass)', path: '/seed/photos/pothole.jpg' },
                      { label: 'Waterlogging (Pass)', path: '/seed/photos/waterlogging.jpg' },
                      { label: 'Garbage (Pass)', path: '/seed/photos/garbage.jpg' },
                      { label: 'Notebook (Block)', path: '/test-fixtures/notebook.jpg' },
                      { label: 'Selfie (Block)', path: '/test-fixtures/selfie.jpg' },
                      { label: 'Screenshot (Block)', path: '/test-fixtures/screenshot.jpg' }
                    ].map((seed) => (
                      <button
                        key={seed.label}
                        type="button"
                        onClick={async () => {
                          const res = await fetch(seed.path);
                          const blob = await res.blob();
                          const file = new File([blob], seed.label.toLowerCase() + '.jpg', { type: 'image/jpeg' });
                          handlePhotoSelect(file);
                        }}
                        className="text-xs px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
                      >
                        {seed.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Photo Preview with Watermark & AI Status */
            <div className="space-y-4">
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 shadow-sm max-h-96 flex items-center justify-center">
                <img
                  src={processedPhoto.dataUrl}
                  alt="Report issue preview"
                  className="w-full h-auto max-h-96 object-contain"
                />
              </div>

              {/* AI Checking State */}
              {isAnalyzingPhoto && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-2.5 text-xs text-blue-900 animate-pulse">
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>{t('report.photo_checking')}</span>
                </div>
              )}

              {/* AI Photo Gate Blocked Screen */}
              {photoBlocked && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-2.5 text-red-800">
                    <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-red-900">
                        {t('report.photo_blocked')}
                      </p>
                      <p className="text-xs text-red-700 mt-1">
                        Detected: {aiAnalysis?.summary || 'Non-civic image'} ({photoBlockReason})
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setProcessedPhoto(null);
                      setPhotoBlocked(false);
                    }}
                    className="w-full py-2 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 touch-target"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('report.retake_photo')}</span>
                  </button>
                </div>
              )}

              {/* AI Analysis Error / Retry Banner */}
              {!isAnalyzingPhoto && photoAnalysisError && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
                  <div className="flex items-start gap-2.5 text-amber-900">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-amber-950">
                        {photoAnalysisError}
                      </p>
                      <p className="text-xs text-amber-800 mt-1">
                        We could not verify the civic issue category due to a temporary service issue. Please tap Retry to verify again.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRetryAnalysis}
                      className="flex-1 py-2 px-4 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 touch-target"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry Analysis</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        setProcessedPhoto(null);
                        setPhotoAnalysisError(null);
                      }}
                      className="py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors touch-target"
                    >
                      Change Photo
                    </button>
                  </div>
                </div>
              )}

              {/* AI Photo Passed: Detected Category Chip */}
              {!isAnalyzingPhoto && !photoBlocked && !photoAnalysisError && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-green-50 border border-green-200 rounded-xl">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                    <div>
                      <span className="text-[11px] font-bold text-green-900 uppercase tracking-wider block">
                        {t('report.detected_category')}
                      </span>
                      <span className="text-sm font-extrabold text-slate-900 capitalize">
                        {detectedCategory && detectedCategory !== 'other'
                          ? (t(`categories.${detectedCategory}`) || detectedCategory.replace('_', ' '))
                          : (t(`categories.${category}`) || category.replace('_', ' '))}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setProcessedPhoto(null);
                      setPhotoAnalysisError(null);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 font-medium underline"
                  >
                    Change photo
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Step 1 Actions */}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={!processedPhoto || isAnalyzingPhoto || photoBlocked || Boolean(photoAnalysisError)}
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-sm shadow-xs transition-all touch-target"
            >
              <span>{t('report.btn_next_location')}</span>
              <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: LOCATION & DUPLICATE CHECK                                        */}
      {/* ========================================================================= */}
      {step === 2 && (
        <div className="card-nagrik p-6 bg-white space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t('report.step2')}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('report.pin_instruction')}</p>
          </div>

          {/* Location Verification Badge */}
          <div className="flex items-center gap-2">
            {locationVerified ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800 border border-green-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>{t('report.location_verified_badge')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{t('report.location_unverified_badge')}</span>
              </span>
            )}
            <span className="text-xs text-slate-500 font-medium">Source: {locationSource}</span>
          </div>

          {/* Pin Mismatch Warning (>100m) */}
          {pinWarning && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>{pinWarning}</span>
            </div>
          )}

          {/* Interactive Draggable Leaflet Map */}
          <LocationPickerMap
            initialLat={pinLocation.lat}
            initialLng={pinLocation.lng}
            photoLat={photoLocation?.lat}
            photoLng={photoLocation?.lng}
            onLocationChange={handlePinLocationChange}
          />

          {/* Address & Ward Auto-detection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Detected Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Municipal Ward (Auto-detected)
              </label>
              <input
                type="text"
                readOnly
                value={wardName}
                className="w-full px-3 py-2 border border-slate-200 bg-slate-50 rounded-md text-sm text-slate-700 cursor-not-allowed"
              />
            </div>
          </div>

          {/* 50m Firm vs 50-100m Soft Suggestion Duplicate Card (Spec Section 4 & 5) */}
          {duplicateFound && (
            <div className={`p-4 rounded-xl border-2 space-y-3 ${
              duplicateFound.isFirm
                ? 'border-blue-400 bg-blue-50/90 shadow-sm'
                : 'border-amber-300 bg-amber-50/80 shadow-sm'
            }`}>
              <div className="flex items-start gap-3">
                <img
                  src={duplicateFound.photoUrl}
                  alt="Existing duplicate"
                  className="w-16 h-16 rounded-lg object-cover shrink-0 border border-slate-200"
                />
                <div>
                  <span className={`text-[11px] font-bold uppercase tracking-wider block ${
                    duplicateFound.isFirm ? 'text-[#1E3A8A]' : 'text-amber-900'
                  }`}>
                    {duplicateFound.isFirm
                      ? '⚡ Firm Duplicate Match (within 50 m)'
                      : '📍 Nearby Report Suggestion (within 100 m)'}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900">{duplicateFound.title}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {duplicateFound.isFirm
                      ? `An active report already exists just ${duplicateFound.distanceMeters} m away. Merging will raise its priority score and attach your photo proof.`
                      : `A similar ${category.replace('_', ' ')} was reported ${duplicateFound.distanceMeters} m away. Is this the same issue?`}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setParentIssueId(duplicateFound.id);
                    setStep(4);
                  }}
                  className="flex-1 py-2 px-3 bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-lg shadow-xs transition-colors text-center"
                >
                  {duplicateFound.isFirm ? 'Yes, Merge & Boost Score' : 'Yes, this is the same'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDuplicateFound(null);
                    setParentIssueId(null);
                  }}
                  className="py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition-colors text-center"
                >
                  No, report separately
                </button>
              </div>
            </div>
          )}

          {/* Step 2 Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('common.back')}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white font-semibold text-sm shadow-xs transition-all touch-target"
            >
              <span>{t('report.btn_next_details')}</span>
              <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: DETAILS, MISMATCH CHECK & VOICE INPUT                            */}
      {/* ========================================================================= */}
      {step === 3 && (
        <div className="card-nagrik p-6 bg-white space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t('report.step3')}</h2>
          </div>

          {/* Category Mismatch Modal / Prompt (Spec 8.2) */}
          {categoryMismatchPrompt && (
            <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-xl space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-amber-950">
                    {t('report.mismatch_title')}
                  </h4>
                  <p className="text-xs text-amber-900 mt-1">
                    {t('report.mismatch_prompt', {
                      aiCategory: categoryMismatchPrompt.aiCategory.replace('_', ' '),
                      userCategory: categoryMismatchPrompt.userCategory.replace('_', ' ')
                    })}
                  </p>
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCategory(categoryMismatchPrompt.aiCategory as CivicCategory);
                    setCategoryMatchStatus('match');
                    setCategoryMismatchPrompt(null);
                  }}
                  className="px-3 py-1.5 bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-md"
                >
                  {t('report.use_ai', { aiCategory: categoryMismatchPrompt.aiCategory.replace('_', ' ') })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCategory(categoryMismatchPrompt.userCategory as CivicCategory);
                    setCategoryMatchStatus('mismatch');
                    setCategoryMismatchPrompt(null);
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-md"
                >
                  {t('report.keep_user', { userCategory: categoryMismatchPrompt.userCategory.replace('_', ' ') })}
                </button>
              </div>
            </div>
          )}

          {/* Category Grid (11 Icon Tiles) */}
          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
              {t('report.category_label')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {CIVIC_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all touch-target ${
                    category === cat.id
                      ? 'border-[#1E3A8A] bg-blue-50/80 font-bold text-[#1E3A8A] ring-2 ring-blue-200'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="text-xl">{cat.icon}</span>
                  <div className="flex flex-col">
                    <span className="text-xs leading-tight capitalize">
                      {t(cat.nameKey)}
                    </span>
                    {detectedCategory === cat.id && (
                      <span className="text-[10px] text-green-700 font-semibold mt-0.5">
                        {t('report.detected_category')}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Severity Selection (Minor / Moderate / Dangerous) */}
          <div>
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
              {t('report.severity_label')}
            </label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { id: 'minor', label: t('report.severity_minor'), desc: 'Nuisance, no immediate threat' },
                { id: 'moderate', label: t('report.severity_moderate'), desc: 'Impacting flow or traffic' },
                { id: 'dangerous', label: t('report.severity_dangerous'), desc: 'Severe hazard / life risk' }
              ].map((sev) => (
                <button
                  key={sev.id}
                  type="button"
                  onClick={() => setSeverityUser(sev.id as SeverityLevel)}
                  className={`p-3 rounded-xl border text-left transition-all touch-target ${
                    severityUser === sev.id
                      ? 'border-[#1E3A8A] bg-blue-50 font-bold text-[#1E3A8A] ring-2 ring-blue-200'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="text-xs font-bold block">{sev.label}</span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">{sev.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Voice-Enabled Description Input */}
          {/* Description & Voice Input */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <label className="block text-xs font-bold text-slate-800">
                {t('report.description_label')}
              </label>
              {isVoiceAllowed && (
                <button
                  type="button"
                  data-testid="voice-input-btn"
                  onClick={handleVoiceToggle}
                  aria-label={
                    voiceState === 'listening'
                      ? t('report.voice_listening')
                      : voiceState === 'recorded'
                      ? t('report.voice_record_again')
                      : t('report.voice_start')
                  }
                  title={
                    voiceState === 'listening'
                      ? t('report.voice_listening')
                      : voiceState === 'recorded'
                      ? t('report.voice_record_again')
                      : t('report.voice_start')
                  }
                  className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all border select-none ${
                    voiceState === 'listening'
                      ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-sm animate-pulse'
                      : voiceState === 'recorded'
                      ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                      : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200 hover:border-slate-300'
                  }`}
                >
                  {voiceState === 'listening' ? (
                    <>
                      <span className="relative flex h-2.5 w-2.5 mr-0.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600"></span>
                      </span>
                      <MicOff className="w-4 h-4 text-rose-600" />
                      <span>{t('report.voice_stop')}</span>
                    </>
                  ) : voiceState === 'recorded' ? (
                    <>
                      <RotateCcw className="w-4 h-4 text-amber-700" />
                      <span>{t('report.voice_record_again')}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-slate-600" />
                      <span>{t('report.voice_start')}</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <textarea
              rows={3}
              maxLength={280}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (voiceError) setVoiceError(null);
              }}
              placeholder={t('report.description_placeholder')}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
            />
            <div className="flex items-center justify-between mt-1 text-[11px] text-slate-400">
              <span className="font-mono">{description.length}/280 chars</span>
            </div>
            {isVoiceAllowed && (
              <p className="text-[11px] text-slate-500 mt-1 leading-tight flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{t('report.voice_privacy')}</span>
              </p>
            )}
            {voiceError && (
              <div
                role="alert"
                className="mt-1.5 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{voiceError}</span>
              </div>
            )}
          </div>

          {/* Anonymous Reporting Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50">
            <div>
              <span className="text-xs font-bold text-slate-900 block">
                {t('report.anonymous_toggle')}
              </span>
              <span className="text-[11px] text-slate-500 block">
                {t('report.anonymous_hint')}
              </span>
            </div>
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="w-5 h-5 rounded text-[#1E3A8A] focus:ring-[#1E3A8A] cursor-pointer"
            />
          </div>

          {/* Step 3 Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('common.back')}</span>
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white font-semibold text-sm shadow-xs transition-all touch-target"
            >
              <span>{t('report.btn_next_review')}</span>
              <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 4: REVIEW & LIVE SCORE PREVIEW                                       */}
      {/* ========================================================================= */}
      {step === 4 && (
        <div className="card-nagrik p-6 bg-white space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t('report.step4')}</h2>
          </div>

          {/* Summary Card */}
          <div className="flex flex-col sm:flex-row gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
            {processedPhoto && (
              <img
                src={processedPhoto.dataUrl}
                alt="Thumbnail"
                className="w-24 h-24 rounded-lg object-cover border border-slate-300"
              />
            )}
            <div className="flex-1 space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                {category.replace('_', ' ')} • {severityUser}
              </span>
              <h4 className="text-sm font-bold text-slate-900">{address}</h4>
              <p className="text-xs text-slate-600 italic">
                "{description || 'No additional description provided'}"
              </p>
              <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-500">
                <span>{wardName}</span>
                <span>&bull;</span>
                <span>{isAnonymous ? 'Name Hidden Publicly' : 'Citizen Verified'}</span>
              </div>
            </div>
          </div>

          {/* Live Priority Score Preview with Stacked Factor Breakdown */}
          {liveScore && (
            <div className="p-5 rounded-xl border-2 border-blue-200 bg-blue-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wider block">
                    Calculated Priority Score
                  </span>
                  <span className="text-2xl font-extrabold text-slate-900">
                    {liveScore.total}/100
                  </span>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    liveScore.band === 'High'
                      ? 'bg-red-100 text-red-800 border border-red-300'
                      : liveScore.band === 'Medium'
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-green-100 text-green-800 border border-green-300'
                  }`}
                >
                  {liveScore.band} Priority
                </span>
              </div>

              {/* Localized Plain-Language Reasoning Sentence */}
              <p className="text-xs text-slate-700 bg-white p-3 rounded-lg border border-blue-200">
                {liveScore.reasoningSentence}
              </p>

              {/* Stacked Factor Bar */}
              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-semibold text-slate-500">{t('report.factor_contribution')}</span>
                <div className="h-3 w-full bg-slate-200 rounded-full overflow-hidden flex">
                  <div style={{ width: `${liveScore.severity}%` }} className="bg-red-500" title={`Severity: ${liveScore.severity}`} />
                  <div style={{ width: `${liveScore.locationCriticality}%` }} className="bg-amber-500" title={`Location: ${liveScore.locationCriticality}`} />
                  <div style={{ width: `${liveScore.frequency}%` }} className="bg-blue-500" title={`Frequency: ${liveScore.frequency}`} />
                  <div style={{ width: `${liveScore.age}%` }} className="bg-slate-400" title={`Age: ${liveScore.age}`} />
                  <div style={{ width: `${liveScore.equity}%` }} className="bg-emerald-500" title={`Equity: ${liveScore.equity}`} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-400 pt-0.5">
                  <span>Severity ({liveScore.severity})</span>
                  <span>Location ({liveScore.locationCriticality})</span>
                  <span>Frequency ({liveScore.frequency})</span>
                </div>
              </div>
            </div>
          )}

          {/* Step 4 Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('common.back')}</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmitReport}
              className="inline-flex items-center gap-2 px-8 py-3 rounded-lg bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white font-bold text-base shadow-sm transition-all active:scale-95 touch-target disabled:opacity-50"
            >
              <ShieldCheck className="w-5 h-5 text-[#F59E0B]" />
              <span>{isSubmitting ? 'Submitting...' : t('report.submit_button')}</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 5: SUCCESS SCREEN                                                    */}
      {/* ========================================================================= */}
      {step === 5 && submittedIssue && (
        <div className="card-nagrik p-8 bg-white text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-green-100 text-[#16A34A] flex items-center justify-center mx-auto shadow-xs">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              {mergedResult ? 'Duplicate Report Merged Successfully!' : t('report.success_title')}
            </h2>
            <p className="text-xs text-slate-500 mt-1 font-mono">
              {t('report.success_id')}: #{submittedIssue.id.slice(0, 8)}
            </p>
          </div>

          {mergedResult && (
            <div className="p-4 bg-green-50 border-2 border-green-200 rounded-xl max-w-md mx-auto text-left space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-green-900">
                <span>{t('report.priority_boost_applied')}:</span>
                <span className="text-sm font-black text-[#16A34A]">+{mergedResult.scoreBoost} Points!</span>
              </div>
              <p className="text-xs text-green-800">
                Score raised from <strong>{mergedResult.oldScore}</strong> to <strong>{mergedResult.newScore}</strong> ({submittedIssue.score_breakdown?.band}) due to increased frequency.
              </p>
            </div>
          )}

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-left max-w-md mx-auto space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">{t('report.success_score')}</span>
              <span className="text-lg font-black text-[#1E3A8A]">
                {submittedIssue.score}/100 ({submittedIssue.score_breakdown?.band})
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {submittedIssue.score_breakdown?.reasoningSentence}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href={`/issues/${submittedIssue.id}`}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-lg shadow-sm"
            >
              <span>{t('report.view_issue_timeline')}</span>
              <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
            </Link>
            <button
              type="button"
              onClick={() => alert('Subscribed to status updates for this issue.')}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg shadow-xs"
            >
              <Bookmark className="w-4 h-4 text-[#1E3A8A]" />
              <span>{t('report.btn_follow')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                alert('Issue link copied to clipboard!');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg shadow-xs"
            >
              <Share2 className="w-4 h-4 text-slate-600" />
              <span>{t('report.btn_share')}</span>
            </button>

            <Link
              href="/map"
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-lg shadow-xs"
            >
              <span>{t('report.btn_view_map')}</span>
              <ArrowRight className="w-4 h-4 text-[#F59E0B]" />
            </Link>
          </div>
        </div>
      )}

      {/* Footer notice */}
      <footer className="text-center py-6 text-xs text-slate-500 border-t border-slate-200 mt-6">
        <span>{t('common.prototype_notice')}</span> &bull; <span>{t('report.civic_intake')}</span>
      </footer>
    </div>
  );
}
