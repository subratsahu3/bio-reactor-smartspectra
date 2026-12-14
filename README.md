# CHRONO-PULSE — Biometric-Reactive Boss-Rush & Breath-Sync Reactor

Built for the **Presage SmartSpectra SDK Challenge: Round Two** (`#devchallenge #presagechallenge`).

**Demo Video (Interactive Demo Sandbox recording):** [chrono-pulse-demo.mp4](https://github.com/subratsahu3/bio-reactor-smartspectra/releases/download/v1.0.0/chrono-pulse-demo.mp4)

CHRONO-PULSE connects **Presage SmartSpectra SDK (`@smartspectra/node-sdk@3.5.0`)** to a real-time 60fps Canvas Boss-Rush game, WebAudio synthesizer, and Breath-Coherence Sanctuary:
- **Heart Rate (BPM) & Baevsky Stress Index** (`cardio.pulseRate`, `cardio.hrv`) dynamically scale boss attack speed and procedural WebAudio synth tempo.
- **Breathing Rate & Chest Trace** (`breathing.rate`, `breathing.upperTrace`) charge your Cryo-Shield into **Bullet-Time** during slow, steady breaths.
- **Blink & Facial Expressions** (`face.blinking`, `face.expression`) trigger Phase-Dash and 360° Prism Overload bursts.

## Consent and Data Handling
- **Explicit Consent:** Camera/video capture never begins until the user explicitly checks the consent checkbox in the UI (enforced both in the UI and server-side in `BioReactorSessionManager.start()`).
- **Local Processing & Storage:** Raw camera frames are processed locally via SmartSpectra's native C ABI runtime (`@smartspectra/node-sdk-win32-x64`) and discarded immediately after frame inference. No raw video or physiological measurements are stored to disk.
- **Third-Party Services:** SmartSpectra validates the developer API key against Presage's authentication service at startup. Optional SDK telemetry is disabled by default (`enableTelemetry: false`) unless toggled on by the user.
- **Non-Medical Disclaimer:** CHRONO-PULSE is an interactive entertainment and breath-pacing demo only. It does not diagnose, treat, cure, or prevent any medical condition.

## Quick Start
```powershell
cd D:\Subrat\bio-reactor-smartspectra
cp .env.example .env
# Add SMARTSPECTRA_API_KEY (redeem PRESAGEDEV26 at physiology.presagetech.com)
npm install
npm run build
npm start
```
Open `http://localhost:4020`, review & accept Camera Consent, and click **Start Reactor**.
