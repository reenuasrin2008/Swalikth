/*
 * apk.js — Pinned APK Control, OS Detection, SHA-256 Copy & QR Visibility (Spec Sections 5.12 & 6.12)
 */

export const APK_CONFIG = {
  version: 'v1.0.11',
  apkUrl: 'https://github.com/reenuasrin2008/SWALIKTH-Android_App/releases/download/v1.0.11/Swalikth.apk',
  releaseUrl: 'https://github.com/reenuasrin2008/SWALIKTH-Android_App/releases/tag/v1.0.11',
  repoUrl: 'https://github.com/reenuasrin2008/SWALIKTH-Android_App',
  sha256: 'Verify SHA-256 on GitHub Release v1.0.11 page before sideloading',
};

export function initApkControls(showToast) {
  const pinnedBar = document.getElementById('pinnedApk');
  const heroApkBtn = document.getElementById('heroApkBtn');
  const apkSection = document.getElementById('section-apk');
  const qrWrap = document.getElementById('apkQrWrap');
  const copyBtn = document.getElementById('copyChecksumBtn');
  const checksumEl = document.getElementById('apkChecksumText');

  // Hide QR on Android mobile since the visitor is already on Android (Section 6.12)
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  if (isAndroid && qrWrap) {
    qrWrap.hidden = true;
  }


  // Direct APK download feedback without opening a separate GitHub redirect tab
  document.querySelectorAll('[data-direct-apk]').forEach((link) => {
    link.addEventListener('click', () => {
      showToast('Downloading Swalikth.apk (v1.0.11) directly...');
    });
  });

  // Copy checksum with 1200ms confirmation state
  copyBtn?.addEventListener('click', async () => {
    const text = checksumEl?.textContent?.trim() || APK_CONFIG.releaseUrl;
    try {
      await navigator.clipboard.writeText(text);
      const original = copyBtn.textContent;
      copyBtn.textContent = 'Copied ✓';
      showToast('Release verification info copied to clipboard.');
      setTimeout(() => { copyBtn.textContent = original; }, 1200);
    } catch (_) {
      showToast('Select the text above to copy.');
    }
  });

  // Show pinned APK control only when Hero APK button AND Section 12 are off-screen (Section 5.12)
  if (pinnedBar && 'IntersectionObserver' in window) {
    let heroVisible = true;
    let sectionVisible = false;

    const syncPinned = () => {
      const menuOpen = document.body.classList.contains('menu-open');
      const shouldShow = !heroVisible && !sectionVisible && !menuOpen;
      pinnedBar.classList.toggle('is-visible', shouldShow);
      pinnedBar.setAttribute('aria-hidden', String(!shouldShow));
    };

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.target === heroApkBtn) heroVisible = e.isIntersecting;
          if (e.target === apkSection) sectionVisible = e.isIntersecting;
        });
        syncPinned();
      },
      { threshold: 0.1 }
    );

    if (heroApkBtn) io.observe(heroApkBtn);
    if (apkSection) io.observe(apkSection);
    window.addEventListener('swalikth:menu-toggle', syncPinned);
  }
}
