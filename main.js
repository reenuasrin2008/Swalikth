
/* 0. Eagerly decode all page images on startup so zero images pop in late */
(() => {
  document.querySelectorAll('img').forEach((img) => {
    img.loading = 'eager';
    img.decoding = 'sync';
    if (img.src && typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  });
})();

/*
 * main.js — Page Load Choreography, Scroll Reveals, Pinned 4-Step Sequence,
 * Language Switcher (EN / TA / HI), Ink Trail Cursor, Magnetic Buttons, Theme & Pause Controls.
 */

import { createGlobe } from './globe.js';
import { initDemo } from './demo.js';
import { initApkControls } from './apk.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let animationsPaused = prefersReducedMotion;
let heroGlobe = null;
let demoGlobe = null;

/* Polite screen-reader live region announcer (Section 5.11) */
const liveRegion = document.getElementById('liveAnnouncer');
function announce(msg) {
  if (!liveRegion) return;
  liveRegion.textContent = '';
  requestAnimationFrame(() => { liveRegion.textContent = msg; });
}

/* Toast notifications (Section 5.11) */
let toastTimer = null;
function showToast(msg) {
  const toast = document.getElementById('toastRegion');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-shown'), 6000);
}

/* 1. Page Load Choreography (Section 4.2) */
document.body.classList.add('is-ready');
setTimeout(() => document.body.classList.add('is-settled'), prefersReducedMotion ? 10 : 2200);

/* 2. Top Scroll Progress Line & Nav Blur State (Sections 5.1 & 5.2) */
const scrollLine = document.getElementById('scrollProgress');
const navHeader = document.getElementById('siteHeader');
let lastScrollY = window.scrollY;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  if (scrollLine) scrollLine.style.transform = `scaleX(${Math.min(1, y / max)})`;
  if (navHeader) {
    navHeader.classList.toggle('is-scrolled', y > 40);
    navHeader.classList.toggle('is-compact', y > 160 && y > lastScrollY);
  }
  lastScrollY = y;
}, { passive: true });

/* 3. IntersectionObserver Reveals + Hairline Draw + Tabular Count-Ups (Sections 4.3, 4.5, 4.11) */
const countUp = (el) => {
  const target = parseFloat(el.dataset.count || '0');
  const decimals = Number(el.dataset.decimals || '0');
  const suffix = el.dataset.suffix || '';
  if (animationsPaused) {
    el.textContent = new Intl.NumberFormat('en-IN', { maximumFractionDigits: decimals }).format(target) + suffix;
    return;
  }
  const dur = 2000;
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = target * eased;
    el.textContent = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(val) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

if ('IntersectionObserver' in window) {
  const revealIO = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target;
        if (el.hasAttribute('data-reveal-group')) {
          [...el.children].forEach((k, i) => k.style.setProperty('--i', String(Math.min(i, 7))));
        }
        el.classList.add('is-in');
        el.querySelectorAll('[data-count]').forEach(countUp);
        revealIO.unobserve(el);
      }
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.12 }
  );
  document.querySelectorAll('[data-reveal], [data-reveal-group], .section-rule').forEach((el) => revealIO.observe(el));
} else {
  document.querySelectorAll('[data-reveal], [data-reveal-group], .section-rule').forEach((el) => el.classList.add('is-in'));
}

/* 4. Continuously Flowing Hero Speech Ribbon (Wispr Flow signature) */
const rawPath = document.getElementById('rawSpeechTextPath');
const cleanPath = document.getElementById('cleanRibbonTextPath');
let ribbonOff = 0;
let ribbonRaf = null;
const stepRibbon = () => {
  if (animationsPaused || document.hidden) return;
  ribbonOff = (ribbonOff + 0.04) % 24;
  rawPath?.setAttribute('startOffset', `${(ribbonOff - 10).toFixed(2)}%`);
  cleanPath?.setAttribute('startOffset', `${(2 + (ribbonOff % 12) * 0.45).toFixed(2)}%`);
  ribbonRaf = requestAnimationFrame(stepRibbon);
};
if (!animationsPaused && rawPath && cleanPath) ribbonRaf = requestAnimationFrame(stepRibbon);

