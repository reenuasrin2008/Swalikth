# Swalikth (FormVaani) — Whisper Slow × Wispr Flow Launch Website

Complete 13-section voice-first launch website with a Three.js `0.160.0` Fibonacci 3D voice-reactive globe (plus 2D offline fallback), live in-browser voice-to-form demo, EN/தமிழ்/हिन्दी language switcher, 6 custom ink-on-paper editorial illustrations, and direct Android `v1.0.10` APK download controls.

## Files Included
- `index.html` — All 13 semantic sections + pinned APK control.
- `tokens-color.css` — Wispr Flow Warm Cream (`#FEFDF5`) & Deep Forest Emerald (`#084D3D`) tokens plus `:root[data-theme='dark']` Whisper Slow quiet-room alternate. Zero literal colors exist in `styles.css` or JS.
- `styles.css` — Non-color design tokens, motion tokens, `prefers-reduced-motion`, pinned 4-step scroll sequence, responsive layout (`320px–2560px`).
- `globe.js` — Pinned Three.js `0.160.0` square-pixel Fibonacci 3D globe with spring physics, 8-ripple ring buffer, Web Audio API `createMicSource()`, and automatic 2D dotted-ring fallback.
- `demo.js` — Interactive voice-to-form demo (Web Speech API + Play a sample + typed fallback + self-correction parsing + digit-by-digit read-back).
- `apk.js` — Pinned APK visibility, Android OS QR hide, and release link copy.
- `main.js` — Choreography, IntersectionObserver reveals, `en-IN` count-ups, pinned scroll sequence, EN/TA/HI switcher, ink-trail cursor, and Pause Animations toggle.
- `swalikth-single-file.html` — Complete self-contained single-file build (CSS + images inlined) for instant sharing.
- `assets/` — 6 ink-on-paper illustrations + Swalikth brand icon and wordmark.

## Run Locally or Deploy
1. Run `python3 -m http.server 8000` inside this folder and open `http://localhost:8000` (ES modules require HTTP rather than `file://`).
2. Or open `swalikth-single-file.html` directly, or drag this folder into Vercel / Netlify / GitHub Pages.

## APK Release Links
- Direct APK: `https://github.com/reenuasrin2008/SWALIKTH-Android_App/releases/download/v1.0.10/Swalikth.apk`
- Release Page: `https://github.com/reenuasrin2008/SWALIKTH-Android_App/releases/tag/v1.0.10`
- Repository: `https://github.com/reenuasrin2008/SWALIKTH-Android_App`
