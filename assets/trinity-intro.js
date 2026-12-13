/* Trinity Continuum cinematic homepage introduction, REV G */
(() => {
  'use strict';

  const startIntro = () => {
    if (document.body.dataset.page !== 'index') return;
    const view = new URLSearchParams(window.location.search).get('view');
    if (view === 'site') return;
    const replay = view === 'intro';
    if (document.getElementById('trinity-film-intro')) return;

    // History navigation must not trap visitors in the introduction.
    const navigation = performance.getEntriesByType?.('navigation')?.[0];
    if (navigation?.type === 'back_forward') return;
    // A deliberate replay link overrides the completed-session and internal-referrer guards.
    if (!replay) {
      try {
        if (document.referrer && new URL(document.referrer).origin === window.location.origin) return;
      } catch (_) {}
      try {
        if (sessionStorage.getItem('trinity_intro_completed_v1') === '1') return;
      } catch (_) {}
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    }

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
        poster="assets/trinity-vision01-current-poster.png"
        aria-label="Trinity Continuum current eight-trailer introduction"
        src="assets/trinity-vision01-current.mp4"
      ><track kind="captions" src="assets/trinity-vision01-current.vtt" srclang="en" label="English"></video>

      <div class="trinity-intro-context" role="note"><strong>Current Texas flagship: eight trailers</strong><br>Six utility-core trailers + BFS + data center. Conceptual development configuration; not a certified installation.</div>
      <div class="trinity-intro-play" hidden><button id="trinity-intro-play" type="button">▶ Play introductory video</button></div>
      <div class="trinity-intro-actions">
        <button id="trinity-intro-sound" type="button" hidden>
          Play introductory video with sound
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

      .trinity-intro-play{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:3}
      .trinity-intro-play[hidden]{display:none}
      .trinity-intro-play button{pointer-events:auto;background:#07111eee;color:#fff;border:2px solid #d9b977;border-radius:10px;padding:18px 24px;font:700 clamp(16px,3vw,22px) system-ui,sans-serif;cursor:pointer}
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
    const play = root.querySelector('#trinity-intro-play');
    const playPanel = play.parentElement;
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
    video.addEventListener('playing',()=>{playPanel.hidden=true;});
    video.addEventListener('pause',()=>{if(!closed&&!video.ended&&!video.error)playPanel.hidden=false;});
    play.addEventListener('click',async()=>{if(closed||video.error)return;video.muted=false;try{await video.play();sound.hidden=true;playPanel.hidden=true;}catch(_){playPanel.hidden=false;}});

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
      playPanel.hidden=true;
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
        sound.textContent = 'Play introductory video with sound';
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
          sound.textContent = 'Play introductory video with sound';
          playPanel.hidden=false;
        }
      }
    };

    start();
    setTimeout(()=>{if(!closed&&!video.error&&video.paused)playPanel.hidden=false;},1800);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startIntro, {
      once: true
    });
  } else {
    startIntro();
  }
})();