/* 5. Pinned 4-Step Scroll Sequence — Scan, Speak, Verify, Print (Section 4.7 & 6.04) */
const pinnedWrap = document.getElementById('howPinnedWrap');
const stepRailBtns = [...document.querySelectorAll('[data-step-jump]')];
const stepPanels = [...document.querySelectorAll('[data-step-panel]')];
const stepStages = [...document.querySelectorAll('[data-step-stage]')];
let activeStep = 0;

function setActiveStep(idx, shouldAnnounce = false) {
  if (idx === activeStep && !shouldAnnounce) return;
  activeStep = idx;
  stepRailBtns.forEach((b, i) => {
    b.classList.toggle('is-active', i === idx);
    b.setAttribute('aria-current', i === idx ? 'step' : 'false');
  });
  stepPanels.forEach((p, i) => p.classList.toggle('is-active', i === idx));
  stepStages.forEach((s, i) => s.classList.toggle('is-active', i === idx));
  if (shouldAnnounce) {
    const title = stepPanels[idx]?.querySelector('h3')?.textContent || `Step ${idx + 1}`;
    announce(`Step ${idx + 1} of 4: ${title}`);
  }
}

stepRailBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.stepJump);
    setActiveStep(idx, true);
    if (pinnedWrap && window.innerWidth >= 1024 && !animationsPaused) {
      const top = pinnedWrap.offsetTop + (pinnedWrap.offsetHeight - window.innerHeight) * (idx / 3.4);
      window.scrollTo({ top, behavior: 'smooth' });
    }
  });
});

window.addEventListener('scroll', () => {
  if (!pinnedWrap || window.innerWidth < 1024 || window.innerHeight < 700 || animationsPaused) return;
  const rect = pinnedWrap.getBoundingClientRect();
  const scrollable = pinnedWrap.offsetHeight - window.innerHeight;
  if (scrollable <= 0) return;
  const progress = Math.max(0, Math.min(0.999, -rect.top / scrollable));
  const idx = Math.min(3, Math.floor(progress * 4));
  if (idx !== activeStep) setActiveStep(idx, true);
}, { passive: true });

