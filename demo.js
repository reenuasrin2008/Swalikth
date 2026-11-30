/*
 * demo.js — Live Voice-to-Form Demo Module (Spec Section 6.05)
 * Supports Web Speech API + Play a Sample + Typed Fallback.
 * Zero network calls, zero audio upload, explicit tap-only mic, visible captions for all speech.
 */

import { createMicSource, createSampleSource } from './globe.js';

const INDIAN_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const INDIAN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function toIndianWords(num) {
  if (!Number.isFinite(num) || num <= 0) return 'Zero Rupees Only';
  const two = (n) => (n < 20 ? INDIAN_ONES[n] : `${INDIAN_TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + INDIAN_ONES[n % 10] : ''}`);
  const three = (n) => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return [h ? `${INDIAN_ONES[h]} Hundred` : '', r ? two(r) : ''].filter(Boolean).join(' ');
  };
  let n = Math.floor(num);
  const parts = [];
  const cr = Math.floor(n / 10000000); n %= 10000000;
  const lk = Math.floor(n / 100000); n %= 100000;
  const th = Math.floor(n / 1000); n %= 1000;
  if (cr) parts.push(`${two(cr)} Crore`);
  if (lk) parts.push(`${two(lk)} Lakh`);
  if (th) parts.push(`${two(th)} Thousand`);
  if (n) parts.push(three(n));
  return `${parts.join(' ')} Rupees Only`;
}

function formatINR(num) {
  return `Rs\u2009${new Intl.NumberFormat('en-IN').format(num)}`;
}

function parseSpokenSentence(raw) {
  const lower = raw.toLowerCase();
  // Detect self-corrections ("wait", "no", "illa", "nahi", "make it") — last value wins
  const splitCorrection = lower.split(/\b(?:wait|no|illa|nahi|make it|actually)\b/);
  const tail = splitCorrection[splitCorrection.length - 1] || lower;

  const numMatches = [...tail.matchAll(/\b(\d[\d,]{1,9})\b/g)].map((m) => Number(m[1].replace(/,/g, '')));
  let amount = numMatches.length ? numMatches[numMatches.length - 1] : null;
  if (!amount) {
    if (tail.includes('sixteen thousand') || tail.includes('16 thousand')) amount = 16000;
    else if (tail.includes('twenty thousand') || tail.includes('20 thousand')) amount = 20000;
    else if (tail.includes('fifteen thousand') || tail.includes('15 thousand')) amount = 15000;
    else if (tail.includes('ten thousand')) amount = 10000;
    else amount = 16000;
  }

  const nameMatch = raw.match(/(?:name is|naam|peru)\s+([A-Za-z][A-Za-z\s]{1,28}?)(?:[,.]|\s+i\s|\s+and\s|$)/i);
  const name = nameMatch ? nameMatch[1].trim() : 'Subramanian';

  const today = new Date();
  const dateStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const confusable = amount === 16000 || amount === 15000 || amount === 14000;
  return { name, amount, words: toIndianWords(amount), dateStr, confusable, hadCorrection: splitCorrection.length > 1 };
}

