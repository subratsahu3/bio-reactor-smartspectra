import { EventEmitter } from 'node:events';
import {
  breathingMetrics,
  cardioMetrics,
  CameraSelection,
  decodeMetrics,
  faceMetrics,
  FrameTransform,
  PixelFormat,
  ProcessingStatus,
  SmartSpectraLogLevel,
  SmartSpectraSDK,
  type ProcessingStatusValue,
  type ValidationCodeValue,
} from '@smartspectra/node-sdk';
import { extractBiometricSnapshot, type BiometricSnapshot, type SmartSpectraMetrics } from './biometrics.js';

export type InputMode = 'browser-stream' | 'native-camera' | 'video-file' | 'sandbox-demo';

export interface SessionConfig {
  apiKey?: string;
  inputMode: InputMode;
  cameraId?: string;
  videoPath?: string;
  enableTelemetry: boolean;
  consentAccepted: boolean;
}

const VALIDATION_LABELS: Record<number, string> = {
  0: 'Signal ready',
  1: 'No face found — center your face in the camera frame',
  2: 'Multiple faces detected — keep one person in frame',
  3: 'Face not centered',
  5: 'Lighting too dark — increase ambient light',
  6: 'Lighting too bright — reduce harsh glare',
  7: 'Chest not visible — step back slightly for breathing trace',
  10: 'Camera calibrating...',
  11: 'Frame rate too low',
  12: 'Excessive motion — hold steady',
  13: 'Face too close',
  14: 'Face too far',
  15: 'Face too high',
  16: 'Face too low',
  17: 'Face not facing forward',
};

export class BioReactorSessionManager extends EventEmitter {
  private sdk: SmartSpectraSDK | null = null;
  private mode: InputMode = 'sandbox-demo';
  private demoTimer: NodeJS.Timeout | null = null;
  private startTsUs = 0;
  private lastFrameTsUs = 0;
  private processingStatus: ProcessingStatusValue = ProcessingStatus.kUninitialized;

  getCameras() {
    try {
      return SmartSpectraSDK.availableCameras();
    } catch {
      return [];
    }
  }

  getStatus() {
    return {
      sdkVersion: SmartSpectraSDK.version,
      mode: this.mode,
      processingStatus: this.processingStatus,
      active: Boolean(this.sdk || this.demoTimer),
      hasEnvApiKey: Boolean((process.env.SMARTSPECTRA_API_KEY || '').trim()),
      cameras: this.getCameras(),
    };
  }

  async start(cfg: SessionConfig): Promise<{ ok: boolean; mode: InputMode; note: string }> {
    await this.stop();

    if (cfg.inputMode !== 'sandbox-demo' && !cfg.consentAccepted) {
      throw new Error('Explicit camera/biometric consent is required before starting SmartSpectra capture.');
    }

    const apiKey = (cfg.apiKey || process.env.SMARTSPECTRA_API_KEY || '').trim();
    if (cfg.inputMode === 'sandbox-demo' || !apiKey) {
      this.mode = 'sandbox-demo';
      this.startSandboxDemo();
      return {
        ok: true,
        mode: 'sandbox-demo',
        note: apiKey
          ? 'Running in Interactive Demo Sandbox.'
          : 'No SMARTSPECTRA_API_KEY provided — running in clearly labeled Interactive Demo Sandbox.',
      };
    }

    const sdk = new SmartSpectraSDK({
      apiKey,
      requestedMetrics: [...breathingMetrics, ...cardioMetrics, ...faceMetrics],
      enableAccumulatedOutput: true,
      logLevel: SmartSpectraLogLevel.kWarning,
      enableTelemetry: cfg.enableTelemetry,
    });

    const sourceLabel: 'smartspectra-live' | 'smartspectra-file' =
      cfg.inputMode === 'video-file' ? 'smartspectra-file' : 'smartspectra-live';

    sdk.on('processingStatus', (status: ProcessingStatusValue) => {
      this.processingStatus = status;
      this.emit('status', { processingStatus: status, mode: this.mode });
    });

    sdk.on('validationStatus', (code: ValidationCodeValue, timestampUs: number, hint: string) => {
      const readableHint = hint || VALIDATION_LABELS[Number(code)] || `Validation code ${code}`;
      this.emit('validation', { code, timestampUs, hint: readableHint });
    });

    sdk.on('metrics', (buf: Buffer) => {
      const decoded = decodeMetrics(buf) as SmartSpectraMetrics;
      const snapshot = extractBiometricSnapshot(decoded, sourceLabel);
      this.emit('biometrics', snapshot);
    });

    sdk.on('accumulatedMetrics', (buf: Buffer) => {
      const decoded = decodeMetrics(buf) as SmartSpectraMetrics;
      const snapshot = extractBiometricSnapshot(decoded, sourceLabel);
      this.emit('biometrics', snapshot);
    });

    sdk.on('insight', (buf: Buffer, requestId: number) => {
      this.emit('insight', { requestId, text: buf.toString('utf8') });
    });

    sdk.on('error', (code, message, retryable) => {
      this.emit('sdkError', { code, message, retryable });
    });

    if (cfg.inputMode === 'native-camera') {
      const selection = cfg.cameraId ? CameraSelection.byId(cfg.cameraId) : CameraSelection.default;
      sdk.useCamera(selection, { width: 640, height: 480, fps: 30 });
    } else if (cfg.inputMode === 'video-file') {
      const videoPath = (cfg.videoPath || process.env.SMARTSPECTRA_VIDEO_PATH || '').trim();
      if (!videoPath) {
        await sdk.destroy();
        throw new Error('videoPath is required when inputMode is video-file.');
      }
      sdk.useFile(videoPath, { interframeDelayMs: 33 });
    } else {
      // Browser webcam sends RGB frames over WebSocket -> SDK custom input
      sdk.useCustomInput(FrameTransform.kNone);
    }

    this.sdk = sdk;
    this.mode = cfg.inputMode;
    this.startTsUs = Date.now() * 1000;
    this.lastFrameTsUs = 0;
    sdk.start();

    return {
      ok: true,
      mode: cfg.inputMode,
      note: `SmartSpectra SDK v${SmartSpectraSDK.version} started in ${cfg.inputMode} mode.`,
    };
  }