/* 6. Beyond Banks Horizontal Scroll-Snap Rail Controls (Section 6.09) */
const railEl = document.getElementById('beyondRail');
const railPrev = document.getElementById('railPrevBtn');
const railNext = document.getElementById('railNextBtn');
let railIdx = 0;
const moveRail = (delta) => {
  if (!railEl) return;
  const cards = railEl.querySelectorAll('.rail-card');
  railIdx = Math.max(0, Math.min(cards.length - 1, railIdx + delta));
  cards[railIdx]?.scrollIntoView({ behavior: animationsPaused ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
  announce(`Card ${railIdx + 1} of ${cards.length}`);
};
railPrev?.addEventListener('click', () => moveRail(-1));
railNext?.addEventListener('click', () => moveRail(1));

/* 7. Language Switcher — EN, தமிழ், हिन्दी (Sections 1.7, 5.3, 6.07)
 * TODO: Have native Tamil and Hindi speakers review all translated copy before public bank launch.
 */
const TRANSLATIONS = {
  en: {
    langAttr: 'en',
    eyebrow: 'Speak once. Sign by hand.',
    heroH1: 'We don’t ask seniors to learn the form. <em>We let the form learn to listen.</em>',
    heroSub: 'Say what you need in your own language, corrections and all. Swalikth fills the form, reads every digit back, and prints it for you to sign.',
    demoH2: 'Speak once. Watch the form fill itself.',
    safetyH2: 'Accuracy and dignity, built into every step.',
    langSpoken: '“Mujhe sixteen thousand jama karna hai, nahi nahi, pandrah hazaar.”',
    langUnderstood: 'Amount: Rs 15,000 — correction heard, last value wins.',
    langForm: 'Fifteen Thousand Rupees Only',
    announced: 'Language changed to English',
  },
  ta: {
    /* TODO: Native Tamil speaker review required */
    langAttr: 'ta',
    eyebrow: 'ஒருமுறை பேசுங்கள். கையால் கையெழுத்திடுங்கள்.',
    heroH1: 'மூத்த குடிமக்கள் படிவத்தை கற்க வேண்டாம். <em>படிவமே உங்கள் குரலைக் கேட்கட்டும்.</em>',
    heroSub: 'உங்கள் மொழியில் இயல்பாகப் பேசுங்கள். Swalikth படிவத்தை நிரப்பி, ஒவ்வொரு எண்ணையும் மீண்டும் படித்துக் காட்டி, கையெழுத்திட அச்சிடும்.',
    demoH2: 'ஒருமுறை பேசுங்கள். படிவம் தானாக நிரம்புவதைப் பாருங்கள்.',
    safetyH2: 'பாதுகாப்பும் மரியாதையும் ஒவ்வொரு படியிலும்.',
    langSpoken: '“எனக்கு பதினைந்தாயிரம் ரூபாய் போடணும், இல்லை இல்லை, பதினாறாயிரம்.”',
    langUnderstood: 'தொகை: Rs 16,000 — கடைசி திருத்தம் ஏற்கப்பட்டது.',
    langForm: 'Sixteen Thousand Rupees Only',
    announced: 'மொழி தமிழாக மாற்றப்பட்டது',
  },
  hi: {
    /* TODO: Native Hindi speaker review required */
    langAttr: 'hi',
    eyebrow: 'एक बार बोलिए। अपने हाथ से हस्ताक्षर कीजिए।',
    heroH1: 'हम बुज़ुर्गों से फ़ॉर्म सीखने को नहीं कहते। <em>फ़ॉर्म खुद सुनना सीखता है।</em>',
    heroSub: 'अपनी भाषा में सहजता से बोलिए। Swalikth फ़ॉर्म भरता है, हर अंक वापस सुनाता है और हस्ताक्षर के लिए प्रिंट तैयार करता है।',
    demoH2: 'एक बार बोलिए। फ़ॉर्म को खुद भरते देखिए।',
    safetyH2: 'सटीकता और सम्मान, हर कदम पर।',
    langSpoken: '“मुझे सोलह हज़ार जमा करना है, नहीं नहीं, पंद्रह हज़ार।”',
    langUnderstood: 'राशि: Rs 15,000 — सुधार सुना गया, अंतिम मान मान्य।',
    langForm: 'Fifteen Thousand Rupees Only',
    announced: 'भाषा हिंदी में बदल गई है',
  },
};

function applyLanguage(code) {
  const t = TRANSLATIONS[code] || TRANSLATIONS.en;
  const swap = () => {
    document.documentElement.lang = t.langAttr;
    const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
    set('heroEyebrow', t.eyebrow);
    set('heroHeadline', t.heroH1);
    set('heroSubhead', t.heroSub);
    set('demoHeading', t.demoH2);
    set('safetyHeading', t.safetyH2);
    set('langPanelSpoken', t.langSpoken);
    set('langPanelUnderstood', t.langUnderstood);
    set('langPanelForm', t.langForm);

    document.querySelectorAll('[data-set-lang]').forEach((b) => {
      const active = b.dataset.setLang === code;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('input[name="langTile"]').forEach((r) => {
      r.checked = r.value === code;
    });
    announce(t.announced);
  };
  if (document.startViewTransition && !animationsPaused) {
    document.startViewTransition(swap);
  } else {
    swap();
  }
}

document.querySelectorAll('[data-set-lang]').forEach((btn) => {
  btn.addEventListener('click', () => applyLanguage(btn.dataset.setLang));
});
document.querySelectorAll('input[name="langTile"]').forEach((radio) => {
  radio.addEventListener('change', () => applyLanguage(radio.value));
});

/* 8. Wispr Flow Light / Dark Quiet-Room Theme Toggle */
function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', 'dark');
  document.querySelectorAll('[data-toggle-theme]').forEach((btn) => {
    btn.textContent = isDark ? 'Dark room' : 'Warm paper';
  });
  heroGlobe?.refreshTheme();
  demoGlobe?.refreshTheme();
}
document.querySelectorAll('[data-toggle-theme]').forEach((btn) => btn.addEventListener('click', toggleTheme));

/* 9. Pause Animations Toggle (MOT-12, Section 4.14) */
function setPaused(next) {
  animationsPaused = next;
  document.documentElement.classList.toggle('is-motion-paused', next);
  document.querySelectorAll('[data-toggle-motion]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(next));
    btn.textContent = next ? 'Resume animations' : 'Pause animations';
  });
  if (next) {
    cancelAnimationFrame(ribbonRaf);
    heroGlobe?.pause();
    demoGlobe?.pause();
  } else {
    heroGlobe?.resume();
    demoGlobe?.resume();
    if (rawPath && cleanPath) ribbonRaf = requestAnimationFrame(stepRibbon);
  }
  announce(next ? 'Animations paused' : 'Animations resumed');
}
document.querySelectorAll('[data-toggle-motion]').forEach((btn) => {
  btn.addEventListener('click', () => setPaused(!animationsPaused));
});

/* Pause loops when tab hidden (Section 4.15) */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(ribbonRaf);
    heroGlobe?.pause();
    demoGlobe?.pause();
  } else if (!animationsPaused) {
    heroGlobe?.resume();
    demoGlobe?.resume();
    if (rawPath && cleanPath) ribbonRaf = requestAnimationFrame(stepRibbon);
  }
});

