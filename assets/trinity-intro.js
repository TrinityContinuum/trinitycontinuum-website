/* Trinity Continuum cinematic homepage introduction, REV E */
(() => {
  'use strict';

  const startIntro = () => {
    if (document.body.dataset.page !== 'index') return;
    // Visitors continuing from the film presentation should reach the website directly.
    if (new URLSearchParams(window.location.search).get('view') === 'site') return;
    if (document.getElementById('trinity-film-intro')) return;

    // Do not restart the intro when the visitor navigates Back/Forward or returns from a Trinity page.
    const navigation = performance.getEntriesByType?.('navigation')?.[0];
    if (navigation?.type === 'back_forward') return;
    try {
      if (document.referrer && new URL(document.referrer).origin === window.location.origin) return;
    } catch (_) { /* Invalid referrer: continue with the normal introductory flow. */ }
    try {
      if (sessionStorage.getItem('trinity_intro_completed_v1') === '1') return;
    } catch (_) { /* Storage disabled: navigation-type guard still applies. */ }

    // Respect reduced-motion preferences: the website remains immediately usable.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const root = document.createElement('div');
    root.id = 'trinity-film-intro';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Trinity Continuum introduction film');
    root.setAttribute('aria-modal', 'true');

    root.innerHTML = `
      <video
        id="trinity-intro-video"
        playsinline
        preload="auto"
        aria-label="Trinity Continuum current eight-trailer introduction"
        src="assets/trinity-vision01-current.mp4"
      ><track kind="captions" src="assets/trinity-vision01-current.vtt" srclang="en" label="English"></video>

      <div class="trinity-intro-context" role="note"><strong>Current Texas flagship: eight trailers</strong><br>Six utility-core trailers + BFS + data center. Conceptual development configuration; not a certified installation.</div>
      <div class="trinity-intro-actions">
        <button id="trinity-intro-sound" type="button" hidden>
          Restart with Sound
        </button>
        <button id="trinity-intro-fullscreen" type="button">
          Enter Fullscreen
        </button>
        <button id="trinity-intro-skip" type="button">
          Skip Intro ✕
        </button>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      #trinity-film-intro {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100vh;
        height: 100dvh;
        z-index: 2147483640;
        background: #000;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      #trinity-film-intro:fullscreen {
        width: 100%;
        height: 100%;
      }

      #trinity-intro-video {
        width: 100%;
        height: 100%;
        object-fit: contain;
        background: #000;
      }

      .trinity-intro-context {
        position: absolute;
        z-index: 2;
        bottom: max(12px, env(safe-area-inset-bottom));
        left: 12px;
        right: 12px;
        margin: 0 auto;
        max-width: 650px;
        padding: 8px 12px;
        border: 1px solid #d9b977;
        border-radius: 8px;
        background: #07111ef2;
        color: #fff;
        text-align: center;
        font: 500 clamp(12px, 2vw, 16px) system-ui, sans-serif;
        pointer-events: none;
      }
      .trinity-intro-context strong { color: #f2d69b; }
      .trinity-intro-actions {
        position: absolute;
        z-index: 2;
        top: max(18px, env(safe-area-inset-top));
        right: max(18px, env(safe-area-inset-right));
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }

      .trinity-intro-actions button {
        border: 1px solid #ffffff99;
        border-radius: 8px;
        background: #07111edb;
        color: #fff;
        padding: 12px 16px;
        font: 600 15px system-ui, sans-serif;
        cursor: pointer;
      }

      .trinity-intro-actions button:hover {
        background: #18334e;
      }

      .trinity-intro-actions button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 3px;
      }

      .trinity-intro-actions button[hidden] {
        display: none;
      }
    `;

    document.head.appendChild(style);
    document.body.appendChild(root);

    const video = root.querySelector('#trinity-intro-video');
    const sound = root.querySelector('#trinity-intro-sound');
    const fullscreen = root.querySelector('#trinity-intro-fullscreen');
    const skip = root.querySelector('#trinity-intro-skip');

    let closed = false;

    const close = () => {
      if (closed) return;
      closed = true;
      try { sessionStorage.setItem('trinity_intro_completed_v1', '1'); } catch (_) {}
      video.pause();

      if (document.fullscreenElement === root) {
        document.exitFullscreen().catch(() => {});
      }

      root.remove();
      style.remove();
      // Continue the visitor journey to the existing four-film presentation.
      window.location.assign('film-presentations.html');
    };

    skip.addEventListener('click', close);
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        close();
        return;
      }
      // Keep keyboard focus within the accessible modal while the introduction plays.
      if (event.key !== 'Tab') return;
      const controls = [...root.querySelectorAll('button:not([hidden]):not([disabled])')];
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      const focused = document.activeElement;
      if (event.shiftKey && (focused === first || !root.contains(focused))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (focused === last || !root.contains(focused))) {
        event.preventDefault();
        first.focus();
      }
    });
    skip.focus();
    video.addEventListener('ended', close);

    fullscreen.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement === root) {
          await document.exitFullscreen();
        } else if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (video.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        }
      } catch (error) {
        fullscreen.textContent = 'Fullscreen unavailable';
      }
    });

    document.addEventListener('fullscreenchange', () => {
      if (closed) return;
      fullscreen.textContent =
        document.fullscreenElement === root
          ? 'Exit Fullscreen'
          : 'Enter Fullscreen';
    });

    video.addEventListener('error', () => {
      if (closed) return;
      sound.hidden = false;
      sound.textContent = 'Video unavailable: Skip Intro';
      sound.onclick = close;
    });

    sound.addEventListener('click', async () => {
      if (closed || video.error) return;

      video.pause();
      video.currentTime = 0;
      video.muted = false;

      try {
        await video.play();
        sound.hidden = true;
      } catch (error) {
        sound.textContent = 'Play with Sound';
        sound.hidden = false;
      }
    });

    const start = async () => {
      video.muted = false;

      try {
        await video.play();
      } catch (error) {
        if (closed || video.error) return;

        video.muted = true;
        sound.hidden = false;

        try {
          await video.play();
        } catch (mutedError) {
          if (closed || video.error) return;
          sound.textContent = 'Play with Sound';
        }
      }
    };

    start();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startIntro, {
      once: true
    });
  } else {
    startIntro();
  }
})();