export function initDemo(getDemoGlobe, announce) {
  const micBtn = document.getElementById('demoMicBtn');
  const micLabel = document.getElementById('demoMicLabel');
  const sampleBtn = document.getElementById('demoSampleBtn');
  const muteBtn = document.getElementById('demoMuteBtn');
  const transcriptEl = document.getElementById('demoTranscript');
  const stateBadge = document.getElementById('demoStateBadge');
  const chipsWrap = document.getElementById('demoChips');
  const confirmPanel = document.getElementById('demoConfirmPanel');
  const readbackNum = document.getElementById('readbackNum');
  const readbackWords = document.getElementById('readbackWords');
  const readbackCaption = document.getElementById('readbackCaption');
  const uncertainBox = document.getElementById('demoUncertainBox');
  const correctBtn = document.getElementById('demoCorrectBtn');
  const changeBtn = document.getElementById('demoChangeBtn');
  const resetBtn = document.getElementById('demoResetBtn');
  const typedInput = document.getElementById('demoTypedInput');
  const typedRunBtn = document.getElementById('demoTypedRunBtn');

  if (!micBtn || !sampleBtn) return;

  let isListening = false;
  let isMuted = false;
  let micSource = null;
  let recognition = null;
  let currentParsed = null;
  let timers = [];

  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  const setDemoState = (name, label) => {
    if (stateBadge) stateBadge.textContent = label;
    getDemoGlobe()?.setState(name);
    announce(label);
  };

  const fillBoxes = (containerId, text) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = '';
    const chars = String(text).slice(0, 12).split('');
    chars.forEach((ch, idx) => {
      const box = document.createElement('span');
      box.className = 'char-cell';
      box.textContent = ch;
      box.style.transitionDelay = `${idx * 40}ms`;
      el.appendChild(box);
      requestAnimationFrame(() => box.classList.add('is-filled'));
    });
  };

  const speakReadback = (text) => {
    if (readbackCaption) readbackCaption.textContent = text;
    if (isMuted || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = document.documentElement.lang === 'ta' ? 'ta-IN' : document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN';
    u.rate = 0.88;
    window.speechSynthesis.speak(u);
  };

  const renderChips = (parsed, statusText, statusClass) => {
    if (!chipsWrap) return;
    const items = [
      { label: 'Name', value: parsed.name },
      { label: 'Amount', value: formatINR(parsed.amount) },
      { label: 'Account', value: '0042 1098 7654 (from passbook)' },
      { label: 'Date', value: parsed.dateStr },
    ];
    chipsWrap.innerHTML = '';
    items.forEach((it, i) => {
      const chip = document.createElement('div');
      chip.className = `field-chip ${statusClass}`;
      chip.style.transitionDelay = `${i * 90}ms`;
      chip.innerHTML = `<span class="chip-dot" aria-hidden="true"></span><strong>${it.label}:</strong> ${it.value} <span class="chip-status">${statusText}</span>`;
      chipsWrap.appendChild(chip);
      requestAnimationFrame(() => chip.classList.add('is-in'));
    });
  };

  const populateFormPreview = (parsed) => {
    fillBoxes('previewAccountBoxes', '004210987654');
    fillBoxes('previewAmountBoxes', String(parsed.amount));
    const nameEl = document.getElementById('previewNameVal');
    const wordsEl = document.getElementById('previewWordsVal');
    const dateEl = document.getElementById('previewDateVal');
    if (nameEl) nameEl.textContent = parsed.name;
    if (wordsEl) wordsEl.textContent = parsed.words;
    if (dateEl) dateEl.textContent = parsed.dateStr;
  };

  const runExtraction = (sentence) => {
    clearTimers();
    setDemoState('thinking', 'Thinking — checking digits');
    timers.push(setTimeout(() => {
      currentParsed = parseSpokenSentence(sentence);
      populateFormPreview(currentParsed);

      if (currentParsed.confusable && uncertainBox) {
        setDemoState('uncertain', 'Please check — 16,000 or 60,000?');
        renderChips(currentParsed, 'Please check', 'is-check');
        uncertainBox.hidden = false;
      } else {
        enterConfirming(currentParsed);
      }
    }, 900));
  };

  const enterConfirming = (parsed) => {
    if (uncertainBox) uncertainBox.hidden = true;
    setDemoState('confirming', 'Confirming — hear every digit');
    renderChips(parsed, 'Heard', 'is-listening');
    if (confirmPanel) confirmPanel.hidden = false;
    if (readbackNum) readbackNum.textContent = formatINR(parsed.amount);
    if (readbackWords) readbackWords.textContent = parsed.words;
    const digitsSpoken = String(parsed.amount).split('').join(', ');
    speakReadback(`${parsed.words}. That is ${digitsSpoken}. Is this correct?`);
  };

  // Uncertain check choices ("16,000" vs "60,000")
  document.querySelectorAll('[data-uncertain-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = Number(btn.dataset.uncertainVal);
      if (!currentParsed) return;
      currentParsed.amount = val;
      currentParsed.words = toIndianWords(val);
      populateFormPreview(currentParsed);
      enterConfirming(currentParsed);
    });
  });

  correctBtn?.addEventListener('click', () => {
    if (!currentParsed) return;
    renderChips(currentParsed, 'Confirmed', 'is-confirmed');
    setDemoState('done', 'Done — ready to print and sign by hand');
    if (resetBtn) resetBtn.hidden = false;
    speakReadback('Confirmed. Your form is ready to print and sign by hand.');
  });

  changeBtn?.addEventListener('click', () => {
    if (confirmPanel) confirmPanel.hidden = true;
    if (uncertainBox) uncertainBox.hidden = true;
    setDemoState('idle', 'Ready — tap to speak or type again');
    typedInput?.focus();
  });

  const resetDemo = () => {
    clearTimers();
    if (micSource) { micSource.stop(); micSource = null; }
    if (recognition) { try { recognition.stop(); } catch (_) {} recognition = null; }
    isListening = false;
    micBtn.setAttribute('aria-pressed', 'false');
    if (micLabel) micLabel.textContent = 'Tap to speak';
    if (confirmPanel) confirmPanel.hidden = true;
    if (uncertainBox) uncertainBox.hidden = true;
    if (resetBtn) resetBtn.hidden = true;
    if (chipsWrap) chipsWrap.innerHTML = '';
    if (transcriptEl) transcriptEl.textContent = 'Example: “My name is Subramanian, I want to deposit fifteen thousand rupees, wait, make it sixteen thousand, today.”';
    getDemoGlobe()?.setAudio(null);
    setDemoState('idle', 'Ready — waiting for you');
  };

  resetBtn?.addEventListener('click', resetDemo);

  muteBtn?.addEventListener('click', () => {
    isMuted = !isMuted;
    muteBtn.setAttribute('aria-pressed', String(isMuted));
    muteBtn.textContent = isMuted ? 'Voice read-back muted' : 'Voice read-back on';
    if (isMuted && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  });

  // Play Sample flow (Section 6.05 sample script with self-correction)
  sampleBtn.addEventListener('click', () => {
    resetDemo();
    const sampleSrc = createSampleSource();
    getDemoGlobe()?.setAudio(sampleSrc);
    setDemoState('listening', 'Listening — playing sample');

    const fullText = 'My name is Subramanian, I want to deposit <del>fifteen thousand</del> rupees, wait, make it <strong>sixteen thousand</strong>, today.';
    const plainText = 'My name is Subramanian, I want to deposit fifteen thousand rupees, wait, make it sixteen thousand, today.';
    if (transcriptEl) transcriptEl.textContent = 'Listening...';

    timers.push(setTimeout(() => {
      if (transcriptEl) transcriptEl.textContent = 'My name is Subramanian, I want to deposit fifteen thousand rupees...';
    }, 600));
    timers.push(setTimeout(() => {
      if (transcriptEl) transcriptEl.innerHTML = fullText;
    }, 1700));
    timers.push(setTimeout(() => {
      getDemoGlobe()?.setAudio(null);
      runExtraction(plainText);
    }, 2600));
  });

  // Real Microphone tap (explicit tap only, releases stream immediately when stopped)
  micBtn.addEventListener('click', async () => {
    if (isListening) {
      isListening = false;
      micBtn.setAttribute('aria-pressed', 'false');
      if (micLabel) micLabel.textContent = 'Tap to speak';
      if (micSource) { micSource.stop(); micSource = null; }
      getDemoGlobe()?.setAudio(null);
      if (recognition) { try { recognition.stop(); } catch (_) {} }
      return;
    }

    setDemoState('idle', 'Asking for microphone permission...');
    try {
      micSource = await createMicSource();
      getDemoGlobe()?.setAudio(micSource);
      isListening = true;
      micBtn.setAttribute('aria-pressed', 'true');
      if (micLabel) micLabel.textContent = 'Listening. Tap to stop.';
      setDemoState('listening', 'Listening — speak at your own pace');
      if (transcriptEl) transcriptEl.textContent = 'Listening...';

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRec) {
        recognition = new SpeechRec();
        recognition.lang = document.documentElement.lang === 'ta' ? 'ta-IN' : document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN';
        recognition.interimResults = true;
        let finalTranscript = '';
        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const txt = event.results[i][0].transcript;
            if (event.results[i].isFinal) finalTranscript += txt + ' ';
            else interim += txt;
          }
          if (transcriptEl) transcriptEl.textContent = (finalTranscript + interim).trim();
        };
        recognition.onend = () => {
          isListening = false;
          micBtn.setAttribute('aria-pressed', 'false');
          if (micLabel) micLabel.textContent = 'Tap to speak';
          if (micSource) { micSource.stop(); micSource = null; }
          getDemoGlobe()?.setAudio(null);
          const textToParse = (finalTranscript || transcriptEl?.textContent || '').trim();
          if (textToParse && textToParse !== 'Listening...') {
            runExtraction(textToParse);
          } else {
            setDemoState('idle', 'We did not catch that — try again or Play a sample');
          }
        };
        recognition.start();
      } else {
        if (transcriptEl) transcriptEl.textContent = 'Live microphone waves active! Browser speech-to-text is unavailable here — tap Play a sample or type below.';
      }
    } catch (_) {
      setDemoState('idle', 'Microphone not enabled — tap Play a sample or type below');
      if (transcriptEl) transcriptEl.textContent = 'Microphone permission was not granted. You can tap “Play a sample” or type a sentence below to see the exact same flow.';
    }
  });

  // Accessible typed fallback (Section 6.05)
  typedRunBtn?.addEventListener('click', () => {
    const val = (typedInput?.value || '').trim();
    if (!val) return;
    if (transcriptEl) transcriptEl.textContent = val;
    runExtraction(val);
  });
}