/* 10. Soft Ink Trail Cursor (Section 4.10 — fine pointers only, pauses after 1.6s idle) */
const trailCanvas = document.getElementById('inkTrailCanvas');
if (trailCanvas && window.matchMedia('(pointer: fine)').matches && !prefersReducedMotion) {
  const tCtx = trailCanvas.getContext('2d');
  const pts = Array.from({ length: 18 }, () => ({ x: -100, y: -100 }));
  let mx = -100, my = -100, lastMove = 0, trailRaf = null;
  const resizeTrail = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    trailCanvas.width = window.innerWidth * dpr;
    trailCanvas.height = window.innerHeight * dpr;
    tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resizeTrail();
  window.addEventListener('resize', resizeTrail, { passive: true });

  const drawTrail = (now) => {
    if (animationsPaused) { tCtx.clearRect(0, 0, window.innerWidth, window.innerHeight); trailRaf = null; return; }
    const idle = (now - lastMove) / 1600;
    tCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (idle >= 1) { trailRaf = null; return; }
    pts[0].x += (mx - pts[0].x) * 0.22;
    pts[0].y += (my - pts[0].y) * 0.22;
    for (let i = 1; i < pts.length; i++) {
      pts[i].x += (pts[i - 1].x - pts[i].x) * 0.30;
      pts[i].y += (pts[i - 1].y - pts[i].y) * 0.30;
    }
    const col = getComputedStyle(document.documentElement).getPropertyValue('--c-text-faint').trim() || '#6E7671';
    for (let i = 1; i < pts.length; i++) {
      const f = 1 - i / pts.length;
      tCtx.beginPath();
      tCtx.moveTo(pts[i - 1].x, pts[i - 1].y);
      tCtx.lineTo(pts[i].x, pts[i].y);
      tCtx.strokeStyle = col;
      tCtx.globalAlpha = f * 0.42 * (1 - idle);
      tCtx.lineWidth = 0.5 + f * 2.5;
      tCtx.lineCap = 'round';
      tCtx.stroke();
    }
    tCtx.globalAlpha = 1;
    trailRaf = requestAnimationFrame(drawTrail);
  };

  window.addEventListener('pointermove', (e) => {
    if (animationsPaused) return;
    mx = e.clientX;
    my = e.clientY;
    lastMove = performance.now();
    if (!trailRaf) trailRaf = requestAnimationFrame(drawTrail);
  }, { passive: true });
}

/* 11. Magnetic Hero & Pinned APK Buttons (Section 4.9 — fine pointers only) */
if (window.matchMedia('(pointer: fine)').matches && !prefersReducedMotion) {
  document.querySelectorAll('[data-magnetic]').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      if (animationsPaused) return;
      const r = btn.getBoundingClientRect();
      const dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * 6;
      const dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * 6;
      btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    });
    btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
  });
}

