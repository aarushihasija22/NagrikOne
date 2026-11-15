// src/lib/scoring.ts
// Mathematical mirror of Postgres compute_priority(issue_id)

export type CivicCategory =
  | 'pothole'
  | 'waterlogging'
  | 'garbage'
  | 'streetlight'
  | 'water_leak'
  | 'open_manhole'
  | 'drain_blockage'
  | 'footpath'
  | 'fallen_tree'
  | 'road_marking'
  | 'other';

export type SeverityLevel = 'minor' | 'moderate' | 'dangerous';
export type PriorityBand = 'High' | 'Medium' | 'Low';

export interface LocationFactors {
  nearSchoolOrHospital: boolean; // within 200m -> +10
  onArterialRoad: boolean;       // OSM primary/secondary/trunk -> +7
  nearBusStop: boolean;          // within 100m -> +3
  nearMarket: boolean;           // within 150m -> +3
  wardDensityBand: 'low' | 'medium' | 'high'; // low 0, medium 1, high 2
  schoolDistanceMeters?: number;
}

export interface ScoreInputs {
  category: CivicCategory;
  severityUser: SeverityLevel;
  severityAi?: SeverityLevel | null;
  categoryMatch?: 'match' | 'mismatch' | 'unchecked';
  location: LocationFactors;
  uniqueReporters: number; // reporters + upvotes within merge radius
  daysOpen: number;
  equityAdjustment?: number; // 0 to 10
  reopenCount?: number;      // +5 per reopen, max 10
}

export interface ScoreBreakdown {
  severity: number;          // max 30
  location: number;          // max 25 (includes density)
  locationCriticality: number; // alias for backwards compatibility
  frequency: number;         // max 25
  age: number;               // max 20
  equity: number;            // max 10
  reopen: number;            // max 10
  total: number;             // capped at 100
  band: PriorityBand;
  reasoningSentence: string;
}

export const CATEGORY_WEIGHTS: Record<CivicCategory, number> = {
  open_manhole: 1.0,
  pothole: 0.8,
  water_leak: 0.7,
  waterlogging: 0.7,
  fallen_tree: 0.7,
  streetlight: 0.6,
  garbage: 0.6,
  drain_blockage: 0.6,
  footpath: 0.5,
  road_marking: 0.4,
  other: 0.4,
};

export const SEVERITY_MULTIPLIERS: Record<SeverityLevel, number> = {
  minor: 0.4,
  moderate: 0.7,
  dangerous: 1.0,
};

export function computePriorityScore(inputs: ScoreInputs): ScoreBreakdown {
  // 1. Severity Score (max 30)
  const catWeight = CATEGORY_WEIGHTS[inputs.category] ?? 0.4;
  const userMult = SEVERITY_MULTIPLIERS[inputs.severityUser] ?? 0.4;
  
  let finalMult = userMult;
  if (
    inputs.severityAi &&
    inputs.categoryMatch !== 'mismatch' &&
    inputs.severityAi !== inputs.severityUser
  ) {
    const aiMult = SEVERITY_MULTIPLIERS[inputs.severityAi] ?? userMult;
    finalMult = 0.5 * userMult + 0.5 * aiMult;
  }
  
  const severityScore = Math.round(catWeight * finalMult * 30);

  // 2. Location Criticality (max 25) - Density is part of Location
  let locationScore = 0;
  if (inputs.location.nearSchoolOrHospital) locationScore += 10;
  if (inputs.location.onArterialRoad) locationScore += 7;
  if (inputs.location.nearBusStop) locationScore += 3;
  if (inputs.location.nearMarket) locationScore += 3;
  
  const densityBandScore =
    inputs.location.wardDensityBand === 'high'
      ? 2
      : inputs.location.wardDensityBand === 'medium'
      ? 1
      : 0;
  locationScore += densityBandScore;
  locationScore = Math.min(25, locationScore);

  // 3. Frequency Score (max 25)
  const count = Math.max(1, inputs.uniqueReporters);
  let frequencyScore = 0;
  if (count === 1) frequencyScore = 0;
  else if (count <= 3) frequencyScore = 10;
  else if (count <= 6) frequencyScore = 18;
  else frequencyScore = 25;

  // 4. Age Score (max 20)
  const days = Math.max(0, inputs.daysOpen);
  const ageScore = Math.min(20, days);

  // 5. Equity Adjustment (max 10)
  const equityScore = Math.min(10, Math.max(0, inputs.equityAdjustment ?? 0));

  // 6. Reopen Boost (max 10)
  const reopens = Math.max(0, inputs.reopenCount ?? 0);
  const reopenScore = Math.min(10, reopens * 5);

  // Total Score (capped at 100)
  const total = Math.min(
    100,
    severityScore + locationScore + frequencyScore + ageScore + equityScore + reopenScore
  );

  // Priority Band
  let band: PriorityBand = 'Low';
  if (total >= 70) band = 'High';
  else if (total >= 40) band = 'Medium';

  // Construct Reasoning Sentence (English format; localized in UI via t())
  const parts: string[] = [];
  parts.push(`${inputs.severityUser} ${inputs.category.replace('_', ' ')} (+${severityScore})`);
  if (inputs.location.onArterialRoad) parts.push(`on arterial road (+7)`);
  if (inputs.location.nearSchoolOrHospital) {
    const dist = inputs.location.schoolDistanceMeters ?? 120;
    parts.push(`${dist} m from school (+10)`);
  }
  if (inputs.location.wardDensityBand === 'high') parts.push(`high density ward (+2)`);
  if (frequencyScore > 0) parts.push(`${count} reports (+${frequencyScore})`);
  if (days > 0) parts.push(`open ${days} days (+${ageScore})`);
  if (equityScore > 0) parts.push(`equity adjustment (+${equityScore})`);
  if (reopenScore > 0) parts.push(`reopened ${reopens} times (+${reopenScore})`);

  const reasoningSentence = `Score ${total} (${band}): ${parts.join(', ')}.`;

  return {
    severity: severityScore,
    location: locationScore,
    locationCriticality: locationScore,
    frequency: frequencyScore,
    age: ageScore,
    equity: equityScore,
    reopen: reopenScore,
    total,
    band,
    reasoningSentence,
  };
}
