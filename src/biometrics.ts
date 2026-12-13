export interface SmartSpectraMetrics {
  cardio?: {
    pulseRate?: Array<{ value?: number | null; confidence?: number | null; stable?: boolean | null }> | null;
    arterialPressureTrace?: Array<{ value?: number | null }> | null;
    hrv?: Array<{
      rmssd?: number | null;
      sdnn?: number | null;
      baevsky?: number | null;
      confidence?: number | null;
      stable?: boolean | null;
    }> | null;
  } | null;
  breathing?: {
    rate?: Array<{ value?: number | null; confidence?: number | null; stable?: boolean | null }> | null;
    upperTrace?: Array<{ value?: number | null }> | null;
  } | null;
  face?: {
    blinking?: Array<{ detected?: boolean | null; stable?: boolean | null }> | null;
    talking?: Array<{ detected?: boolean | null; stable?: boolean | null }> | null;
    expression?: Array<{ scores?: Array<{ type?: number | null; confidence?: number | null }> | null }> | null;
  } | null;
}

export interface BiometricSnapshot {
  ts: number;
  source: 'smartspectra-live' | 'smartspectra-file' | 'sandbox-demo';
  pulseBpm: number | null;
  pulseConfidence: number;
  pulseStable: boolean;
  breathingRpm: number | null;
  breathingConfidence: number;
  breathingStable: boolean;
  hrvRmssd: number | null;
  hrvSdnn: number | null;
  baevskyStress: number | null;
  blinking: boolean;
  talking: boolean;
  dominantExpression: string;
  expressionConfidence: number;
  pulseWaveform: number[];
  breathingWaveform: number[];
  // Derived game/wellbeing mechanics (purely non-diagnostic interactive state)
  stressFactor: number; // 0..1
  coherenceChargeDelta: number; // positive during calm slow breathing
}

const EXPRESSION_NAMES: Record<number, string> = {
  0: 'UNSPECIFIED',
  1: 'ANGRY',
  2: 'CONTEMPT',
  3: 'DISGUST',
  4: 'FEAR',
  5: 'HAPPY',
  6: 'NEUTRAL',
  7: 'SAD',
  8: 'SURPRISE',
};

function lastItem<T>(arr?: T[] | null): T | undefined {
  return arr && arr.length > 0 ? arr[arr.length - 1] : undefined;
}

export function extractBiometricSnapshot(
  metrics: SmartSpectraMetrics,
  source: 'smartspectra-live' | 'smartspectra-file',
): BiometricSnapshot {
  const pulse = lastItem(metrics.cardio?.pulseRate);
  const hrv = lastItem(metrics.cardio?.hrv);
  const breath = lastItem(metrics.breathing?.rate);
  const blink = lastItem(metrics.face?.blinking);
  const talk = lastItem(metrics.face?.talking);
  const expr = lastItem(metrics.face?.expression);

  let dominantExpression = 'NEUTRAL';
  let expressionConfidence = 0;
  if (expr?.scores && expr.scores.length > 0) {
    let best = expr.scores[0];
    for (const s of expr.scores) {
      if ((s.confidence ?? 0) > (best.confidence ?? 0)) best = s;
    }
    dominantExpression = EXPRESSION_NAMES[Number(best.type ?? 6)] || 'NEUTRAL';
    expressionConfidence = Math.round(best.confidence ?? 0);
  }

  const pulseBpm = pulse?.value != null ? Math.round(pulse.value * 10) / 10 : null;
  const breathingRpm = breath?.value != null ? Math.round(breath.value * 10) / 10 : null;
  const baevskyStress = hrv?.baevsky != null ? Math.round(hrv.baevsky * 10) / 10 : null;
  const hrvRmssd = hrv?.rmssd != null ? Math.round(hrv.rmssd * 10) / 10 : null;
  const hrvSdnn = hrv?.sdnn != null ? Math.round(hrv.sdnn * 10) / 10 : null;

  const pulseWaveform = (metrics.cardio?.arterialPressureTrace ?? [])
    .slice(-24)
    .map((p) => Number((p.value ?? 0).toFixed(3)));
  const breathingWaveform = (metrics.breathing?.upperTrace ?? [])
    .slice(-24)
    .map((p) => Number((p.value ?? 0).toFixed(3)));

  // Normalize interactive stressFactor (0..1) from pulse rate and Baevsky index
  const bpmComponent = pulseBpm != null ? Math.min(1, Math.max(0, (pulseBpm - 60) / 60)) : 0.25;
  const baevskyComponent = baevskyStress != null ? Math.min(1, Math.max(0, (baevskyStress - 50) / 250)) : bpmComponent;
  const stressFactor = Number(((bpmComponent * 0.6) + (baevskyComponent * 0.4)).toFixed(3));

  // Slow calm breathing (<= 14 br/min) charges Cryo-Coherence faster
  const coherenceChargeDelta =
    breathingRpm != null && breathingRpm > 0
      ? Number(Math.max(-0.5, Math.min(1.5, (16 - breathingRpm) * 0.15)).toFixed(3))
      : 0.2;

  return {
    ts: Date.now(),
    source,
    pulseBpm,
    pulseConfidence: Math.round(pulse?.confidence ?? 0),
    pulseStable: Boolean(pulse?.stable),
    breathingRpm,
    breathingConfidence: Math.round(breath?.confidence ?? 0),
    breathingStable: Boolean(breath?.stable),
    hrvRmssd,
    hrvSdnn,
    baevskyStress,
    blinking: Boolean(blink?.detected),
    talking: Boolean(talk?.detected),
    dominantExpression,
    expressionConfidence,
    pulseWaveform,
    breathingWaveform,
    stressFactor,
    coherenceChargeDelta,
  };
}