/* 12. Accessible Mobile Menu (Section 5.2) */
const menuBtn = document.getElementById('mobileMenuBtn');
const menuPanel = document.getElementById('mobileMenuPanel');
const closeMenu = () => {
  if (!menuPanel || !menuBtn) return;
  menuPanel.hidden = true;
  document.body.classList.remove('menu-open');
  menuBtn.setAttribute('aria-expanded', 'false');
  window.dispatchEvent(new Event('swalikth:menu-toggle'));
};
menuBtn?.addEventListener('click', () => {
  const open = menuPanel.hidden;
  menuPanel.hidden = !open;
  document.body.classList.toggle('menu-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  window.dispatchEvent(new Event('swalikth:menu-toggle'));
});
menuPanel?.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenu));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

/* 13. Initialise 3D Globes (Hero & Demo), Live Demo & Pinned APK Control */
const heroCanvas = document.getElementById('heroGlobeCanvas');
const demoCanvas = document.getElementById('demoGlobeCanvas');

if (heroCanvas) {
  createGlobe(heroCanvas, {
    reducedMotion: animationsPaused,
    onReady: () => heroCanvas.classList.add('is-live'),
  }).then((g) => { heroGlobe = g; });
}

if (demoCanvas) {
  createGlobe(demoCanvas, {
    reducedMotion: animationsPaused,
    onReady: () => demoCanvas.classList.add('is-live'),
  }).then((g) => { demoGlobe = g; });
}

window.addEventListener('resize', () => {
  heroGlobe?.resize();
  demoGlobe?.resize();
}, { passive: true });

initDemo(() => demoGlobe, announce);
initApkControls(showToast);

/* 14. Interactive Hero Ribbon Waveform Pill Cycler (Tanglish -> Hindi -> Tamil) */
const heroRibbonPill = document.getElementById('heroRibbonPill');
const ribbonSamples = [
  {
    raw: 'fifteen thousand illa sixteen thousand... en peyar Subramanian... deposit slip eppadi fill panrathu... ',
    clean: 'Amount: Rs 16,000 · Sixteen Thousand Rupees Only · Confirmed digit by digit ✓',
  },
  {
    raw: 'mera naam Ramesh hai... bees hazaar jama karna hai... passbook account zero zero four two... ',
    clean: 'Name: Ramesh · Amount: Rs 20,000 · Account: 004210987654 · Ready to sign ✓',
  },
  {
    raw: 'enaku pension life certificate venum... branch Chennai Adyar... mobile 9840123456... ',
    clean: 'Pension Form · Branch: Chennai Adyar · Mobile: 9840123456 · Verified ✓',
  },
];
let ribbonSampleIdx = 0;
heroRibbonPill?.addEventListener('click', () => {
  ribbonSampleIdx = (ribbonSampleIdx + 1) % ribbonSamples.length;
  const s = ribbonSamples[ribbonSampleIdx];
  if (rawPath) rawPath.textContent = s.raw + s.raw;
  if (cleanPath) cleanPath.textContent = s.clean;
  heroRibbonPill.classList.add('is-burst');
  heroGlobe?.ripple(1.0);
  setTimeout(() => heroRibbonPill.classList.remove('is-burst'), 550);
  announce('Updated live hero speech example');
});

