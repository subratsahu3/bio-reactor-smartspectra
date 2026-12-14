# DEV Challenge Submission Draft — Presage SmartSpectra SDK Challenge: Round Two

> **Tags:** `devchallenge`, `presagechallenge`, `biometrics`, `gamedev`
> **Target Challenge:** https://dev.to/challenges/presage-2026-12-09

---

## What I Built

**CHRONO-PULSE** is a dual-mode biometric-reactive desktop/web experience powered by **Presage SmartSpectra SDK (`@smartspectra/node-sdk@3.5.0`)**:

1. **Boss Rush Arena (Game Mode):** A 60fps Canvas neon bullet-hell arena where your real-time camera physiology directly controls difficulty, time dilation, and abilities:
   - **Pulse Rate & Baevsky Stress Index (`cardio.pulseRate`, `cardio.hrv`)** scale boss attack speed, projectile density, and a real-time WebAudio synthesizer beat.
   - **Breathing Rate & Chest Trace (`breathing.rate`, `breathing.upperTrace`)** charge your **Cryo-Shield** during calm, slow exhales — triggering **Bullet-Time** (slowing enemy projectiles by 65% and restoring hull).
   - **Blink Detection & Facial Expressions (`face.blinking`, `face.expression`)** trigger **Phase-Dash** and **360° Prism Overload** counter-bursts.
2. **Coherence Sanctuary (Accessibility & Wellbeing Mode):** An adaptive breath-pacing ring and harmonic audio drone synchronized to your live `breathing.rate` and `hrv.rmssd`, paired with live Arterial Pressure & Chest Breathing waveforms and on-demand **SmartSpectra Insights** (`sdk.requestInsight()`).

## Demo

- **Screen-Recorded Demo Video (MP4, Interactive Demo Sandbox mode — no physical camera attached during recording):** [Download / Watch `chrono-pulse-demo.mp4` (v1.0.0 Release)](https://github.com/subratsahu3/bio-reactor-smartspectra/releases/download/v1.0.0/chrono-pulse-demo.mp4)

### Boss Rush Arena & Live Waveforms
![CHRONO-PULSE Boss Rush Arena](https://raw.githubusercontent.com/subratsahu3/bio-reactor-smartspectra/main/screenshots/chrono-pulse-arena.png)

### Coherence Sanctuary (Adaptive Breath-Sync Pacer)
![CHRONO-PULSE Coherence Sanctuary](https://raw.githubusercontent.com/subratsahu3/bio-reactor-smartspectra/main/screenshots/chrono-pulse-sanctuary.png)

## Code

- **GitHub Repository:** https://github.com/subratsahu3/bio-reactor-smartspectra

## How It Responds to Human Signals

CHRONO-PULSE subscribes to `@smartspectra/node-sdk` across `breathingMetrics`, `cardioMetrics`, and `faceMetrics`, decoding each protobuf `Metrics` packet via `decodeMetrics(buf)` into normalized gameplay and pacer parameters:
- `cardio.pulseRate` + `cardio.hrv[].baevsky` -> `stressFactor` (`0.0–1.0`), modulating projectile speed (`1 + stressFactor * 0.85`), boss fire cadence, and WebAudio tempo (`60000 / pulseBpm`).
- `breathing.rate` -> `coherenceChargeDelta`, charging Cryo-Shield faster when respiration slows below `16 br/min`.
- `face.blinking` -> triggers Phase-Dash (`triggerDash('blink')`).
- `face.expression` (`SURPRISE`) -> triggers 360° Prism Overload (`triggerDash('overload')`).

Supports **Browser Webcam (`useCustomInput` + `sendFrame`)**, **Native OS Camera (`useCamera`)**, and **Pre-recorded Video (`useFile`)**.

## Prize Categories

- **Best Overall Human-Sensing App**
- **Best Game or Interactive Experience**
- **Best Accessibility or Wellbeing Use**

## Consent and Data Handling

- **Explicit Camera Consent:** Camera/video capture is blocked both in the UI and server-side (`BioReactorSessionManager.start()`) until the user explicitly checks the consent box.
- **Storage & Retention:** Raw video frames are processed locally in-memory by SmartSpectra's native C ABI runtime (`@smartspectra/node-sdk-win32-x64`) and discarded immediately. No video, audio, or biometric history is persisted to disk or uploaded to third-party servers by the app.
- **SDK Authentication & Telemetry:** SmartSpectra validates your API key with Presage's auth service at startup. Optional SDK telemetry (`enableTelemetry`) is disabled by default unless the user opts in via the checkbox.
- **Instant Kill-Switch:** A persistent **Kill Camera & Stop** button immediately stops the `MediaStream`, calls `sdk.stopAsync()`, and destroys the SDK session.
- **Non-Medical Disclaimer:** CHRONO-PULSE is built strictly for interactive gaming and breath-pacing experimentation. It does not diagnose, treat, cure, or make clinical decisions.

## Agent Session

- *[Optional: link an embedded DEV Agent Session from `https://dev.to/agent_sessions/new`]*