  pushBrowserRgbFrame(rgbBuffer: Buffer, width: number, height: number): boolean {
    if (!this.sdk || this.mode !== 'browser-stream') return false;
    const nowUs = Math.max(Date.now() * 1000, this.lastFrameTsUs + 1000);
    this.lastFrameTsUs = nowUs;
    const stride = width * 3;
    if (rgbBuffer.length < stride * height) return false;
    try {
      return this.sdk.sendFrame(rgbBuffer, width, height, stride, PixelFormat.kRGB, nowUs);
    } catch {
      return false;
    }
  }

  requestInsight(prompt: string): number | null {
    if (!this.sdk) return null;
    return this.sdk.requestInsight(prompt);
  }

  private startSandboxDemo(): void {
    let phase = 0;
    this.processingStatus = ProcessingStatus.kRunning;
    this.emit('status', { processingStatus: ProcessingStatus.kRunning, mode: 'sandbox-demo' });

    this.demoTimer = setInterval(() => {
      phase += 0.22;
      const bpm = Number((74 + Math.sin(phase * 0.4) * 14 + Math.cos(phase * 1.1) * 4).toFixed(1));
      const rpm = Number((13.5 + Math.sin(phase * 0.25) * 3.5).toFixed(1));
      const rmssd = Number((46 - (bpm - 70) * 0.7).toFixed(1));
      const baevsky = Number((95 + Math.max(0, bpm - 70) * 4.2).toFixed(1));
      const pulseWave = Array.from({ length: 16 }, (_, i) =>
        Number((Math.sin(phase * 2 + i * 0.45) * 0.7 + Math.sin(phase * 4 + i * 0.9) * 0.25).toFixed(3)),
      );
      const breathWave = Array.from({ length: 16 }, (_, i) =>
        Number((Math.sin(phase * 0.6 + i * 0.2)).toFixed(3)),
      );
      const blink = Math.sin(phase * 1.7) > 0.92;
      const expr = bpm > 84 ? 'SURPRISE' : bpm < 68 ? 'HAPPY' : 'NEUTRAL';
      const stressFactor = Number(Math.min(1, Math.max(0, (bpm - 60) / 55)).toFixed(3));
      const coherenceChargeDelta = Number(Math.max(-0.3, Math.min(1.4, (16 - rpm) * 0.15)).toFixed(3));

      const snapshot: BiometricSnapshot = {
        ts: Date.now(),
        source: 'sandbox-demo',
        pulseBpm: bpm,
        pulseConfidence: 88,
        pulseStable: true,
        breathingRpm: rpm,
        breathingConfidence: 84,
        breathingStable: true,
        hrvRmssd: rmssd,
        hrvSdnn: Number((rmssd * 1.25).toFixed(1)),
        baevskyStress: baevsky,
        blinking: blink,
        talking: false,
        dominantExpression: expr,
        expressionConfidence: 76,
        pulseWaveform: pulseWave,
        breathingWaveform: breathWave,
        stressFactor,
        coherenceChargeDelta,
      };
      this.emit('biometrics', snapshot);
    }, 250);
  }

  async stop(): Promise<void> {
    if (this.demoTimer) {
      clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
    if (this.sdk) {
      const activeSdk = this.sdk;
      this.sdk = null;
      try {
        await activeSdk.stopAsync();
      } catch {}
      try {
        await activeSdk.destroy();
      } catch {}
    }
    this.processingStatus = ProcessingStatus.kIdle;
    this.emit('status', { processingStatus: ProcessingStatus.kIdle, mode: this.mode });
  }
}