/* 15. 3D Perspective Tilt + Spotlight Glow on Banking Sector Ink Cards (fine pointers only) */
if (window.matchMedia('(pointer: fine)').matches && !prefersReducedMotion) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      if (animationsPaused) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      const rx = (0.5 - py) * 7;
      const ry = (px - 0.5) * 7;
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/* 16. Ambient Floating Hero Glyphs (Section 4.13 — stops when paused/hidden) */
const floatGlyphs = [...document.querySelectorAll('.float-glyph')];
if (floatGlyphs.length && !prefersReducedMotion) {
  let ft = 0;
  const stepGlyphs = () => {
    if (!animationsPaused && !document.hidden) {
      ft += 0.008;
      floatGlyphs.forEach((g, idx) => {
        const dy = Math.sin(ft + idx * 1.3) * 14;
        const dx = Math.cos(ft * 0.7 + idx) * 8;
        g.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
    }
    requestAnimationFrame(stepGlyphs);
  };
  requestAnimationFrame(stepGlyphs);
}

/* 17. Interactive Branch Impact Estimator Slider */
const branchSlider = document.getElementById('eldersPerDaySlider');
const eldersValEl = document.getElementById('eldersPerDayVal');
const dailyHrsEl = document.getElementById('calcDailyHours');
const monthlyFormsEl = document.getElementById('calcMonthlyForms');
const updateBranchCalc = () => {
  if (!branchSlider) return;
  const elders = Number(branchSlider.value || 35);
  const dailyHours = (elders * 12) / 60;
  const monthlyForms = elders * 25;
  if (eldersValEl) eldersValEl.textContent = String(elders);
  if (dailyHrsEl) dailyHrsEl.textContent = `${dailyHours.toFixed(1)} hrs`;
  if (monthlyFormsEl) monthlyFormsEl.textContent = new Intl.NumberFormat('en-IN').format(monthlyForms);
};
branchSlider?.addEventListener('input', updateBranchCalc);
updateBranchCalc();


/* Interactive Why Wispr Flow Comparison Tabs */
(() => {
  const modes = {
    manual: {
      badge: 'Baseline · Manual Paper Slip',
      metric: '15+ min · Zero Privacy',
      summary: 'Seniors wait for a stranger or busy clerk to write inside tiny English boxes—exposing account numbers, phone details, and balances.',
      items: [
        '<strong>Visual & motor barrier:</strong> Small English fine print excludes 37.1% of 60+ adults with vision impairment.',
        '<strong>Privacy lost:</strong> Handing over a passbook reveals private financial details to strangers.',
        '<strong>High rework:</strong> One miswritten digit ruins the slip and forces starting over from scratch.',
      ],
    },
    legacy: {
      badge: 'Legacy Speech-to-Text',
      metric: 'Raw Text · No Form Output',
      summary: 'Generic dictation types literal filler words, breaks on Indian code-mixing, and never maps values onto physical form coordinates.',
      items: [
        '<strong>No self-correction logic:</strong> Keeps both "fifteen thousand" and "sixteen thousand" in a raw transcript.',
        '<strong>Digit errors go silent:</strong> Fails on confusable pairs like 16,000 vs 60,000 without read-back checks.',
        '<strong>Still stuck on paper:</strong> Leaves the citizen with a text note instead of a filled bank or KYC form.',
      ],
    },
    swalikth: {
      badge: 'Recommended · Voice-First',
      metric: '< 2 min · Private',
      summary: 'Speak naturally in Tamil, Hindi, or Tanglish; scan passbook for account digits; verify every digit aloud and print an aligned PDF.',
      items: [
        '<strong>Zero typing or tiny boxes:</strong> Natural speech with automatic self-correction ("15k… no 16k").',
        '<strong>Privacy preserved:</strong> Passbook OCR avoids reciting account numbers in crowded lobbies.',
        '<strong>Ready for the counter:</strong> Coordinate-aligned A4 PDF accepted with wet signature or witnessed thumbprint.',
      ],
    },
  };

  const tabs = [...document.querySelectorAll('[data-wispr-mode]')];
  const body = document.getElementById('wisprCompareBody');
  const badgeEl = document.getElementById('wcBadge');
  const metricEl = document.getElementById('wcMetric');
  const summaryEl = document.getElementById('wcSummary');
  const listEl = document.getElementById('wcList');

  if (!tabs.length || !body) return;
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const data = modes[btn.dataset.wisprMode];
      if (!data) return;
      tabs.forEach((t) => {
        const active = t === btn;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      body.style.opacity = '0.35';
      setTimeout(() => {
        if (badgeEl) badgeEl.textContent = data.badge;
        if (metricEl) metricEl.textContent = data.metric;
        if (summaryEl) summaryEl.textContent = data.summary;
        if (listEl) listEl.innerHTML = data.items.map((li) => `<li>${li}</li>`).join('');
        body.style.opacity = '1';
      }, 120);
    });
  });
})();
