import { describe, expect, it } from 'vitest';
import { extractBiometricSnapshot } from './biometrics.js';
import { BioReactorSessionManager } from './sdk-session.js';

describe('CHRONO-PULSE SmartSpectra Biometrics & Consent Gate', () => {
  it('extracts pulse, breathing, HRV, expressions, and stress factor from SmartSpectra IMetrics', () => {
    const snap = extractBiometricSnapshot(
      {
        cardio: {
          pulseRate: [{ value: 92.4, confidence: 88, stable: true }],
          arterialPressureTrace: [{ value: 0.42 }, { value: -0.18 }],
          hrv: [{ rmssd: 32.5, sdnn: 41.2, baevsky: 165.0, confidence: 79, stable: true }],
        },
        breathing: {
          rate: [{ value: 12.0, confidence: 82, stable: true }],
          upperTrace: [{ value: 0.71 }],
        },
        face: {
          blinking: [{ detected: true, stable: true }],
          talking: [{ detected: false, stable: true }],
          expression: [{ scores: [{ type: 8, confidence: 74.2 }, { type: 6, confidence: 25.8 }] }],
        },
      },
      'smartspectra-live',
    );

    expect(snap.pulseBpm).toBe(92.4);
    expect(snap.breathingRpm).toBe(12.0);
    expect(snap.hrvRmssd).toBe(32.5);
    expect(snap.baevskyStress).toBe(165.0);
    expect(snap.blinking).toBe(true);
    expect(snap.dominantExpression).toBe('SURPRISE');
    expect(snap.stressFactor).toBeGreaterThan(0.4);
    expect(snap.coherenceChargeDelta).toBeGreaterThan(0);
  });

  it('blocks live camera capture when explicit consent is not accepted', async () => {
    const mgr = new BioReactorSessionManager();
    await expect(
      mgr.start({
        inputMode: 'browser-stream',
        enableTelemetry: false,
        consentAccepted: false,
      }),
    ).rejects.toThrow(/consent is required/i);
  });

  it('starts and stops interactive sandbox demo cleanly without requiring a camera', async () => {
    const mgr = new BioReactorSessionManager();
    const res = await mgr.start({
      inputMode: 'sandbox-demo',
      enableTelemetry: false,
      consentAccepted: false,
    });
    expect(res.ok).toBe(true);
    expect(res.mode).toBe('sandbox-demo');
    await mgr.stop();
  });
});
