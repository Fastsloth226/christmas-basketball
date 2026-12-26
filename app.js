/* ==========================================================================
   크리스마스 오락실 농구 대결 1v1 (Christmas Arcade Basketball 1v1)
   Static Web App: HTML5 Canvas + Vanilla JS + Web Audio API + PeerJS (WebRTC)
   ========================================================================== */

(() => {
  'use strict';

  // ==================== CONSTANTS ====================
  // ===== Feature switches: set to false to turn a disruption system off =====
  const ENABLE_STREAK_ATTACK = true; // 5연속 골 징징이 방해
  const ENABLE_ITEMS = true;         // 선물상자 아이템
  const ENABLE_SKILLS = true;        // 캐릭터 고유 스킬

  const PEER_PREFIX = 'xmas-hoop-';
  const MATCH_DURATION = 60.0;
  const FEVER_THRESHOLD = 20.0;
  const RESPAWN_DELAY = 0.45;
  const MAX_ACTIVE_BALLS = 3;

  // Logical game world coordinates (9:16 mobile portrait friendly)
  const WORLD_W = 390;
  const WORLD_H = 760;

  // Court & Hoop Geometry
  const HOOP_BASE_X = 195;
  const HOOP_BASE_Y = 272;
  const RIM_HALF_W = 43;      // Slightly narrower rim than before (47) so more shots hit the rim
  const RIM_NODE_R = 6.5;
  // Made-basket window: ball CENTRE must pass this close to the hoop centre.
  // Physical clearance: inner rim half-width (47) - rim node radius (6.5) - ball radius (21) = 19.5,
  // Shots that touched the rim must be closer to the centre to drop in (rim-outs otherwise).
  const SCORE_HALF_WINDOW = 19;
  const SCORE_HALF_WINDOW_RIM = 13;
  const RIM_RESTITUTION = 0.68;

  // Hoop movement phases (by elapsed match time)
  const HOOP_SIDE_START = 20.0;   // 20s~40s: left-right
  const HOOP_DIAG_START = 40.0;  // 40s~60s: diagonal
  const HOOP_MOVE_OMEGA = Math.PI / 2; // 4s period; multiples of 20s land back at centre (smooth phase change)
  const HOOP_SIDE_AMP = 86;
  const HOOP_DIAG_AMP_X = 78;
  const HOOP_DIAG_AMP_Y = 34;
  const BB_W = 154;
  const BB_H = 104;
  const BB_OFFSET_Y = -92;    // Backboard top relative to HOOP_BASE_Y

  // Ball & Launch
  const LAUNCH_X = 195;
  const LAUNCH_Y = 590;
  const BALL_R = 21;
  const GRAVITY = 1580;
  const MAX_DRAG = 152;
  const MIN_DRAG = 26;
  const LAUNCH_POWER = 9.15;

  // Gimmick Metadata
  const GIMMICK_INFO = {
    eat: {
      name: '산타 징징이 먹방',
      bannerIcon: '🍔',
      bannerText: '산타 징징이 출몰!',
      duration: 2.5,
    },
    rudolph: {
      name: '징징이 루돌프 발차기',
      bannerIcon: '🦌',
      bannerText: '징징이 루돌프 돌진!',
      duration: 4.0,
    },
    clarinet: {
      name: '클라리넷 삑사리 음파',
      bannerIcon: '🎷',
      bannerText: '클라리넷 삑사리 주의!',
      duration: 5.0,
    },
  };

  // ==================== DOM ELEMENTS ====================
  const $ = (id) => document.getElementById(id);

  const screens = {
    lobby: $('screen-lobby'),
    waiting: $('screen-waiting'),
    game: $('screen-game'),
    result: $('screen-result'),
  };

  const dom = {
    bgSnowCanvas: $('bg-snow-canvas'),
    confettiCanvas: $('confetti-canvas'),
    gameCanvas: $('game-canvas'),
    toastContainer: $('toast-container'),

    // Lobby
    nicknameInput: $('nickname-input'),
    btnCreateRoom: $('btn-create-room'),
    btnShowJoin: $('btn-show-join'),
    joinPanel: $('join-panel'),
    roomCodeInput: $('room-code-input'),
    btnJoinRoom: $('btn-join-room'),
    btnPractice: $('btn-practice'),

    // Waiting
    btnLeaveWaiting: $('btn-leave-waiting'),
    displayRoomCode: $('display-room-code'),
    btnCopyCode: $('btn-copy-code'),
    btnCopyLink: $('btn-copy-link'),
    roomQrCanvas: $('room-qr-canvas'),
    connectionStatusText: $('connection-status-text'),
    slotMe: $('slot-me'),
    slotOpp: $('slot-opponent'),
    waitingMyName: $('waiting-my-name'),
    waitingMyStatus: $('waiting-my-status'),
    waitingOppName: $('waiting-opp-name'),
    waitingOppStatus: $('waiting-opp-status'),
    btnReady: $('btn-ready'),
    waitingHint: $('waiting-hint'),

    // Game HUD
    hudTimerBox: $('hud-timer-box'),
    hudTimer: $('hud-timer'),
    hudScore: $('hud-score'),
    btnMute: $('btn-mute'),
    btnGameExit: $('btn-game-exit'),
    hudComboBadge: $('hud-combo-badge'),
    attackGauge: $('attack-gauge'),
    hudModeTag: $('hud-mode-tag'),
    feverBanner: $('fever-banner'),
    practiceToolbar: $('practice-toolbar'),
    btnTestEat: $('btn-test-eat'),
    btnTestRudolph: $('btn-test-rudolph'),
    btnTestClarinet: $('btn-test-clarinet'),
    btnTestFever: $('btn-test-fever'),
    warningBanner: $('warning-banner'),
    warningBannerIcon: $('warning-banner-icon'),
    warningBannerText: $('warning-banner-text'),
    attackSentBanner: $('attack-sent-banner'),
    gimmickQueueBadge: $('gimmick-queue-badge'),
    gimmickQueueCount: $('gimmick-queue-count'),
    dragHint: $('drag-hint'),
    countdownOverlay: $('countdown-overlay'),
    countdownText: $('countdown-text'),
    finishWaitOverlay: $('finish-wait-overlay'),
    disconnectOverlay: $('disconnect-overlay'),
    disconnectReason: $('disconnect-reason'),
    btnDcResult: $('btn-dc-result'),
    btnDcLobby: $('btn-dc-lobby'),

    // Result
    resultCrown: $('result-crown'),
    resultHeadline: $('result-headline'),
    resultSubline: $('result-subline'),
    resultScoresGrid: $('result-scores-grid'),
    resultCardMe: $('result-card-me'),
    resultCardOpp: $('result-card-opp'),
    resultVsBadge: $('result-vs-badge'),
    resMyName: $('res-my-name'),
    resMyScore: $('res-my-score'),
    resOppName: $('res-opp-name'),
    resOppScore: $('res-opp-score'),
    thMyName: $('th-my-name'),
    thOppName: $('th-opp-name'),
    statMyCombo: $('stat-my-combo'),
    statOppCombo: $('stat-opp-combo'),
    statMyMade: $('stat-my-made'),
    statOppMade: $('stat-opp-made'),
    statMyAttacks: $('stat-my-attacks'),
    statOppAttacks: $('stat-opp-attacks'),
    rematchStatus: $('rematch-status'),
    btnRematch: $('btn-rematch'),
    btnBackLobby: $('btn-back-lobby'),
    btnItem: $('btn-item'),
    itemIcon: $('item-icon'),
    itemName: $('item-name'),
    itemEffects: $('item-effects'),
    btnSkill: $('btn-skill'),
    skillIcon: $('skill-icon'),
    skillName: $('skill-name'),
    skillState: $('skill-state'),
    skillBanner: $('skill-banner'),
    btnBackWaiting: $('btn-back-waiting'),
    waitingNicknameInput: $('waiting-nickname-input'),
    waitingMyAvatar: $('waiting-my-avatar'),
    waitingOppAvatar: $('waiting-opp-avatar'),
    hudMyAvatar: $('hud-my-avatar'),
    hudMyName: $('hud-my-name'),
    hudOppPill: $('hud-opp-pill'),
    hudOppAvatar: $('hud-opp-avatar'),
    hudOppName: $('hud-opp-name'),
    hudOppScore: $('hud-opp-score'),
    resMyAvatar: $('res-my-avatar'),
    resOppAvatar: $('res-opp-avatar'),
  };

  // ==================== PROFILE: NICKNAME & CHARACTER ====================
  const CHARACTERS = {
    spongebob: {
      name: '스폰지밥',
      svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <rect x="9" y="5" width="46" height="42" rx="7" fill="#f7e04a" stroke="#8a6d00" stroke-width="2.5"/>
        <circle cx="18" cy="13" r="3" fill="#d9b92c"/><circle cx="45" cy="11" r="2.4" fill="#d9b92c"/>
        <circle cx="48" cy="24" r="2.6" fill="#d9b92c"/><circle cx="15" cy="30" r="2.4" fill="#d9b92c"/>
        <circle cx="25" cy="21" r="7" fill="#fff" stroke="#333" stroke-width="1.4"/>
        <circle cx="39" cy="21" r="7" fill="#fff" stroke="#333" stroke-width="1.4"/>
        <circle cx="26" cy="22" r="3.2" fill="#3d8bfd"/><circle cx="38" cy="22" r="3.2" fill="#3d8bfd"/>
        <circle cx="26.8" cy="21.2" r="1.3" fill="#111"/><circle cx="38.8" cy="21.2" r="1.3" fill="#111"/>
        <path d="M32 25 q-3 6 1 7 q3 -1 0 -6z" fill="#f2cf2e" stroke="#8a6d00" stroke-width="1"/>
        <path d="M20 34 q12 11 24 0" fill="none" stroke="#5a3b00" stroke-width="2.2" stroke-linecap="round"/>
        <rect x="28" y="36.5" width="3.6" height="5" fill="#fff" stroke="#999" stroke-width="0.6"/>
        <rect x="32.4" y="36.5" width="3.6" height="5" fill="#fff" stroke="#999" stroke-width="0.6"/>
        <rect x="9" y="47" width="46" height="5" fill="#fff" stroke="#8a6d00" stroke-width="1.5"/>
        <rect x="9" y="52" width="46" height="8" rx="2" fill="#8b5a2b"/>
        <path d="M29 52 l3 4 l3 -4z" fill="#d32f2f"/>
      </svg>`,
    },
    squidward: {
      name: '징징이',
      svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <path d="M20 60 q-2 -10 4 -14 h16 q6 4 4 14z" fill="#b5794a" stroke="#5d3a1e" stroke-width="2"/>
        <path d="M17 30 q-3 -24 15 -25 q18 1 15 25 q-1 14 -15 15 q-14 -1 -15 -15z" fill="#7fc4b8" stroke="#2f6b62" stroke-width="2.5"/>
        <ellipse cx="25" cy="22" rx="6" ry="7.5" fill="#f4d35e" stroke="#333" stroke-width="1.3"/>
        <ellipse cx="39" cy="22" rx="6" ry="7.5" fill="#f4d35e" stroke="#333" stroke-width="1.3"/>
        <path d="M19 19 h12 M33 19 h12" stroke="#2f6b62" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="25" cy="24" r="2.3" fill="#8b2e2e"/><circle cx="39" cy="24" r="2.3" fill="#8b2e2e"/>
        <path d="M29 27 q3 4 6 0 q2 12 -3 15 q-5 -3 -3 -15z" fill="#6fb3a7" stroke="#2f6b62" stroke-width="1.6"/>
        <path d="M26 45 q6 3 12 0" fill="none" stroke="#2f6b62" stroke-width="2" stroke-linecap="round"/>
      </svg>`,
    },
    patrick: {
      name: '뚱이',
      svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <path d="M32 3 L39 20 L58 22 L44 34 L48 53 L32 43 L16 53 L20 34 L6 22 L25 20 Z" fill="#f48fb1" stroke="#ad4f74" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse cx="27" cy="22" rx="4.5" ry="6" fill="#fff" stroke="#333" stroke-width="1.2"/>
        <ellipse cx="37" cy="22" rx="4.5" ry="6" fill="#fff" stroke="#333" stroke-width="1.2"/>
        <circle cx="27" cy="23" r="2" fill="#111"/><circle cx="37" cy="23" r="2" fill="#111"/>
        <path d="M26 32 q6 6 12 0" fill="none" stroke="#7a2d4c" stroke-width="2" stroke-linecap="round"/>
        <path d="M14 50 h36 l-2 10 h-32z" fill="#8bc34a" stroke="#4b6b22" stroke-width="1.6"/>
        <path d="M18 54 l4 -3 l3 3 l4 -3 l3 3 l4 -3 l3 3 l4 -3" fill="none" stroke="#c5e1a5" stroke-width="1.6"/>
      </svg>`,
    },
    krabs: {
      name: '집게사장',
      svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <path d="M24 16 V8 M40 16 V8" stroke="#b71c1c" stroke-width="3" stroke-linecap="round"/>
        <circle cx="24" cy="8" r="5" fill="#fff" stroke="#333" stroke-width="1.3"/>
        <circle cx="40" cy="8" r="5" fill="#fff" stroke="#333" stroke-width="1.3"/>
        <circle cx="24" cy="8.5" r="2.2" fill="#111"/><circle cx="40" cy="8.5" r="2.2" fill="#111"/>
        <path d="M8 30 q-6 -8 0 -14 q3 6 6 4 q-2 8 -6 10z" fill="#e53935" stroke="#8e1414" stroke-width="1.6"/>
        <path d="M56 30 q6 -8 0 -14 q-3 6 -6 4 q2 8 6 10z" fill="#e53935" stroke="#8e1414" stroke-width="1.6"/>
        <ellipse cx="32" cy="34" rx="21" ry="17" fill="#e53935" stroke="#8e1414" stroke-width="2.5"/>
        <path d="M27 36 q5 4 10 0 q1 8 -5 9 q-6 -1 -5 -9z" fill="#ef5350" stroke="#8e1414" stroke-width="1.4"/>
        <path d="M22 46 q10 6 20 0" fill="none" stroke="#5d0c0c" stroke-width="2" stroke-linecap="round"/>
        <path d="M18 52 h28 v8 h-28z" fill="#64b5f6" stroke="#1e4f80" stroke-width="1.5"/>
      </svg>`,
    },
    plankton: {
      name: '플랑크톤',
      svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <path d="M28 14 Q22 4 18 3 M36 14 Q42 4 46 3" fill="none" stroke="#1b5e20" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="32" cy="36" rx="15" ry="24" fill="#66bb6a" stroke="#1b5e20" stroke-width="2.5"/>
        <circle cx="32" cy="30" r="10" fill="#fff59d" stroke="#333" stroke-width="1.5"/>
        <circle cx="32" cy="30" r="5" fill="#d32f2f"/><circle cx="32" cy="30" r="2.3" fill="#111"/>
        <path d="M25 47 q7 5 14 0" fill="none" stroke="#1b5e20" stroke-width="2" stroke-linecap="round"/>
        <path d="M17 40 L8 36 M17 46 L8 48 M47 40 L56 36 M47 46 L56 48" stroke="#1b5e20" stroke-width="2" stroke-linecap="round"/>
      </svg>`,
    },
    sandy: {
      name: '다람이',
      svg: `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="34" r="27" fill="rgba(225,245,254,0.55)" stroke="#b0bec5" stroke-width="2.5"/>
        <path d="M20 20 q-4 -12 4 -12 q4 4 3 10 M44 20 q4 -12 -4 -12 q-4 4 -3 10" fill="#a1683c" stroke="#5d3a1e" stroke-width="1.6"/>
        <ellipse cx="32" cy="36" rx="17" ry="18" fill="#b5794a" stroke="#5d3a1e" stroke-width="2"/>
        <ellipse cx="32" cy="43" rx="10" ry="7" fill="#f1d3a8"/>
        <circle cx="26" cy="32" r="4.5" fill="#fff" stroke="#333" stroke-width="1.2"/>
        <circle cx="38" cy="32" r="4.5" fill="#fff" stroke="#333" stroke-width="1.2"/>
        <circle cx="26" cy="32.5" r="2" fill="#111"/><circle cx="38" cy="32.5" r="2" fill="#111"/>
        <ellipse cx="32" cy="40" rx="3" ry="2.2" fill="#4e2a14"/>
        <path d="M28 45 q4 3 8 0" fill="none" stroke="#4e2a14" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="50" cy="14" r="4" fill="#f48fb1"/><circle cx="56" cy="19" r="4" fill="#f48fb1"/>
        <circle cx="52" cy="24" r="4" fill="#f48fb1"/><circle cx="45" cy="22" r="4" fill="#f48fb1"/>
        <circle cx="45" cy="15" r="4" fill="#f48fb1"/><circle cx="50" cy="19" r="3" fill="#fff176"/>
      </svg>`,
    },
  };
  const CHARACTER_IDS = Object.keys(CHARACTERS);
  const PROFILE_STORE_KEY = 'xmasHoopProfile';

  function isValidCharacter(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(CHARACTERS, id);
  }

  function sanitizeNickname(raw, fallback) {
    const clean = String(raw || '').replace(/[<>]/g, '').trim().slice(0, 10);
    return clean || fallback || '';
  }

  function avatarHtml(id) {
    if (!isValidCharacter(id)) return '';
    return `<span class="char-face" title="${CHARACTERS[id].name}">${CHARACTERS[id].svg}</span>`;
  }

  function loadSavedProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_STORE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (typeof saved.nickname === 'string') dom.nicknameInput.value = saved.nickname.slice(0, 10);
        if (isValidCharacter(saved.character)) appState.myCharacter = saved.character;
      }
    } catch (_) {}
  }

  function saveProfile() {
    try {
      localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify({
        nickname: dom.nicknameInput.value.trim().slice(0, 10),
        character: appState.myCharacter,
      }));
    } catch (_) {}
  }

  function buildPickers() {
    ['lobby-char-picker', 'waiting-char-picker'].forEach((id) => {
      const wrap = $(id);
      if (!wrap) return;
      wrap.innerHTML = '';
      CHARACTER_IDS.forEach((cid) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'char-option';
        btn.dataset.char = cid;
        btn.setAttribute('role', 'radio');
        btn.innerHTML = `${avatarHtml(cid)}<span>${CHARACTERS[cid].name}</span>${ENABLE_SKILLS ? `<small class="char-skill">${SKILLS[cid].icon} ${SKILLS[cid].name}</small>` : ''}`;
        btn.addEventListener('click', () => {
          SoundEngine.unlock();
          setMyCharacter(cid);
        });
        wrap.appendChild(btn);
      });
    });
  }

  function setMyCharacter(cid) {
    if (!isValidCharacter(cid)) return;
    appState.myCharacter = cid;
    saveProfile();
    renderProfiles();
    sendProfile();
  }

  function setMyNickname(raw, sourceEl) {
    const value = String(raw || '').slice(0, 10);
    if (sourceEl !== dom.nicknameInput) dom.nicknameInput.value = value;
    if (dom.waitingNicknameInput && sourceEl !== dom.waitingNicknameInput) dom.waitingNicknameInput.value = value;
    const fallback = appState.role === 'guest' ? '플레이어 2' : '플레이어 1';
    appState.myNickname = sanitizeNickname(value, fallback);
    saveProfile();
    renderProfiles();
    sendProfile();
  }

  function sendProfile() {
    if (appState.mode !== 'multi') return;
    sendPeerMessage({ type: 'PROFILE', nickname: appState.myNickname, character: appState.myCharacter });
  }

  function applyOpponentProfile(msg) {
    const nick = sanitizeNickname(msg.nickname, '');
    if (nick) appState.oppNickname = nick;
    if (isValidCharacter(msg.character)) appState.oppCharacter = msg.character;
    renderProfiles();
  }

  // Refresh every place where names/avatars appear
  function renderProfiles() {
    const myChar = appState.myCharacter;
    const oppChar = appState.mode === 'ai' ? null : appState.oppCharacter;
    const oppName = appState.mode === 'ai' ? game.ai.nickname : appState.oppNickname;

    document.querySelectorAll('.char-option').forEach((btn) => {
      const sel = btn.dataset.char === myChar;
      btn.classList.toggle('selected', sel);
      btn.setAttribute('aria-checked', sel ? 'true' : 'false');
    });

    if (dom.waitingMyAvatar) dom.waitingMyAvatar.innerHTML = avatarHtml(myChar);
    if (dom.waitingOppAvatar) dom.waitingOppAvatar.innerHTML = appState.peerConnected ? avatarHtml(appState.oppCharacter) : '';
    dom.waitingMyName.textContent = appState.myNickname;
    if (appState.peerConnected) dom.waitingOppName.textContent = appState.oppNickname;

    if (dom.hudMyAvatar) dom.hudMyAvatar.innerHTML = avatarHtml(myChar);
    if (dom.hudMyName) dom.hudMyName.textContent = appState.myNickname;
    if (dom.hudOppAvatar) dom.hudOppAvatar.innerHTML = avatarHtml(oppChar);
    if (dom.hudOppName) dom.hudOppName.textContent = appState.mode === 'ai' ? 'AI' : (oppName || '상대');

    if (dom.resMyAvatar) dom.resMyAvatar.innerHTML = avatarHtml(myChar);
    if (dom.resOppAvatar) dom.resOppAvatar.innerHTML = avatarHtml(oppChar);

    if (screens.result.classList.contains('active')) {
      dom.resMyName.textContent = appState.myNickname;
      dom.thMyName.textContent = appState.myNickname;
      if (appState.mode === 'multi' && appState.oppFinishData) {
        dom.resOppName.textContent = appState.oppNickname;
        dom.thOppName.textContent = appState.oppNickname;
      }
    }
    updateOppScoreHud();
  }

  function updateOppScoreHud() {
    if (!dom.hudOppScore) return;
    let val;
    if (appState.mode === 'ai') {
      val = String(game.ai.score);
    } else {
      val = appState.oppLiveScoreKnown ? String(appState.oppLiveScore) : '0';
    }
    if (dom.hudOppScore.textContent !== val) {
      dom.hudOppScore.textContent = val;
      if (dom.hudOppPill) {
        dom.hudOppPill.classList.remove('score-bump');
        void dom.hudOppPill.offsetWidth;
        dom.hudOppPill.classList.add('score-bump');
      }
    }
  }

  function sendScoreUpdate() {
    if (appState.mode !== 'multi' || game.ended) return;
    sendPeerMessage({ type: 'SCORE', score: game.score, matchId: appState.currentMatchId });
  }


  // ==================== UTILITIES ====================
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function showToast(message, isError = false, duration = 2600) {
    const el = document.createElement('div');
    el.className = `toast${isError ? ' error' : ''}`;
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, duration);
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
    if (name === 'game') {
      resizeGameCanvas();
    }
    if (dom.toastContainer) dom.toastContainer.classList.toggle('above-controls', name === 'game');
    if (name === 'result') {
      startConfetti();
    } else {
      stopConfetti();
    }
  }

  function generateRoomCode() {
    // 4-digit numeric code (easy to type on mobile, matches spec example 4829)
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  // ==================== SOUND ENGINE (Web Audio API) ====================
  const SoundEngine = (() => {
    let ctx = null;
    let muted = false;

    function ensureContext() {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function unlock() {
      ensureContext();
    }

    function setMuted(val) {
      muted = !!val;
      dom.btnMute.textContent = muted ? '🔇' : '🔊';
    }

    function toggleMute() {
      setMuted(!muted);
    }

    function playTone(freq, duration, type = 'sine', gainVal = 0.18, freqEnd = null, delay = 0) {
      if (muted) return;
      const ac = ensureContext();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    function playNoise(duration, filterFreq = 1200, filterType = 'bandpass', gainVal = 0.16, delay = 0) {
      if (muted) return;
      const ac = ensureContext();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const bufferSize = Math.floor(ac.sampleRate * duration);
      const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ac.createBufferSource();
      noise.buffer = buffer;

      const filter = ac.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.value = 1.4;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);
      noise.stop(now + duration + 0.02);
    }

    return {
      unlock,
      toggleMute,
      isMuted: () => muted,

      whoosh() {
        playNoise(0.16, 900, 'bandpass', 0.18);
        playTone(220, 0.14, 'triangle', 0.11, 480);
      },

      clank() {
        playTone(620, 0.14, 'triangle', 0.18, 410);
        playTone(1180, 0.09, 'sine', 0.1, 880);
      },

      backboard() {
        playTone(155, 0.1, 'triangle', 0.22, 85);
        playNoise(0.06, 400, 'lowpass', 0.12);
      },

      wall() {
        playTone(180, 0.07, 'sine', 0.1, 110);
      },

      swish(isClean, isFever) {
        playNoise(0.22, 2600, 'highpass', 0.15);
        const notes = isClean ? [587.3, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99];
        notes.forEach((n, idx) => {
          playTone(isFever ? n * 1.12 : n, 0.18, 'triangle', 0.15, null, idx * 0.055);
        });
      },

      powerup() {
        const notes = [440, 554.37, 659.25, 880, 1108.73];
        notes.forEach((n, idx) => {
          playTone(n, 0.16, 'square', 0.09, n * 1.05, idx * 0.06);
        });
      },

      fever() {
        const notes = [659.25, 783.99, 987.77, 1318.5, 987.77, 1318.5];
        notes.forEach((n, idx) => {
          playTone(n, 0.14, 'sawtooth', 0.08, null, idx * 0.075);
        });
      },

      countdown(isStart) {
        if (isStart) {
          playTone(880, 0.35, 'triangle', 0.22, 1174.6);
          playTone(1318.5, 0.35, 'sine', 0.15, null, 0.05);
        } else {
          playTone(523.25, 0.16, 'triangle', 0.18);
        }
      },

      buzzer() {
        playTone(150, 0.85, 'sawtooth', 0.18, 138);
        playTone(155, 0.85, 'square', 0.1, 142);
      },

      gimmickEat() {
        // Comical chomp + gulp!
        playNoise(0.08, 700, 'bandpass', 0.2, 0);
        playTone(280, 0.12, 'triangle', 0.18, 120, 0.02);
        playTone(190, 0.18, 'sine', 0.22, 460, 0.16);
        playTone(320, 0.16, 'sine', 0.16, 150, 0.32);
      },

      gimmickRudolph() {
        // Heavy kick "PPUNG!" + flying cartoon whistle
        playTone(140, 0.14, 'sawtooth', 0.28, 45, 0);
        playNoise(0.1, 500, 'lowpass', 0.24, 0);
        playTone(720, 0.32, 'sine', 0.14, 1680, 0.07);
      },

      gimmickClarinet() {
        // Hilarious off-key squeaky clarinet squawk!
        if (muted) return;
        const ac = ensureContext();
        if (!ac) return;
        const now = ac.currentTime;
        const pattern = [
          { t: 0.0, f1: 466, f2: 515, d: 0.22 },
          { t: 0.24, f1: 790, f2: 1180, d: 0.18 }, // squeak crack!
          { t: 0.44, f1: 425, f2: 392, d: 0.28 },
          { t: 0.75, f1: 930, f2: 1340, d: 0.22 }, // horrible high squeak!
        ];
        pattern.forEach((p) => {
          const osc = ac.createOscillator();
          const osc2 = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = 'sawtooth';
          osc2.type = 'square';
          osc.frequency.setValueAtTime(p.f1, now + p.t);
          osc.frequency.linearRampToValueAtTime(p.f2, now + p.t + p.d);
          osc2.frequency.setValueAtTime(p.f1 * 1.035, now + p.t); // dissonant detune
          osc2.frequency.linearRampToValueAtTime(p.f2 * 0.96, now + p.t + p.d);

          gain.gain.setValueAtTime(0.001, now + p.t);
          gain.gain.linearRampToValueAtTime(0.11, now + p.t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + p.t + p.d);

          osc.connect(gain);
          osc2.connect(gain);
          gain.connect(ac.destination);
          osc.start(now + p.t);
          osc2.start(now + p.t);
          osc.stop(now + p.t + p.d + 0.02);
          osc2.stop(now + p.t + p.d + 0.02);
        });
      },
    };
  })();

  // Unlock audio on first user gesture (mobile browser policy)
  ['pointerdown', 'touchstart', 'click'].forEach((evt) => {
    window.addEventListener(evt, () => SoundEngine.unlock(), { once: true, passive: true });
  });

  // ==================== GIMMICK VECTOR RENDERER MODULE ====================
  // Separated rendering module so characters can later be swapped with PNG sprites easily.
  const GimmickRenderer = {
    /**
     * Draw classic grumpy Squidward-inspired head (reused across all 3 gimmicks)
     */
    drawSquidHead(ctx, opts = {}) {
      const {
        mouthOpen = 0,       // 0 = grumpy frown, 0..1 = wide chomp
        cheeksPuffed = 0,    // 0..1 = puffed cheeks (chewing or blowing clarinet)
        cheekTint = null,    // e.g. 'rgba(220, 90, 140, 0.55)'
        rudolphNose = false,
        squint = false,
        happy = false,
        now = 0,
      } = opts;

      const skinMain = '#7ec4b2';
      const skinShade = '#5ba190';
      const outline = '#1b3d35';

      ctx.save();

      // Bulbous upper dome + narrower lower jaw
      ctx.fillStyle = skinMain;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;

      ctx.beginPath();
      ctx.moveTo(-21, 14);
      ctx.bezierCurveTo(-24, 2, -34, -8, -32, -24);
      ctx.bezierCurveTo(-30, -45, -16, -54, 0, -54);
      ctx.bezierCurveTo(16, -54, 30, -45, 32, -24);
      ctx.bezierCurveTo(34, -8, 24, 2, 21, 14);
      ctx.bezierCurveTo(18, 26, -18, 26, -21, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle teal shading spots on big forehead
      ctx.fillStyle = skinShade;
      ctx.beginPath();
      ctx.ellipse(-12, -39, 5, 3.2, -0.3, 0, Math.PI * 2);
      ctx.ellipse(9, -43, 6.2, 3.5, 0.2, 0, Math.PI * 2);
      ctx.ellipse(17, -33, 3.5, 2.5, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Puffed cheeks (for chewing burgers or blowing clarinet!)
      if (cheeksPuffed > 0.05) {
        const puffR = 11 + cheeksPuffed * 8;
        ctx.fillStyle = skinMain;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.2;
        [-17, 17].forEach((cx) => {
          ctx.beginPath();
          ctx.arc(cx, 12, puffR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (cheekTint) {
            ctx.fillStyle = cheekTint;
            ctx.beginPath();
            ctx.arc(cx, 12, puffR * 0.72, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = skinMain;
          }
        });
      }

      // Eyes (Yellow sclera + heavy unimpressed eyelids)
      if (squint) {
        // Tightly squinted eyes > <
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-19, -18);
        ctx.lineTo(-7, -12);
        ctx.lineTo(-19, -6);
        ctx.moveTo(19, -18);
        ctx.lineTo(7, -12);
        ctx.lineTo(19, -6);
        ctx.stroke();
      } else {
        [-10, 10].forEach((ex) => {
          // Sclera
          ctx.fillStyle = '#f8f2b8';
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(ex, -14, 9.5, 11.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Dark rectangular pupil
          ctx.fillStyle = '#5c1d1d';
          ctx.fillRect(ex - 2.3, -15, 4.6, 6.2);

          // Heavy half-closed grumpy eyelid
          ctx.fillStyle = skinShade;
          ctx.beginPath();
          ctx.ellipse(ex, -19, 10, 6.5, 0, Math.PI, Math.PI * 2);
          ctx.lineTo(ex + 10, -15);
          ctx.lineTo(ex - 10, -15);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });

        // Grumpy unibrow wrinkle line
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-21, -24);
        ctx.quadraticCurveTo(0, happy ? -29 : -20, 21, -24);
        ctx.stroke();
      }

      // Mouth
      if (mouthOpen > 0.08) {
        const openH = 10 + mouthOpen * 26;
        const openW = 14 + mouthOpen * 11;
        ctx.fillStyle = '#5c1022';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, 16 + mouthOpen * 4, openW, openH * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Tongue
        ctx.fillStyle = '#e56b84';
        ctx.beginPath();
        ctx.ellipse(0, 21 + mouthOpen * 6, openW * 0.65, openH * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (cheeksPuffed <= 0.1) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (happy) {
          ctx.moveTo(-12, 13);
          ctx.quadraticCurveTo(0, 22, 12, 13);
        } else {
          // Signature wide grumpy frown
          ctx.moveTo(-16, 17);
          ctx.quadraticCurveTo(0, 10, 16, 17);
        }
        ctx.stroke();
      }

      // Iconic Big Bulbous Droopy Nose (or glowing Red Rudolph Nose!)
      if (rudolphNose) {
        const pulse = 0.78 + 0.22 * Math.sin(now * 0.015);
        const glow = ctx.createRadialGradient(0, 4, 3, 0, 4, 28);
        glow.addColorStop(0, `rgba(255, 45, 45, ${0.85 * pulse})`);
        glow.addColorStop(1, 'rgba(255, 45, 45, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 4, 28, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e52521';
        ctx.strokeStyle = '#6b0a0a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-5, -8);
        ctx.bezierCurveTo(-15, -2, -16, 15, 0, 17);
        ctx.bezierCurveTo(16, 15, 15, -2, 5, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glossy specular highlight on Rudolph nose
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.ellipse(-4, 0, 4.2, 2.6, -0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = skinMain;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-4, -9);
        ctx.bezierCurveTo(-12, -1, -13, 14, 0, 16);
        ctx.bezierCurveTo(13, 14, 12, -1, 4, -9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    },

    /**
     * Draw a fluffy Christmas Santa Hat
     */
    drawSantaHat(ctx, x, y, scale = 1, tilt = 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.scale(scale, scale);

      // Red cone bent sideways
      ctx.fillStyle = '#d92626';
      ctx.strokeStyle = '#5c0b0b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.quadraticCurveTo(-8, -42, 34, -22);
      ctx.quadraticCurveTo(42, -10, 44, 4);
      ctx.quadraticCurveTo(22, -4, 26, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // White fluffy trim
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#b0bec5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-34, -6, 68, 16, 8);
      ctx.fill();
      ctx.stroke();

      // Pom-pom
      ctx.beginPath();
      ctx.arc(44, 6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    },

    /**
     * Draw a juicy cartoon Burger (transformed basketball!)
     */
    drawBurger(ctx, x, y, scale = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      // Bottom bun
      ctx.fillStyle = '#e09b44';
      ctx.strokeStyle = '#5d340d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-20, 6, 40, 10, 5);
      ctx.fill();
      ctx.stroke();

      // Beef patty
      ctx.fillStyle = '#6d361c';
      ctx.beginPath();
      ctx.roundRect(-22, -1, 44, 9, 4);
      ctx.fill();
      ctx.stroke();

      // Cheese slice
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.moveTo(-21, -2);
      ctx.lineTo(21, -2);
      ctx.lineTo(15, 5);
      ctx.lineTo(0, 1);
      ctx.lineTo(-14, 5);
      ctx.closePath();
      ctx.fill();

      // Green wavy lettuce
      ctx.fillStyle = '#4caf50';
      ctx.beginPath();
      ctx.roundRect(-23, -7, 46, 6, 3);
      ctx.fill();

      // Top sesame bun
      ctx.fillStyle = '#f2ae52';
      ctx.beginPath();
      ctx.arc(0, -6, 20, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sesame seeds
      ctx.fillStyle = '#fff8dc';
      [[-8, -16], [0, -19], [9, -15], [-3, -12], [6, -11]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2, 1.1, 0.3, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    },

    /**
     * GIMMICK 1: 산타 징징이 먹방 블로킹 (Santa Squidward Mukbang Blocking)
     */
    drawSantaEat(ctx, state, hoopX, hoopY, now) {
      const { elapsed, duration, eatAnimTimer, eatenCount, burgerStartX, burgerStartY } = state;

      // Smooth enter (0..0.28s) and belly-pat exit (duration-0.55..duration)
      let yOffset = 0;
      let isExiting = false;
      if (elapsed < 0.28) {
        const t = elapsed / 0.28;
        yOffset = (1 - Math.sin(t * Math.PI * 0.5)) * 130;
      } else if (elapsed > duration - 0.55) {
        isExiting = true;
        const t = (elapsed - (duration - 0.55)) / 0.55;
        yOffset = t * t * 140;
      }

      const cx = hoopX;
      const cy = hoopY + 4 + yOffset + Math.sin(now * 0.008) * 3;

      // Eating sub-states:
      // eatAnimTimer counts down from 0.95 -> 0
      // 0.95..0.55: ball morphs into burger & flies into giant wide open mouth!
      // 0.55..0.0: cheeks puff & chew!
      let mouthOpen = 0;
      let cheeksPuffed = 0;
      let burgerProgress = -1;

      if (eatAnimTimer > 0.55) {
        const p = (0.95 - eatAnimTimer) / 0.4; // 0 -> 1
        mouthOpen = Math.sin(p * Math.PI * 0.85);
        burgerProgress = p;
      } else if (eatAnimTimer > 0) {
        const chewWave = Math.abs(Math.sin(now * 0.032));
        cheeksPuffed = 0.55 + chewWave * 0.45;
      }

      ctx.save();
      ctx.translate(cx, cy);

      // Subtle festive blocking aura behind Santa Squidward
      ctx.fillStyle = 'rgba(229, 57, 53, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 62, 54, 0, 0, Math.PI * 2);
      ctx.fill();

      // Santa Coat Body (belly inflates when eatenCount > 0!)
      const bellyScale = 1 + Math.min(eatenCount, 3) * 0.14;
      ctx.fillStyle = '#d32f2f';
      ctx.strokeStyle = '#5c0b0b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 44, 34 * bellyScale, 32 * bellyScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // White vertical coat trim
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, 18, 12, 52);

      // Black Santa belt + gold buckle
      ctx.fillStyle = '#222';
      ctx.fillRect(-33 * bellyScale, 44, 66 * bellyScale, 11);
      ctx.fillStyle = '#ffd54f';
      ctx.strokeStyle = '#795548';
      ctx.lineWidth = 2;
      ctx.fillRect(-9, 42, 18, 15);
      ctx.strokeRect(-9, 42, 18, 15);

      // Arms (guarding, feeding burger, or patting belly on exit!)
      ctx.strokeStyle = '#1b3d35';
      ctx.fillStyle = '#7ec4b2';
      ctx.lineWidth = 2.4;
      if (isExiting) {
        // Patting full belly!
        const pat = Math.sin(now * 0.025) * 6;
        ctx.beginPath();
        ctx.ellipse(-18, 46 + pat, 11, 8, 0.4, 0, Math.PI * 2);
        ctx.ellipse(18, 46 - pat, 11, 8, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (burgerProgress >= 0) {
        // Reaching up toward mouth
        ctx.beginPath();
        ctx.ellipse(-28, 18, 10, 9, -0.3, 0, Math.PI * 2);
        ctx.ellipse(28, 18, 10, 9, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Wide blocking arms ready to catch balls!
        const wave = Math.sin(now * 0.012) * 5;
        ctx.beginPath();
        ctx.moveTo(-28, 28);
        ctx.quadraticCurveTo(-56, 10 + wave, -52, -8 + wave);
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#d32f2f';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(28, 28);
        ctx.quadraticCurveTo(56, 10 - wave, 52, -8 - wave);
        ctx.stroke();

        // Hands
        ctx.fillStyle = '#7ec4b2';
        ctx.strokeStyle = '#1b3d35';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(-52, -10 + wave, 10, 0, Math.PI * 2);
        ctx.arc(52, -10 - wave, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Head
      ctx.save();
      ctx.translate(0, -10);
      this.drawSquidHead(ctx, {
        mouthOpen,
        cheeksPuffed,
        happy: isExiting,
        now,
      });
      // Santa Hat perched on top of bulbous head
      this.drawSantaHat(ctx, 2, -52, 0.92, -0.06 + Math.sin(now * 0.01) * 0.04);
      ctx.restore();

      // Burger flying into wide-open mouth!
      if (burgerProgress >= 0) {
        const bx = lerp(burgerStartX - cx, 0, burgerProgress);
        const by = lerp(burgerStartY - cy, 10, burgerProgress);
        const bScale = 1.15 - burgerProgress * 0.6;
        this.drawBurger(ctx, bx, by, Math.max(0.3, bScale));
      }

      // Comic bubbles (positioned clearly above the Santa hat!)
      if (eatAnimTimer > 0.55) {
        this.drawComicTag(ctx, 0, -102, '🍔 햄버거 변신!', '#ffd54f', '#b71c1c');
      } else if (eatAnimTimer > 0) {
        this.drawComicTag(ctx, 0, -102, '😋 꿀꺽! 냠냠!', '#fff59d', '#1b5e20');
      } else if (isExiting) {
        this.drawComicTag(ctx, 0, -102, '💨 꺼억~ 배부르다', '#e1f5fe', '#01579b');
      }

      ctx.restore();
    },

    /**
     * GIMMICK 2: 징징이 루돌프 발차기 (Squidward Rudolph Kick)
     */
    drawRudolphKick(ctx, state, now) {
      const { x, y, dir, kickTimer } = state;
      const gallop = Math.sin(now * 0.022) * 5;
      const legSwing = Math.sin(now * 0.028) * 14;
      const isKicking = kickTimer > 0;

      ctx.save();
      ctx.translate(x, y + gallop);
      ctx.scale(dir, 1);

      // Reindeer body
      ctx.fillStyle = '#8d5b3c';
      ctx.strokeStyle = '#3e2414';
      ctx.lineWidth = 2.6;

      // Back & front hooves/legs
      const drawLeg = (lx, ly, angle, kickBoost = false) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(angle);
        ctx.fillStyle = '#7a4b2e';
        ctx.beginPath();
        ctx.roundRect(-6, 0, 12, kickBoost ? 36 : 26, 5);
        ctx.fill();
        ctx.stroke();
        // Hoof
        ctx.fillStyle = '#261810';
        ctx.beginPath();
        ctx.roundRect(-7, kickBoost ? 30 : 21, 14, 9, 3);
        ctx.fill();
        ctx.restore();
      };

      // Back leg
      drawLeg(-22, 16, (-legSwing * 0.03), false);
      // Front kicking leg!
      if (isKicking) {
        drawLeg(22, 8, -1.25, true);
        // Kick speed arcs!
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(36, 4, 24, -0.8, 0.7);
        ctx.stroke();
        ctx.strokeStyle = '#ff5252';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(44, 4, 30, -0.7, 0.6);
        ctx.stroke();
      } else {
        drawLeg(18, 16, (legSwing * 0.03), false);
      }

      // Main torso
      ctx.fillStyle = '#8d5b3c';
      ctx.beginPath();
      ctx.ellipse(-4, 12, 34, 20, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fluffy tail
      ctx.fillStyle = '#f5e6d3';
      ctx.beginPath();
      ctx.arc(-38, 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Red festive Christmas collar + gold bell
      ctx.strokeStyle = '#d32f2f';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(12, -2);
      ctx.lineTo(24, 18);
      ctx.stroke();
      ctx.fillStyle = '#ffd54f';
      ctx.strokeStyle = '#795548';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(24, 21, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Squidward-Rudolph Head positioned forward
      ctx.save();
      ctx.translate(22, -16);
      ctx.scale(0.84, 0.84);

      // Branching Reindeer Antlers behind head!
      ctx.strokeStyle = '#4e2e18';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(side * 12, -46);
        ctx.lineTo(side * 28, -80);
        ctx.moveTo(side * 20, -63);
        ctx.lineTo(side * 10, -76);
        ctx.moveTo(side * 24, -71);
        ctx.lineTo(side * 38, -72);
        ctx.stroke();

        // Tiny glowing holiday bulb hanging on antler!
        ctx.fillStyle = side < 0 ? '#ffd740' : '#69f0ae';
        ctx.beginPath();
        ctx.arc(side * 36, -69, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });

      this.drawSquidHead(ctx, {
        rudolphNose: true,
        now,
      });
      ctx.restore();

      ctx.restore();

      // Impact starburst & "뻥!" text (unflipped so text reads cleanly!)
      if (isKicking) {
        ctx.save();
        ctx.translate(x + dir * 48, y - 18);
        this.drawStarburst(ctx, 0, 0, 32, '#ffeb3b', '#e53935');
        ctx.font = "900 24px 'Jua', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#3e0707';
        ctx.lineWidth = 5;
        ctx.strokeText('뻥!', 0, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('뻥!', 0, 1);
        ctx.restore();
      }
    },

    /**
     * GIMMICK 3: 클라리넷 삑사리 음파 (Clarinet Squeak Shockwave)
     */
    drawClarinetWave(ctx, state, hoopX, hoopY, now) {
      const { elapsed, duration, side, notes } = state;

      // Slide in from left or right edge
      let slide = 1;
      if (elapsed < 0.3) slide = elapsed / 0.3;
      else if (elapsed > duration - 0.35) slide = (duration - elapsed) / 0.35;
      slide = clamp(slide, 0, 1);

      const baseX = side < 0 ? lerp(-70, 44, slide) : lerp(WORLD_W + 70, WORLD_W - 44, slide);
      const baseY = 390 + Math.sin(now * 0.015) * 6;
      const shake = Math.sin(now * 0.06) * 2.5;

      // Draw sour dissonant soundwaves traveling from clarinet bell to hoop
      const bellX = baseX + (side < 0 ? 52 : -52);
      const bellY = baseY - 22;

      for (let i = 0; i < 4; i++) {
        const p = ((elapsed * 1.45 + i * 0.25) % 1);
        const wx = lerp(bellX, hoopX, p);
        const wy = lerp(bellY, hoopY, p);
        const radius = 14 + p * 44;
        const alpha = (1 - p) * 0.72 * slide;

        ctx.save();
        ctx.translate(wx, wy);
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(178, 255, 89, ${alpha})`
          : `rgba(224, 64, 251, ${alpha})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        // Jagged sour ring
        const spikes = 16;
        for (let k = 0; k <= spikes; k++) {
          const ang = (k / spikes) * Math.PI * 2 + now * 0.008;
          const r = radius + (k % 2 === 0 ? 5 : -4);
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Draw crooked wobbling musical notes flying toward hoop
      notes.forEach((n) => {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate(n.rot + Math.sin(now * 0.02 + n.phase) * 0.45);
        ctx.font = `900 ${n.size}px 'Jua', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = clamp(n.life, 0, 1);
        ctx.strokeStyle = '#1b0b2e';
        ctx.lineWidth = 3.5;
        ctx.strokeText(n.char, 0, 0);
        ctx.fillStyle = n.color;
        ctx.fillText(n.char, 0, 0);
        ctx.restore();
      });

      // Dizzy vibration arcs around the shaking hoop
      ctx.save();
      ctx.translate(hoopX, hoopY);
      ctx.strokeStyle = `rgba(224, 64, 251, ${0.55 * slide})`;
      ctx.lineWidth = 2.6;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.arc(dir * 62, -16, 18, dir < 0 ? 2.3 : -0.8, dir < 0 ? 3.9 : 0.8);
        ctx.stroke();
      });
      ctx.restore();

      // Draw Squidward playing the clarinet with puffed purple cheeks!
      ctx.save();
      ctx.translate(baseX + shake, baseY);
      if (side > 0) ctx.scale(-1, 1);

      // Neck connecting head to festive sweater
      ctx.fillStyle = '#7ec4b2';
      ctx.strokeStyle = '#1b3d35';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-7, 8, 14, 18);
      ctx.strokeRect(-7, 8, 14, 18);

      // Festive sweater torso with red collar & gold stripe
      ctx.fillStyle = '#2e7d32';
      ctx.strokeStyle = '#143817';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-24, 22, 48, 54, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d32f2f';
      ctx.beginPath();
      ctx.roundRect(-18, 20, 36, 9, 4);
      ctx.fill();
      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(-22, 44, 44, 6);

      // Head blowing hard!
      ctx.save();
      ctx.translate(0, -8);
      ctx.scale(0.86, 0.86);
      this.drawSquidHead(ctx, {
        cheeksPuffed: 0.95,
        cheekTint: 'rgba(213, 0, 249, 0.35)',
        squint: true,
        now,
      });
      this.drawSantaHat(ctx, -4, -50, 0.82, -0.18);
      ctx.restore();

      // Clarinet instrument angled up toward the hoop!
      ctx.save();
      ctx.translate(12, 8);
      ctx.rotate(-0.52 + Math.sin(now * 0.04) * 0.05);
      // Black body
      ctx.fillStyle = '#1a1a1f';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(0, -4.5, 58, 9, 3);
      ctx.fill();
      ctx.stroke();
      // Flared bell
      ctx.beginPath();
      ctx.moveTo(54, -5);
      ctx.lineTo(68, -12);
      ctx.lineTo(68, 12);
      ctx.lineTo(54, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Silver keys
      ctx.fillStyle = '#cfd8dc';
      [14, 23, 32, 41, 49].forEach((kx) => {
        ctx.beginPath();
        ctx.arc(kx, -2, 2.3, 0, Math.PI * 2);
        ctx.fill();
      });
      // Hands holding clarinet
      ctx.fillStyle = '#7ec4b2';
      ctx.strokeStyle = '#1b3d35';
      ctx.beginPath();
      ctx.arc(18, 5, 6.5, 0, Math.PI * 2);
      ctx.arc(38, 5, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Comic screech label near player
      if (slide > 0.7) {
        const label = Math.floor(elapsed * 2) % 2 === 0 ? '삐익~!! 🎶' : '삑사리!! 😵';
        this.drawComicTag(ctx, baseX + (side < 0 ? 20 : -20), baseY - 72, label, '#e040fb', '#2a0845');
      }
    },

    drawComicTag(ctx, x, y, text, bg, fg) {
      ctx.save();
      ctx.font = "900 14px 'Jua', sans-serif";
      const w = ctx.measureText(text).width + 18;
      ctx.fillStyle = bg;
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 13, w, 26, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 1);
      ctx.restore();
    },

    drawStarburst(ctx, x, y, r, fill, stroke) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const spikes = 10;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? r : r * 0.52;
        const a = (i / (spikes * 2)) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    },
  };

  // ==================== APP & MULTIPLAYER STATE ====================
  const appState = {
    mode: 'ai',       // 'ai' | 'multi'
    role: 'host',     // 'host' | 'guest'
    roomCode: '',
    myNickname: '플레이어 1',
    oppNickname: '플레이어 2',
    myCharacter: 'spongebob',
    oppCharacter: null,
    oppLiveScore: 0,
    oppLiveScoreKnown: false,
    currentMatchId: null,
    lastStartedMatchId: null,
    pendingStart: null,
    startSeq: 0,
    returnToWaiting: false,
    peer: null,
    conn: null,
    peerConnected: false,
    myReady: false,
    oppReady: false,
    myRematch: false,
    oppRematch: false,
    myFinishData: null,
    oppFinishData: null,
    finishWaitTimer: null,
    countdownRaf: null,
  };

  // ==================== GAME SIMULATION STATE ====================
  const game = {
    running: false,
    ended: false,
    timeLeft: MATCH_DURATION,
    matchEndAt: 0,
    timerGuardInterval: null,
    feverActive: false,

    // Scores & Stats
    score: 0,
    streak: 0,
    maxCombo: 0,
    attackGauge: 0,
    made: 0,
    attempts: 0,
    attacksSent: 0,
    hasShotOnce: false,

    // Items
    heldItem: null,
    mirrorArmed: false,
    bigRimTimer: 0,
    immuneTimer: 0,
    itemsUsed: 0,
    pendingSteal: null,
    appliedSteals: null,
    stealSeq: 0,

    // Character skills
    skillUsed: false,
    rapidTimer: 0,
    bonusPointTimer: 0,
    reverseAimTimer: 0,
    rockTimer: 0,
    skillBannerTimer: null,

    // Hoop dynamic state
    hoopX: HOOP_BASE_X,
    hoopY: HOOP_BASE_Y,
    feverPhase: 0,
    rimShake: 0,
    bbFlash: 0,

    // Net spring animation
    netSwayX: 0,
    netVelX: 0,
    netStretchY: 0,
    netVelY: 0,

    // Ball launcher & active balls
    readyBall: true,
    respawnTimer: 0,
    readyBallScale: 1,
    balls: [],

    // Slingshot input
    dragging: false,
    dragPointerId: null,
    dragStartX: 0,
    dragStartY: 0,
    dragCurrX: 0,
    dragCurrY: 0,

    // Visual effects
    snowflakes: [],
    particles: [],
    popups: [],

    // Gimmicks & Queue
    activeGimmick: null,
    gimmickQueue: [],
    warningTimer: null,
    attackBannerTimer: null,

    // VS AI Opponent Simulation State
    ai: {
      nickname: '컴퓨터 AI 🤖',
      score: 0,
      made: 0,
      attempts: 0,
      streak: 0,
      maxCombo: 0,
      attacksSent: 0,
      shotTimer: 0,
      attackTimer: 0,
      disruptedTimer: 0,
    },

    lastFrameTs: 0,
    rafId: null,
  };

  // ==================== CANVAS VIEWPORT MAPPING ====================
  let canvasScale = 1;
  let canvasOffsetX = 0;
  let canvasOffsetY = 0;
  let gameCtx = null;

  function resizeGameCanvas() {
    const canvas = dom.gameCanvas;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    gameCtx = canvas.getContext('2d');

    // Fit WORLD_W x WORLD_H cleanly inside viewport while filling background seamlessly
    const sx = rect.width / WORLD_W;
    const sy = rect.height / WORLD_H;
    canvasScale = Math.min(sx, sy);
    canvasOffsetX = (rect.width - WORLD_W * canvasScale) / 2;
    canvasOffsetY = (rect.height - WORLD_H * canvasScale) / 2;
  }

  function clientToWorld(clientX, clientY) {
    const rect = dom.gameCanvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      x: (lx - canvasOffsetX) / canvasScale,
      y: (ly - canvasOffsetY) / canvasScale,
    };
  }

  window.addEventListener('resize', () => {
    resizeGameCanvas();
    resizeBgSnow();
  });

  // ==================== AMBIENT BACKGROUND SNOW (Lobby/Waiting/Result) ====================
  const bgSnow = { flakes: [], ctx: null, w: 0, h: 0 };

  function resizeBgSnow() {
    const c = dom.bgSnowCanvas;
    const rect = c.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    c.width = rect.width;
    c.height = rect.height;
    bgSnow.w = rect.width;
    bgSnow.h = rect.height;
    bgSnow.ctx = c.getContext('2d');
    if (bgSnow.flakes.length === 0) {
      for (let i = 0; i < 42; i++) {
        bgSnow.flakes.push({
          x: Math.random() * rect.width,
          y: Math.random() * rect.height,
          r: 1.5 + Math.random() * 2.6,
          vy: 18 + Math.random() * 28,
          vx: (Math.random() - 0.5) * 14,
          a: 0.35 + Math.random() * 0.55,
        });
      }
    }
  }

  function tickBgSnow() {
    if (bgSnow.ctx && !screens.game.classList.contains('active')) {
      const { ctx, w, h, flakes } = bgSnow;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (const f of flakes) {
        f.y += f.vy * 0.016;
        f.x += f.vx * 0.016;
        if (f.y > h + 6) {
          f.y = -6;
          f.x = Math.random() * w;
        }
        if (f.x < -6) f.x = w + 6;
        if (f.x > w + 6) f.x = -6;
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(tickBgSnow);
  }

  // ==================== RESULT CONFETTI ====================
  const confetti = { raf: null, pieces: [] };

  function startConfetti() {
    stopConfetti();
    const c = dom.confettiCanvas;
    const rect = c.getBoundingClientRect();
    c.width = rect.width || 390;
    c.height = rect.height || 760;
    const ctx = c.getContext('2d');
    const colors = ['#ffd54f', '#ff5252', '#69f0ae', '#40c4ff', '#ffffff', '#ffab40'];
    confetti.pieces = [];
    for (let i = 0; i < 65; i++) {
      confetti.pieces.push({
        x: Math.random() * c.width,
        y: Math.random() * -c.height,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 6,
        vy: 70 + Math.random() * 110,
        vx: (Math.random() - 0.5) * 55,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        color: colors[i % colors.length],
      });
    }
    let prev = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      ctx.clearRect(0, 0, c.width, c.height);
      for (const p of confetti.pieces) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.y > c.height + 16) {
          p.y = -16;
          p.x = Math.random() * c.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      confetti.raf = requestAnimationFrame(loop);
    };
    confetti.raf = requestAnimationFrame(loop);
  }

  function stopConfetti() {
    if (confetti.raf) {
      cancelAnimationFrame(confetti.raf);
      confetti.raf = null;
    }
  }

  // ==================== HUD & BANNERS ====================
  function updateHud() {
    dom.hudTimer.textContent = `${Math.max(0, game.timeLeft).toFixed(1)}s`;
    dom.hudTimerBox.classList.toggle('urgent', game.timeLeft <= 10.0 && game.timeLeft > 0);
    dom.hudScore.textContent = String(game.score);
    updateOppScoreHud();
    dom.hudComboBadge.textContent = `${game.streak}연속`;

    const slots = dom.attackGauge.querySelectorAll('.gauge-slot');
    slots.forEach((slot, i) => {
      slot.classList.toggle('filled', i < game.attackGauge);
    });

    dom.feverBanner.classList.toggle('hidden', !game.feverActive);

    const qLen = game.gimmickQueue.length;
    dom.gimmickQueueBadge.classList.toggle('hidden', qLen === 0);
    dom.gimmickQueueCount.textContent = String(qLen);
  }

  function showWarningBanner(gimmickType) {
    const info = GIMMICK_INFO[gimmickType];
    if (!info) return;
    dom.warningBannerIcon.textContent = info.bannerIcon;
    dom.warningBannerText.textContent = info.bannerText;
    dom.warningBanner.classList.remove('hidden');
    clearTimeout(game.warningTimer);
    game.warningTimer = setTimeout(() => {
      dom.warningBanner.classList.add('hidden');
    }, 1250);
  }

  function flashAttackSent(gimmickType) {
    const info = GIMMICK_INFO[gimmickType];
    dom.attackSentBanner.textContent = `🚀 5연속 골! ${info ? info.name : '방해'} 발사!`;
    dom.attackSentBanner.classList.remove('hidden');
    dom.attackGauge.classList.add('burst');
    clearTimeout(game.attackBannerTimer);
    game.attackBannerTimer = setTimeout(() => {
      dom.attackSentBanner.classList.add('hidden');
      dom.attackGauge.classList.remove('burst');
    }, 1300);
  }

  // ==================== GIMMICK MANAGEMENT (QUEUE) ====================
  function enqueueGimmick(type) {
    if (!GIMMICK_INFO[type]) return;
    if (!game.running && !game.ended) return;
    if (game.ended) return;

    if (!game.activeGimmick) {
      activateGimmick(type);
    } else {
      game.gimmickQueue.push(type);
      updateHud();
    }
  }

  function activateGimmick(type) {
    const info = GIMMICK_INFO[type];
    showWarningBanner(type);

    if (type === 'eat') {
      game.activeGimmick = {
        type: 'eat',
        elapsed: 0,
        duration: info.duration,
        eatAnimTimer: 0,
        eatenCount: 0,
        burgerStartX: game.hoopX,
        burgerStartY: game.hoopY,
      };
    } else if (type === 'rudolph') {
      const startLeft = Math.random() < 0.5;
      game.activeGimmick = {
        type: 'rudolph',
        elapsed: 0,
        duration: info.duration,
        dir: startLeft ? 1 : -1,
        x: startLeft ? -55 : WORLD_W + 55,
        y: HOOP_BASE_Y + 26,
        speed: 225,
        kickTimer: 0,
      };
    } else if (type === 'clarinet') {
      game.activeGimmick = {
        type: 'clarinet',
        elapsed: 0,
        duration: info.duration,
        side: Math.random() < 0.5 ? -1 : 1,
        noteSpawnTimer: 0,
        soundTimer: 0,
        notes: [],
      };
      SoundEngine.gimmickClarinet();
    }
    updateHud();
  }

  function updateGimmick(dt) {
    const g = game.activeGimmick;
    if (!g) {
      if (game.gimmickQueue.length > 0) {
        const next = game.gimmickQueue.shift();
        activateGimmick(next);
      }
      return;
    }

    g.elapsed += dt;

    if (g.type === 'eat') {
      if (g.eatAnimTimer > 0) {
        g.eatAnimTimer = Math.max(0, g.eatAnimTimer - dt);
      }
    } else if (g.type === 'rudolph') {
      if (g.kickTimer > 0) {
        g.kickTimer = Math.max(0, g.kickTimer - dt);
      }
      g.x += g.dir * g.speed * dt;
      // Bounce back and forth across court during 4s so he crosses hoop 1.5~2 times
      if (g.dir > 0 && g.x > WORLD_W - 28 && g.elapsed < g.duration - 0.7) {
        g.dir = -1;
      } else if (g.dir < 0 && g.x < 28 && g.elapsed < g.duration - 0.7) {
        g.dir = 1;
      }
      g.y = game.hoopY + 24 + Math.sin(g.elapsed * 5.5) * 8;
    } else if (g.type === 'clarinet') {
      g.soundTimer += dt;
      if (g.soundTimer >= 1.55 && g.elapsed < g.duration - 0.6) {
        g.soundTimer = 0;
        SoundEngine.gimmickClarinet();
      }
      g.noteSpawnTimer += dt;
      if (g.noteSpawnTimer >= 0.19) {
        g.noteSpawnTimer = 0;
        const startX = g.side < 0 ? 94 : WORLD_W - 94;
        const startY = 368;
        const chars = ['♪', '♫', '♯', '♭', '𝄞'];
        const colors = ['#b2ff59', '#e040fb', '#ffeb3b', '#ff6e40', '#40c4ff'];
        g.notes.push({
          x: startX,
          y: startY,
          vx: (game.hoopX - startX) * 1.15 + (Math.random() - 0.5) * 60,
          vy: (game.hoopY - startY) * 1.15 + (Math.random() - 0.5) * 55,
          char: chars[Math.floor(Math.random() * chars.length)],
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 18 + Math.random() * 10,
          rot: (Math.random() - 0.5) * 0.8,
          phase: Math.random() * Math.PI * 2,
          life: 1.0,
        });
      }
      for (let i = g.notes.length - 1; i >= 0; i--) {
        const n = g.notes[i];
        n.x += n.vx * dt;
        n.y += n.vy * dt;
        n.life -= dt * 0.9;
        if (n.life <= 0) g.notes.splice(i, 1);
      }
    }

    if (g.elapsed >= g.duration) {
      game.activeGimmick = null;
      if (game.gimmickQueue.length > 0) {
        const next = game.gimmickQueue.shift();
        activateGimmick(next);
      }
      updateHud();
    }
  }

  // ==================== PARTICLES & POPUPS ====================
  function spawnBurst(x, y, count, colors, speedMin = 60, speedMax = 210) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      game.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 50,
        r: 2.5 + Math.random() * 3.8,
        color: colors[i % colors.length],
        life: 0.65 + Math.random() * 0.45,
        maxLife: 1.0,
      });
    }
  }

  function addPopup(x, y, text, color = '#ffd54f', size = 26) {
    game.popups.push({
      x,
      y,
      text,
      color,
      size,
      vy: -72,
      life: 1.05,
      maxLife: 1.05,
    });
  }

  // ==================== GAME INITIALIZATION & LOOP ====================
  function initGameSnow() {
    game.snowflakes = [];
    for (let i = 0; i < 45; i++) {
      game.snowflakes.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        r: 1.4 + Math.random() * 2.4,
        vy: 22 + Math.random() * 34,
        vx: (Math.random() - 0.5) * 18,
        a: 0.3 + Math.random() * 0.55,
      });
    }
  }

  function resetGameState() {
    game.running = false;
    game.ended = false;
    game.timeLeft = MATCH_DURATION;
    game.matchEndAt = 0;
    clearInterval(game.timerGuardInterval);
    game.timerGuardInterval = null;
    game.feverActive = false;

    game.score = 0;
    appState.oppLiveScore = 0;
    appState.oppLiveScoreKnown = false;
    game.streak = 0;
    game.maxCombo = 0;
    game.attackGauge = 0;
    game.made = 0;
    game.attempts = 0;
    game.attacksSent = 0;
    game.hasShotOnce = false;
    clearPendingSteal();
    game.heldItem = null;
    game.mirrorArmed = false;
    game.bigRimTimer = 0;
    game.immuneTimer = 0;
    game.itemsUsed = 0;
    game.appliedSteals = new Set();
    game.skillUsed = false;
    game.rapidTimer = 0;
    game.bonusPointTimer = 0;
    game.reverseAimTimer = 0;
    game.rockTimer = 0;
    clearTimeout(game.skillBannerTimer);
    if (dom.skillBanner) dom.skillBanner.classList.add('hidden');
    updateSkillUI();
    updateItemUI();

    game.hoopX = HOOP_BASE_X;
    game.hoopY = HOOP_BASE_Y;
    game.feverPhase = 0;
    game.rimShake = 0;
    game.bbFlash = 0;

    game.netSwayX = 0;
    game.netVelX = 0;
    game.netStretchY = 0;
    game.netVelY = 0;

    game.readyBall = true;
    game.respawnTimer = 0;
    game.readyBallScale = 1;
    game.balls = [];
    game.dragging = false;
    game.dragPointerId = null;

    game.particles = [];
    game.popups = [];
    game.activeGimmick = null;
    game.gimmickQueue = [];

    clearTimeout(game.warningTimer);
    clearTimeout(game.attackBannerTimer);
    dom.warningBanner.classList.add('hidden');
    dom.attackSentBanner.classList.add('hidden');
    dom.finishWaitOverlay.classList.add('hidden');
    dom.disconnectOverlay.classList.add('hidden');
    dom.dragHint.classList.remove('hidden');

    const isAi = appState.mode === 'ai';
    dom.practiceToolbar.classList.toggle('hidden', !isAi);
    dom.hudModeTag.textContent = isAi ? 'VS AI' : '1:1 대결';

    // Reset AI opponent simulation state
    game.ai = {
      nickname: '컴퓨터 AI 🤖',
      score: 0,
      made: 0,
      attempts: 0,
      streak: 0,
      maxCombo: 0,
      attacksSent: 0,
      shotTimer: 1.7 + Math.random() * 1.3,
      attackTimer: 13.5 + Math.random() * 3.0, // ~15s interval
      disruptedTimer: 0,
    };

    initGameSnow();
    updateHud();
  }

  function startGameLoop() {
    if (game.rafId) cancelAnimationFrame(game.rafId);
    game.lastFrameTs = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - game.lastFrameTs) / 1000));
      game.lastFrameTs = now;
      updateGame(dt, now);
      renderGame(now);
      game.rafId = requestAnimationFrame(tick);
    };
    game.rafId = requestAnimationFrame(tick);
  }

  function activateMatchClock(durationSec = MATCH_DURATION) {
    game.timeLeft = durationSec;
    game.matchEndAt = Date.now() + durationSec * 1000;
    game.running = true;
    clearInterval(game.timerGuardInterval);
    game.timerGuardInterval = setInterval(() => {
      if (!game.running || game.ended) {
        clearInterval(game.timerGuardInterval);
        return;
      }
      const rem = (game.matchEndAt - Date.now()) / 1000;
      if (rem <= 0) {
        game.timeLeft = 0;
        updateHud();
        finishMatch();
      }
    }, 250);
  }

  function stopGameLoop() {
    clearInterval(game.timerGuardInterval);
    game.timerGuardInterval = null;
    if (game.rafId) {
      cancelAnimationFrame(game.rafId);
      game.rafId = null;
    }
    if (appState.countdownRaf) {
      cancelAnimationFrame(appState.countdownRaf);
      appState.countdownRaf = null;
    }
  }

  // ==================== SLINGSHOT INPUT ====================
  function computeLaunchVelocity(startX, startY, currX, currY) {
    let pullX = currX - startX;
    let pullY = currY - startY;
    const dist = Math.hypot(pullX, pullY);
    if (dist < MIN_DRAG) return null;

    // Must pull downward (currY > startY) so launch fires upward toward the hoop
    if (pullY < 16) return null;

    // Squidward skill: opponent's left-right aim reversed
    if (game.reverseAimTimer > 0) pullX = -pullX;

    const clamped = Math.min(dist, MAX_DRAG);
    const scale = clamped / dist;
    pullX *= scale;
    pullY *= scale;

    return {
      vx: -pullX * LAUNCH_POWER * 0.88,
      vy: -pullY * LAUNCH_POWER,
      powerRatio: clamped / MAX_DRAG,
    };
  }

  function onCanvasPointerDown(e) {
    SoundEngine.unlock();
    if (!game.running || game.ended) return;
    if (!game.readyBall || game.balls.length >= MAX_ACTIVE_BALLS) return;
    if (game.dragging) return;

    const pt = clientToWorld(e.clientX, e.clientY);
    // Generous lower-court touch zone for comfortable one-hand mobile dragging
    if (pt.y < 430) return;

    game.dragging = true;
    game.dragPointerId = e.pointerId;
    game.dragStartX = pt.x;
    game.dragStartY = pt.y;
    game.dragCurrX = pt.x;
    game.dragCurrY = pt.y;

    try {
      dom.gameCanvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  }

  function onCanvasPointerMove(e) {
    if (!game.dragging || e.pointerId !== game.dragPointerId) return;
    const pt = clientToWorld(e.clientX, e.clientY);
    game.dragCurrX = pt.x;
    game.dragCurrY = pt.y;
  }

  function onCanvasPointerUp(e) {
    if (!game.dragging || e.pointerId !== game.dragPointerId) return;
    const pt = clientToWorld(e.clientX, e.clientY);
    game.dragCurrX = pt.x;
    game.dragCurrY = pt.y;
    game.dragging = false;
    game.dragPointerId = null;

    if (!game.running || game.ended) return;

    const vel = computeLaunchVelocity(game.dragStartX, game.dragStartY, game.dragCurrX, game.dragCurrY);
    if (!vel) return;

    launchBall(vel.vx, vel.vy);
  }

  function launchBall(vx, vy) {
    let autoGoal = false;
    if (game.rapidTimer > 0 && !(game.reverseAimTimer > 0)) {
      // SpongeBob skill: perfect auto-aim (disabled while Squidward's reversed aim is active)
      autoGoal = true;
      const apexY = game.hoopY - 150;
      const up = Math.max(40, LAUNCH_Y - apexY);
      const down = Math.max(10, game.hoopY + 6 - apexY);
      vy = -Math.sqrt(2 * GRAVITY * up);
      const t = Math.sqrt(2 * up / GRAVITY) + Math.sqrt(2 * down / GRAVITY);
      vx = (game.hoopX - LAUNCH_X) / t;
    }
    game.readyBall = false;
    game.respawnTimer = game.rapidTimer > 0 ? 0.02 : RESPAWN_DELAY;
    game.attempts += 1;

    if (!game.hasShotOnce) {
      game.hasShotOnce = true;
      dom.dragHint.classList.add('hidden');
    }

    game.balls.push({
      x: LAUNCH_X,
      y: LAUNCH_Y,
      prevX: LAUNCH_X,
      prevY: LAUNCH_Y,
      vx,
      vy,
      r: BALL_R,
      rot: 0,
      vrot: (vx >= 0 ? 1 : -1) * (4 + Math.abs(vx) * 0.012),
      rimActive: false,
      touchedRim: false,
      bankCooldown: 0,
      scored: false,
      blocked: false,
      countedResult: false,
      autoGoal,
      age: 0,
    });

    SoundEngine.whoosh();
  }

  // ==================== PHYSICS & SCORING ====================
  function resolveCircleCollision(ball, cx, cy, cr, restitution = 0.62) {
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.r + cr;
    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate overlap
      const overlap = minDist - dist;
      ball.x += nx * overlap;
      ball.y += ny * overlap;

      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        const j = -(1 + restitution) * vn;
        ball.vx += j * nx;
        ball.vy += j * ny;
        // Tangential spin
        const tx = -ny;
        const ty = nx;
        const vt = ball.vx * tx + ball.vy * ty;
        ball.vrot = clamp(vt * 0.045, -18, 18);
        return true;
      }
    }
    return false;
  }

  function handleBallScored(ball) {
    ball.scored = true;
    ball.countedResult = true;
    const isClean = !ball.touchedRim;
    const basePts = isClean ? 3 : 2;
    let pts = game.feverActive ? basePts * 2 : basePts;
    const krabsBonus = game.bonusPointTimer > 0;
    if (krabsBonus) pts += 2;

    game.score += pts;
    game.made += 1;
    game.streak += 1;
    if (game.streak > game.maxCombo) {
      game.maxCombo = game.streak;
    }
    game.attackGauge += 1;

    // Net ripple impulse
    game.netStretchY = Math.min(26, game.netStretchY + 18);
    game.netVelX += clamp(ball.vx * 0.08, -12, 12);

    // Visual popups & sparkle burst
    const label = isClean ? `SWISH! +${pts}` : `+${pts}`;
    const color = game.feverActive ? '#ff9100' : (isClean ? '#69f0ae' : '#ffd54f');
    addPopup(game.hoopX, game.hoopY - 20, label, color, isClean ? 30 : 26);
    if (game.feverActive) {
      addPopup(game.hoopX, game.hoopY - 50, 'FEVER x2!', '#ffeb3b', 18);
    }
    if (krabsBonus) {
      addPopup(game.hoopX + 46, game.hoopY - 34, '💰 +2', '#ffe082', 20);
    }

    spawnBurst(
      game.hoopX,
      game.hoopY + 12,
      isClean ? 24 : 14,
      isClean ? ['#69f0ae', '#ffd54f', '#ffffff', '#ff5252'] : ['#ffd54f', '#ffffff', '#ffab40'],
      70,
      230
    );

    SoundEngine.swish(isClean, game.feverActive);

    // 4-streak random attack trigger!
    if (ENABLE_STREAK_ATTACK && game.attackGauge >= 5) {
      game.attackGauge = 0;
      game.attacksSent += 1;
      const types = ['eat', 'rudolph', 'clarinet'];
      const chosen = types[Math.floor(Math.random() * types.length)];
      SoundEngine.powerup();
      flashAttackSent(chosen);

      if (appState.mode === 'multi' && appState.conn && appState.conn.open) {
        sendPeerMessage({ type: 'ATTACK', gimmick: chosen });
      } else if (appState.mode === 'ai') {
        game.ai.disruptedTimer = 4.2;
        showToast(`컴퓨터 AI에게 ${GIMMICK_INFO[chosen].name} 발사! (AI 명중률 하락!)`, false, 1900);
      }
    }


    updateHud();
    sendScoreUpdate();
  }

  function handleBallMissed(ball) {
    if (ball.scored || ball.countedResult) return;
    ball.countedResult = true;
    if (game.streak > 0 || game.attackGauge > 0) {
      game.streak = 0;
      game.attackGauge = 0;
      updateHud();
    }
  }

  function checkGimmickCollisions(ball) {
    const g = game.activeGimmick;
    if (!g || ball.scored || ball.blocked) return false;

    if (g.type === 'eat') {
      // Active while Santa Squidward is guarding in front of the hoop (not during exit fade)
      if (g.elapsed < 0.15 || g.elapsed > g.duration - 0.45) return false;
      const dx = ball.x - game.hoopX;
      const dy = ball.y - (game.hoopY + 2);
      // Blocks incoming balls approaching/dropping into the hoop
      if (Math.hypot(dx, dy) < 58 && (ball.rimActive || ball.vy > -260)) {
        ball.blocked = true;
        handleBallMissed(ball);
        g.eatAnimTimer = 0.95;
        g.eatenCount += 1;
        g.burgerStartX = ball.x;
        g.burgerStartY = ball.y;
        SoundEngine.gimmickEat();
        spawnBurst(ball.x, ball.y, 16, ['#f2ae52', '#4caf50', '#ffd54f', '#ffffff'], 50, 170);
        addPopup(game.hoopX, game.hoopY - 40, '🍔 꿀꺽!', '#ff8a80', 25);
        return true; // Remove ball immediately (it became the burger!)
      }
    } else if (g.type === 'rudolph') {
      const dx = ball.x - g.x;
      const dy = ball.y - (g.y - 4);
      if (Math.hypot(dx, dy) < 56 && ball.y < 430) {
        ball.blocked = true;
        handleBallMissed(ball);
        g.kickTimer = 0.45;
        // Blast ball forcefully off-screen!
        const kickDir = g.dir !== 0 ? g.dir : (ball.x >= g.x ? 1 : -1);
        ball.vx = kickDir * (780 + Math.random() * 180);
        ball.vy = -340 - Math.random() * 160;
        ball.vrot = kickDir * 24;
        SoundEngine.gimmickRudolph();
        spawnBurst(ball.x, ball.y, 20, ['#ffeb3b', '#ff5252', '#ffffff'], 100, 290);
        addPopup(g.x, g.y - 42, '💥 뻥!', '#ffeb3b', 30);
        return false; // Keep ball flying wildly off-screen!
      }
    }
    return false;
  }

  function updateGame(dt, now) {
    // Update falling snow always
    for (const f of game.snowflakes) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(now * 0.001 + f.r) * 8) * dt;
      if (f.y > WORLD_H + 8) {
        f.y = -8;
        f.x = Math.random() * WORLD_W;
      }
      if (f.x < -8) f.x = WORLD_W + 8;
      if (f.x > WORLD_W + 8) f.x = -8;
    }

    // Update particles & floating popups
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) game.particles.splice(i, 1);
    }
    for (let i = game.popups.length - 1; i >= 0; i--) {
      const pop = game.popups[i];
      pop.y += pop.vy * dt;
      pop.vy *= 0.94;
      pop.life -= dt;
      if (pop.life <= 0) game.popups.splice(i, 1);
    }

    // Net spring-damper physics
    game.netVelX += (-game.netSwayX * 85 - game.netVelX * 7.5) * dt;
    game.netSwayX += game.netVelX * dt;
    game.netVelY += (-game.netStretchY * 95 - game.netVelY * 8.5) * dt;
    game.netStretchY += game.netVelY * dt;

    if (game.rimShake > 0) game.rimShake = Math.max(0, game.rimShake - dt * 16);
    if (game.bbFlash > 0) game.bbFlash = Math.max(0, game.bbFlash - dt * 3.5);

    if (!game.running) return;

    // Wall-clock anchored timer & Fever Time trigger (keeps both phones perfectly synced!)
    game.timeLeft = Math.max(0, (game.matchEndAt - Date.now()) / 1000);
    if (game.timeLeft <= FEVER_THRESHOLD && !game.feverActive && game.timeLeft > 0) {
      game.feverActive = true;
      SoundEngine.fever();
      addPopup(WORLD_W / 2, 210, '🔥 FEVER TIME x2! 🔥', '#ff9100', 28);
      spawnBurst(WORLD_W / 2, 210, 26, ['#ffd54f', '#ff5252', '#ff9100', '#ffffff'], 80, 240);
    }

    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      updateHud();
      finishMatch();
      return;
    }

    // Update active gimmick
    updateGimmick(dt);

    // Item effect timers
    updateItems(dt);
    updateSkillTimers(dt);

    // Simulate VS AI opponent scoring & ~15s random gimmick attacks
    if (appState.mode === 'ai') {
      updateAiOpponent(dt);
    }

    // Compute hoop target position by match phase + Clarinet erratic shake!
    // 0~20s stationary · 20~40s left-right · 40~60s diagonal. Driven by the synced match clock.
    let targetX = HOOP_BASE_X;
    let targetY = HOOP_BASE_Y;
    const elapsedMatch = MATCH_DURATION - game.timeLeft;

    if (elapsedMatch >= HOOP_DIAG_START) {
      const s = Math.sin((elapsedMatch - HOOP_DIAG_START) * HOOP_MOVE_OMEGA);
      targetX += s * HOOP_DIAG_AMP_X;
      targetY += s * HOOP_DIAG_AMP_Y;
    } else if (elapsedMatch >= HOOP_SIDE_START) {
      targetX += Math.sin((elapsedMatch - HOOP_SIDE_START) * HOOP_MOVE_OMEGA) * HOOP_SIDE_AMP;
    }

    if (game.activeGimmick && game.activeGimmick.type === 'clarinet') {
      const g = game.activeGimmick;
      const intensity = g.elapsed < 0.25 ? g.elapsed / 0.25 : 1;
      const jitterX = (Math.sin(now * 0.031) * 20 + Math.cos(now * 0.053) * 11) * intensity;
      const jitterY = (Math.sin(now * 0.043) * 14 + Math.cos(now * 0.067) * 8) * intensity;
      targetX += jitterX;
      targetY += jitterY;
    }

    const prevHoopX = game.hoopX;
    game.hoopX = clamp(targetX, 92, WORLD_W - 92);
    game.hoopY = clamp(targetY, 210, 320);
    const hoopVx = (game.hoopX - prevHoopX) / dt;

    // Fast ball respawn
    if (!game.readyBall && game.balls.length < MAX_ACTIVE_BALLS) {
      game.respawnTimer -= dt;
      if (game.respawnTimer <= 0) {
        game.readyBall = true;
        game.readyBallScale = 0.25;
      }
    }
    if (game.readyBall && game.readyBallScale < 1) {
      game.readyBallScale = Math.min(1, game.readyBallScale + dt * 5.5);
    }

    // Sub-stepped ball physics (4 substeps for crisp rim/backboard collision)
    const SUBSTEPS = 4;
    const subDt = dt / SUBSTEPS;
    const rimLeftX = game.hoopX - rimHalfW();
    const rimRightX = game.hoopX + rimHalfW();
    const bbLeft = game.hoopX - BB_W / 2;
    const bbRight = game.hoopX + BB_W / 2;
    const bbTop = game.hoopY + BB_OFFSET_Y;

    for (let i = game.balls.length - 1; i >= 0; i--) {
      const b = game.balls[i];
      b.age += dt;
      if (b.bankCooldown > 0) b.bankCooldown -= dt;

      let eaten = false;

      for (let s = 0; s < SUBSTEPS; s++) {
        b.prevX = b.x;
        b.prevY = b.y;

        b.vy += GRAVITY * subDt;
        b.vx *= Math.pow(0.996, subDt * 60);
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.rot += b.vrot * subDt;

        // Check gimmick blocking (Santa Eat / Rudolph Kick)
        if (checkGimmickCollisions(b)) {
          eaten = true;
          break;
        }

        // Patrick's rock (skill) blocks shots in front of the hoop
        rockBlocks(b);

        // SpongeBob skill: perfect aim that homes in on the moving hoop.
        // Opponent disruptions above (burger, kick, rock) still apply.
        if (b.autoGoal && !b.scored && !b.blocked) {
          if (b.vy > 0) b.x += (game.hoopX - b.x) * Math.min(1, 10 * subDt);
          if (b.vy > 0 && b.prevY <= game.hoopY + 4 && b.y > game.hoopY + 4) {
            b.x = game.hoopX;
            handleBallScored(b);
            b.vx = 0;
            b.vy *= 0.72;
          }
          continue;
        }

        // Left & right wall bounces (only when not blasted away by Rudolph)
        if (!b.blocked) {
          if (b.x - b.r < 6) {
            b.x = 6 + b.r;
            b.vx = Math.abs(b.vx) * 0.68;
            b.vrot = -b.vrot * 0.6;
            SoundEngine.wall();
          } else if (b.x + b.r > WORLD_W - 6) {
            b.x = WORLD_W - 6 - b.r;
            b.vx = -Math.abs(b.vx) * 0.68;
            b.vrot = -b.vrot * 0.6;
            SoundEngine.wall();
          }
        }

        // Activate hoop plane collisions once ball rises above the rim plane
        if (!b.rimActive && (b.y < game.hoopY - b.r * 0.35 || (b.vy > 0 && b.y < game.hoopY + 12))) {
          b.rimActive = true;
        }

        if (b.rimActive && !b.blocked) {
          // Backboard bank-shot physics:
          // - Rainbow swishes falling cleanly toward the rim pass in front of the backboard uninterrupted.
          // - Over-powered shots slamming upward into the upper board, angled bank shots into the side
          //   of the shooter's square, or rim-rebounds hitting the board bounce crisply off the backboard.
          const inBoardX = b.x > bbLeft + 8 && b.x < bbRight - 8;
          const inBoardY = b.y > bbTop + 6 && b.y < game.hoopY - 16;
          if (b.bankCooldown <= 0 && inBoardX && inBoardY) {
            const distFromCenter = Math.abs(b.x - game.hoopX);
            const isHardSlam = b.vy < -460 && b.y < game.hoopY - 48;
            const isAngledBank =
              distFromCenter > 24 &&
              Math.abs(b.vx) > 95 &&
              b.vy > -320 &&
              b.vy < 180;
            const isRimToBoard = b.touchedRim && b.vy < 80;

            if (isHardSlam || isAngledBank || isRimToBoard) {
              b.bankCooldown = 0.28;
              if (isHardSlam) {
                b.vy = Math.abs(b.vy) * 0.22 + 35;
                b.vx = b.vx * 0.55 + (game.hoopX - b.x) * 0.85;
              } else {
                // Soft backboard cushion guiding angled shots back toward rim
                b.vx = -b.vx * 0.42 + (game.hoopX - b.x) * 0.65;
                b.vy = Math.max(b.vy * 0.55, 30);
              }
              b.vrot = clamp(b.vx * 0.03, -14, 14);
              game.bbFlash = 1.0;
              SoundEngine.backboard();
              spawnBurst(b.x, b.y, 7, ['#fff8e1', '#ffd54f'], 30, 95);
            }
          }

          // Left & Right Rim Circular Colliders
          const hitLeft = resolveCircleCollision(b, rimLeftX, game.hoopY, RIM_NODE_R, RIM_RESTITUTION);
          const hitRight = resolveCircleCollision(b, rimRightX, game.hoopY, RIM_NODE_R, RIM_RESTITUTION);
          if (hitLeft || hitRight) {
            b.touchedRim = true;
            b.vx += hoopVx * 0.22;
            game.rimShake = 5.5;
            SoundEngine.clank();
          }

          // Score Detection: Ball center crosses rim plane downward inside rim opening!
          if (
            !b.scored &&
            b.vy > 0 &&
            b.prevY <= game.hoopY + 4 &&
            b.y > game.hoopY + 4 &&
            Math.abs(b.x - game.hoopX) < (b.touchedRim ? SCORE_HALF_WINDOW_RIM : SCORE_HALF_WINDOW) + rimBonus()
          ) {
            handleBallScored(b);
            // Gentle net drag slows ball slightly as it swishes through net
            b.vx *= 0.45;
            b.vy *= 0.72;
          }
        }
      }

      if (eaten) {
        game.balls.splice(i, 1);
        continue;
      }

      // Remove balls that exit screen
      if (b.y > WORLD_H + 65 || b.x < -120 || b.x > WORLD_W + 120 || b.age > 7) {
        handleBallMissed(b);
        game.balls.splice(i, 1);
      }
    }

    updateHud();
  }

  // ==================== CANVAS RENDERING ====================
  function drawBasketball(ctx, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Base orange sphere with 3D radial shading
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.12, 0, 0, r);
    grad.addColorStop(0, '#ffab40');
    grad.addColorStop(0.55, '#ef6c00');
    grad.addColorStop(1, '#9e3300');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#3d1500';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Seam lines
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(42, 14, 0, 0.78)';
    ctx.lineWidth = 1.8;
    // Center cross
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();

    // Curved ribs
    ctx.beginPath();
    ctx.arc(-r * 0.92, 0, r * 0.88, -0.85, 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.92, 0, r * 0.88, Math.PI - 0.85, Math.PI + 0.85);
    ctx.stroke();
    ctx.restore();

    // Specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.35, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawCourtBackground(ctx, now) {
    // Full winter night sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, game.feverActive ? '#261133' : '#0a1930');
    sky.addColorStop(0.52, game.feverActive ? '#3b1936' : '#143052');
    sky.addColorStop(0.76, '#1c3e60');
    sky.addColorStop(1, '#102238');
    ctx.fillStyle = sky;
    ctx.fillRect(-100, -100, WORLD_W + 200, WORLD_H + 200);

    // Subtle twinkling stars
    ctx.fillStyle = '#fff9c4';
    const stars = [
      [34, 96, 1.5], [88, 128, 2], [320, 108, 1.7], [356, 148, 2.1],
      [58, 210, 1.4], [344, 224, 1.8], [132, 94, 1.4], [272, 134, 1.5],
    ];
    for (const [sx, sy, sr] of stars) {
      ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(now * 0.002 + sx));
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Distant snowy pine hills (cozy winter background)
    ctx.fillStyle = 'rgba(13, 35, 58, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-40, 540);
    ctx.quadraticCurveTo(95, 488, 195, 522);
    ctx.quadraticCurveTo(305, 482, WORLD_W + 40, 535);
    ctx.lineTo(WORLD_W + 40, WORLD_H + 40);
    ctx.lineTo(-40, WORLD_H + 40);
    ctx.closePath();
    ctx.fill();

    // Little Christmas pine silhouettes
    const drawPine = (px, py, s) => {
      ctx.fillStyle = '#133a30';
      ctx.beginPath();
      ctx.moveTo(px, py - 34 * s);
      ctx.lineTo(px - 16 * s, py);
      ctx.lineTo(px + 16 * s, py);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(px, py - 34 * s);
      ctx.lineTo(px - 6 * s, py - 20 * s);
      ctx.lineTo(px + 6 * s, py - 20 * s);
      ctx.closePath();
      ctx.fill();
    };
    drawPine(38, 526, 1.15);
    drawPine(74, 532, 0.85);
    drawPine(324, 528, 0.9);
    drawPine(356, 522, 1.2);

    // Arcade wooden court floor & launch platform
    const floorGrad = ctx.createLinearGradient(0, 525, 0, WORLD_H);
    floorGrad.addColorStop(0, '#5a3622');
    floorGrad.addColorStop(0.25, '#3e2416');
    floorGrad.addColorStop(1, '#20120c');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-40, 535, WORLD_W + 80, WORLD_H - 535 + 60);

    // Crisp court line + snow trim
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 536);
    ctx.lineTo(WORLD_W, 536);
    ctx.stroke();

    // Launch circle spotlight
    const spot = ctx.createRadialGradient(LAUNCH_X, LAUNCH_Y + 8, 8, LAUNCH_X, LAUNCH_Y + 8, 72);
    spot.addColorStop(0, 'rgba(255, 213, 79, 0.25)');
    spot.addColorStop(1, 'rgba(255, 213, 79, 0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.ellipse(LAUNCH_X, LAUNCH_Y + 12, 74, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 213, 79, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.ellipse(LAUNCH_X, LAUNCH_Y + 14, 50, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Falling snow layer
    ctx.fillStyle = '#ffffff';
    for (const f of game.snowflakes) {
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBackboardAndBackRim(ctx, now) {
    const shakeX = game.rimShake > 0 ? (Math.random() - 0.5) * game.rimShake : 0;
    const hx = game.hoopX + shakeX;
    const hy = game.hoopY;
    const bbX = hx - BB_W / 2;
    const bbY = hy + BB_OFFSET_Y;

    // Horizontal rail bar (visible especially during Fever Time moving hoop!)
    ctx.strokeStyle = game.feverActive ? 'rgba(255, 171, 64, 0.65)' : 'rgba(144, 202, 249, 0.25)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(26, bbY + 34);
    ctx.lineTo(WORLD_W - 26, bbY + 34);
    ctx.stroke();

    // Mounting pole behind board
    ctx.fillStyle = '#455a64';
    ctx.fillRect(hx - 10, bbY - 12, 20, 48);

    // Wooden Arcade Backboard
    ctx.save();
    const wood = ctx.createLinearGradient(bbX, bbY, bbX, bbY + BB_H);
    wood.addColorStop(0, '#d7a56f');
    wood.addColorStop(0.5, '#c1874f');
    wood.addColorStop(1, '#9c6635');
    ctx.fillStyle = wood;
    ctx.strokeStyle = game.feverActive ? '#ffd54f' : '#e53935';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(bbX, bbY, BB_W, BB_H, 10);
    ctx.fill();
    ctx.stroke();

    // Subtle horizontal wood grain lines
    ctx.strokeStyle = 'rgba(78, 42, 16, 0.18)';
    ctx.lineWidth = 1.5;
    for (let gy = bbY + 16; gy < bbY + BB_H - 8; gy += 16) {
      ctx.beginPath();
      ctx.moveTo(bbX + 5, gy);
      ctx.lineTo(bbX + BB_W - 5, gy);
      ctx.stroke();
    }

    // Backboard snow cap on top edge!
    ctx.fillStyle = '#f5fbff';
    ctx.beginPath();
    ctx.roundRect(bbX - 2, bbY - 5, BB_W + 4, 10, 5);
    ctx.fill();

    // Festive Holly leaves & berries on top corners
    [bbX + 10, bbX + BB_W - 10].forEach((lx) => {
      ctx.fillStyle = '#2e7d32';
      ctx.beginPath();
      ctx.ellipse(lx - 6, bbY + 3, 7, 3.5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(lx + 6, bbY + 3, 7, 3.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff1744';
      ctx.beginPath();
      ctx.arc(lx, bbY + 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Inner white/red shooter's square
    const sqW = 64;
    const sqH = 48;
    const sqX = hx - sqW / 2;
    const sqY = hy - sqH + 2;
    ctx.strokeStyle = game.bbFlash > 0 ? '#ffffff' : '#fff5e6';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(sqX, sqY, sqW, sqH);

    // Flash highlight on bank shot hit
    if (game.bbFlash > 0) {
      ctx.fillStyle = `rgba(255, 245, 157, ${game.bbFlash * 0.45})`;
      ctx.fillRect(bbX + 3, bbY + 3, BB_W - 6, BB_H - 6);
    }

    // Fever pulsing outer glow
    if (game.feverActive) {
      const pulse = 0.4 + 0.4 * Math.sin(now * 0.012);
      ctx.strokeStyle = `rgba(255, 213, 79, ${pulse})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(bbX - 4, bbY - 4, BB_W + 8, BB_H + 8);
    }
    ctx.restore();

    // Back Rim Arc (drawn behind descending balls!)
    ctx.strokeStyle = '#b71c1c';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(hx, hy, rimHalfW(), 8, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  function drawFrontRimAndNet(ctx) {
    const shakeX = game.rimShake > 0 ? (Math.random() - 0.5) * game.rimShake : 0;
    const hx = game.hoopX + shakeX;
    const hy = game.hoopY;

    const topL = hx - rimHalfW() + 2;
    const topR = hx + rimHalfW() - 2;
    const netH = 62 + game.netStretchY;
    const botL = hx - rimHalfW() * 0.6 + game.netSwayX;
    const botR = hx + rimHalfW() * 0.6 + game.netSwayX;
    const midY = hy + netH * 0.52;
    const botY = hy + netH;

    // Animated diamond-mesh basketball net
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 251, 255, 0.88)';
    ctx.lineWidth = 2;

    const cols = 7;
    for (let i = 0; i <= cols; i++) {
      const t = i / cols;
      const xTop = lerp(topL, topR, t);
      const xBot = lerp(botL, botR, t);
      const xMid = lerp(xTop, xBot, 0.5) + game.netSwayX * 0.35;

      // Vertical-ish curved strands
      ctx.beginPath();
      ctx.moveTo(xTop, hy + 4);
      ctx.quadraticCurveTo(xMid, midY, xBot, botY);
      ctx.stroke();

      // Criss-cross diamond diagonals
      if (i < cols) {
        const nextTop = lerp(topL, topR, (i + 1) / cols);
        const nextBot = lerp(botL, botR, (i + 1) / cols);
        ctx.beginPath();
        ctx.moveTo(xTop, hy + 4);
        ctx.lineTo(nextBot, botY);
        ctx.moveTo(nextTop, hy + 4);
        ctx.lineTo(xBot, botY);
        ctx.stroke();
      }
    }

    // Bottom net loop
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(botL, botY);
    ctx.quadraticCurveTo((botL + botR) / 2, botY + 5, botR, botY);
    ctx.stroke();
    ctx.restore();

    // Front Red Rim Arc (drawn in front of descending balls!)
    ctx.strokeStyle = '#ff3d00';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(hx, hy, rimHalfW(), 8, 0, 0, Math.PI);
    ctx.stroke();

    // Specular rim nodes on left & right ends
    ctx.fillStyle = '#ff8a65';
    ctx.beginPath();
    ctx.arc(hx - rimHalfW(), hy, 3.2, 0, Math.PI * 2);
    ctx.arc(hx + rimHalfW(), hy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAimPreview(ctx) {
    if (game.reverseAimTimer > 0) return; // aim guide hidden while reversed
    if (!game.dragging || !game.readyBall) return;
    const vel = computeLaunchVelocity(game.dragStartX, game.dragStartY, game.dragCurrX, game.dragCurrY);
    if (!vel) return;

    // Subtle pull elastic line behind the ball
    const pullDx = clamp(game.dragCurrX - game.dragStartX, -MAX_DRAG, MAX_DRAG);
    const pullDy = clamp(game.dragCurrY - game.dragStartY, 0, MAX_DRAG);
    const pullScale = 0.25;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(LAUNCH_X, LAUNCH_Y);
    ctx.lineTo(LAUNCH_X + pullDx * pullScale, LAUNCH_Y + pullDy * pullScale);
    ctx.stroke();
    ctx.setLineDash([]);

    // Compute total parabolic flight time to hoop height (or peak * 2) and show ONLY first 45%!
    const vy = vel.vy;
    const dyHoop = HOOP_BASE_Y - LAUNCH_Y;
    const disc = vy * vy + 2 * GRAVITY * dyHoop;
    const tTotal = disc > 0
      ? (-vy + Math.sqrt(disc)) / GRAVITY
      : (-2 * vy) / GRAVITY;
    const previewDuration = clamp(tTotal * 0.45, 0.26, 0.56);

    // Simulate dotted path using exact physics constants
    let sx = LAUNCH_X;
    let sy = LAUNCH_Y;
    let svx = vel.vx;
    let svy = vel.vy;
    const stepDt = 0.025;
    const steps = Math.floor(previewDuration / stepDt);

    for (let i = 1; i <= steps; i++) {
      svy += GRAVITY * stepDt;
      svx *= Math.pow(0.996, stepDt * 60);
      sx += svx * stepDt;
      sy += svy * stepDt;

      if (sx - BALL_R < 6) {
        sx = 6 + BALL_R;
        svx = Math.abs(svx) * 0.68;
      } else if (sx + BALL_R > WORLD_W - 6) {
        sx = WORLD_W - 6 - BALL_R;
        svx = -Math.abs(svx) * 0.68;
      }

      const frac = i / steps;
      const alpha = (1 - frac * 0.85) * 0.92;
      const dotR = lerp(5.2, 2.2, frac);
      ctx.fillStyle = `rgba(255, 232, 128, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderGame(now) {
    if (!gameCtx) return;
    const canvas = dom.gameCanvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    gameCtx.save();
    gameCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gameCtx.translate(canvasOffsetX, canvasOffsetY);
    gameCtx.scale(canvasScale, canvasScale);

    // 1. Winter sky, snow, court
    drawCourtBackground(gameCtx, now);

    // 2. Backboard & back rim
    drawBackboardAndBackRim(gameCtx, now);

    // 3. Balls at/behind front rim (descending / rimActive)
    for (const b of game.balls) {
      if (b.rimActive) {
        drawBasketball(gameCtx, b.x, b.y, b.r, b.rot);
      }
    }

    // 4. Front red rim & swaying net
    drawFrontRimAndNet(gameCtx);

    // 4b. Gift box & item shield ring
    drawItemShields(gameCtx, now);
    drawRock(gameCtx, now);

    // 5. Active Gimmick Characters (Santa Eat, Rudolph Kick, Clarinet Wave)
    if (game.activeGimmick) {
      const g = game.activeGimmick;
      if (g.type === 'eat') {
        GimmickRenderer.drawSantaEat(gameCtx, g, game.hoopX, game.hoopY, now);
      } else if (g.type === 'rudolph') {
        GimmickRenderer.drawRudolphKick(gameCtx, g, now);
      } else if (g.type === 'clarinet') {
        GimmickRenderer.drawClarinetWave(gameCtx, g, game.hoopX, game.hoopY, now);
      }
    }

    // 6. Rising balls in foreground (drawn in front of net & hoop!)
    for (const b of game.balls) {
      if (!b.rimActive) {
        // Subtle 2.5D visual shrink as ball rises from foreground to hoop plane
        const depthT = clamp((LAUNCH_Y - b.y) / (LAUNCH_Y - HOOP_BASE_Y), 0, 1);
        const visR = b.r * lerp(1.16, 1.0, depthT);
        drawBasketball(gameCtx, b.x, b.y, visR, b.rot);
      }
    }

    // 7. Dotted aim guide (first 45%) & Ready ball on launch pad
    drawAimPreview(gameCtx);
    if (game.readyBall && game.balls.length < MAX_ACTIVE_BALLS) {
      let drawX = LAUNCH_X;
      let drawY = LAUNCH_Y;
      if (game.dragging) {
        const dx = clamp(game.dragCurrX - game.dragStartX, -MAX_DRAG, MAX_DRAG);
        const dy = clamp(game.dragCurrY - game.dragStartY, 0, MAX_DRAG);
        drawX += dx * 0.2;
        drawY += dy * 0.2;
      }
      // Ground shadow
      gameCtx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      gameCtx.beginPath();
      gameCtx.ellipse(drawX, LAUNCH_Y + 24, 24 * game.readyBallScale, 8 * game.readyBallScale, 0, 0, Math.PI * 2);
      gameCtx.fill();

      drawBasketball(gameCtx, drawX, drawY, BALL_R * 1.18 * game.readyBallScale, 0);
    }

    // 8. Burst particles
    for (const p of game.particles) {
      gameCtx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      gameCtx.fillStyle = p.color;
      gameCtx.beginPath();
      gameCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      gameCtx.fill();
    }
    gameCtx.globalAlpha = 1;

    // 9. Floating score & effect popups
    for (const pop of game.popups) {
      const alpha = clamp(pop.life / pop.maxLife, 0, 1);
      gameCtx.save();
      gameCtx.globalAlpha = alpha;
      gameCtx.font = `900 ${pop.size}px 'Jua', sans-serif`;
      gameCtx.textAlign = 'center';
      gameCtx.textBaseline = 'middle';
      gameCtx.strokeStyle = 'rgba(10, 18, 32, 0.9)';
      gameCtx.lineWidth = 5;
      gameCtx.strokeText(pop.text, pop.x, pop.y);
      gameCtx.fillStyle = pop.color;
      gameCtx.fillText(pop.text, pop.x, pop.y);
      gameCtx.restore();
    }

    gameCtx.restore();
  }


  // ==================== ITEMS (secret item, one per match) ====================
  const ITEMS = {
    mirror: { icon: '🪞', name: '반사 거울' },
    steal: { icon: '🔄', name: '점수 훔치기' },
    bigrim: { icon: '🏀', name: '골대 확대' },
    immune: { icon: '⏸️', name: '방해 면역' },
  };
  const STEAL_CUTOFF_ELAPSED = 40;
  const ITEM_EFFECT_SEC = 5;
  const BIGRIM_SCALE = 1.32;

  function rimHalfW() {
    return RIM_HALF_W * (game.bigRimTimer > 0 ? BIGRIM_SCALE : 1);
  }
  function rimBonus() {
    return game.bigRimTimer > 0 ? (rimHalfW() - RIM_HALF_W) : 0;
  }
  function matchElapsed() {
    return MATCH_DURATION - game.timeLeft;
  }
  function stealAllowedNow() {
    return matchElapsed() < STEAL_CUTOFF_ELAPSED;
  }
  function currentOppScore() {
    if (appState.mode === 'ai') return game.ai.score;
    return appState.oppLiveScoreKnown ? appState.oppLiveScore : 0;
  }

  // Each player gets exactly one secret item at the start of every match/rematch (uniform random).
  function grantSecretItem() {
    const ids = ['mirror', 'steal', 'bigrim', 'immune'];
    game.heldItem = ENABLE_ITEMS ? ids[Math.floor(Math.random() * ids.length)] : null;
    updateItemUI();
    if (ENABLE_ITEMS) {
      const it = ITEMS[game.heldItem];
      showToast('🎁 비밀 아이템 지급: ' + it.icon + ' ' + it.name + ' (나만 알아요!)', false, 2600);
    }
  }


  function updateItems(dt) {
    if (game.bigRimTimer > 0) {
      game.bigRimTimer = Math.max(0, game.bigRimTimer - dt);
      if (game.bigRimTimer === 0) showToast('🏀 골대 확대 효과가 끝났어요.', false, 1200);
    }
    if (game.immuneTimer > 0) {
      game.immuneTimer = Math.max(0, game.immuneTimer - dt);
      if (game.immuneTimer === 0) showToast('⏸️ 방해 면역 효과가 끝났어요.', false, 1200);
    }
    updateItemUI();
  }

  function updateItemUI() {
    const btn = dom.btnItem;
    if (!btn) return;
    const id = game.heldItem;
    btn.classList.toggle('hidden', !ENABLE_ITEMS || !screens.game.classList.contains('active'));
    btn.classList.toggle('secret', !!id);
    if (id) {
      btn.classList.add('has-item');
      const stealLocked = id === 'steal' && !stealAllowedNow();
      btn.disabled = stealLocked || game.ended;
      btn.classList.toggle('locked', stealLocked);
      dom.itemIcon.textContent = ITEMS[id].icon;
      dom.itemName.textContent = stealLocked ? '40초 이후 사용 불가' : ITEMS[id].name;
    } else {
      btn.classList.remove('has-item', 'locked');
      btn.disabled = true;
      dom.itemIcon.textContent = '🎁';
      dom.itemName.textContent = '사용 완료';
    }
    const fx = [];
    if (game.mirrorArmed) fx.push('🪞 반사 대기');
    if (game.bigRimTimer > 0) fx.push('🏀 골대 확대 ' + Math.ceil(game.bigRimTimer) + 's');
    if (game.immuneTimer > 0) fx.push('⏸️ 방해 면역 ' + Math.ceil(game.immuneTimer) + 's');
    if (dom.itemEffects) {
      dom.itemEffects.textContent = fx.join(' · ');
      dom.itemEffects.classList.toggle('hidden', fx.length === 0);
    }
  }

  function useHeldItem() {
    if (!ENABLE_ITEMS) return;
    const id = game.heldItem;
    if (!id || game.ended || !(game.running || screens.game.classList.contains('active'))) return;
    SoundEngine.unlock();

    if (id === 'steal') {
      if (!stealAllowedNow()) {
        showToast('🔄 점수 훔치기는 경기 시작 후 40초 전까지만 쓸 수 있어요.', true, 2000);
        return;
      }
      const opp = currentOppScore();
      if (game.score >= opp) {
        showToast('🔄 점수 훔치기는 상대보다 점수가 낮을 때만 쓸 수 있어요.', true, 2000);
        return;
      }
      const amount = Math.floor((opp - game.score) / 2);
      if (amount <= 0) {
        showToast('🔄 점수 차이가 너무 작아서 훔칠 수 없어요.', true, 1800);
        return;
      }
      game.heldItem = null;
      game.itemsUsed += 1;
      game.score += amount;
      addPopup(WORLD_W / 2, 330, '🔄 점수 훔치기! +' + amount, '#fff59d', 26);
      if (appState.mode === 'ai') {
        game.ai.score = Math.max(0, game.ai.score - amount);
        showToast('🔄 컴퓨터 AI에게서 ' + amount + '점을 가져왔어요!', false, 2000);
      } else {
        sendSteal(amount);
        showToast('🔄 상대에게서 ' + amount + '점을 가져왔어요!', false, 2000);
      }
      updateHud();
      sendScoreUpdate();
      updateItemUI();
      return;
    }

    game.heldItem = null;
    game.itemsUsed += 1;
    if (id === 'mirror') {
      game.mirrorArmed = true;
      showToast('🪞 반사 거울 준비! 다음 방해를 상대에게 되돌려요.', false, 2000);
    } else if (id === 'bigrim') {
      game.bigRimTimer = ITEM_EFFECT_SEC;
      showToast('🏀 골대 확대! 5초 동안 골대가 커져요.', false, 2000);
    } else if (id === 'immune') {
      game.immuneTimer = ITEM_EFFECT_SEC;
      showToast('⏸️ 방해 면역! 5초 동안 방해를 받지 않아요.', false, 2000);
    }
    SoundEngine.powerup();
    updateItemUI();
  }

  function sendSteal(amount) {
    clearPendingSteal();
    game.stealSeq += 1;
    const id = (appState.currentMatchId || 'm') + '-steal-' + game.stealSeq;
    const pending = { id, amount, retry: null, timeout: null };
    game.pendingSteal = pending;
    sendPeerMessage({ type: 'STEAL', id, amount });
    pending.retry = setInterval(() => {
      if (game.pendingSteal !== pending) return;
      sendPeerMessage({ type: 'STEAL', id, amount });
    }, 400);
    pending.timeout = setTimeout(() => {
      if (game.pendingSteal !== pending) return;
      clearPendingSteal();
    }, 6000);
  }
  function clearPendingSteal() {
    if (game.pendingSteal) {
      clearInterval(game.pendingSteal.retry);
      clearTimeout(game.pendingSteal.timeout);
      game.pendingSteal = null;
    }
  }

  function receiveAttack(type, reflected) {
    if (!GIMMICK_INFO[type]) return;
    if (game.ended) return;
    if (game.immuneTimer > 0) {
      showToast('⏸️ 방해 면역! 방해를 막아냈어요.', false, 1600);
      addPopup(WORLD_W / 2, 360, '⏸️ 면역!', '#80d8ff', 24);
      return;
    }
    if (game.mirrorArmed && !reflected) {
      game.mirrorArmed = false;
      if (appState.mode === 'multi') {
        sendPeerMessage({ type: 'ATTACK', gimmick: type, reflected: true });
      } else {
        game.ai.disruptedTimer = 4.2;
      }
      showToast('🪞 반사! 방해를 상대에게 되돌려 보냈어요!', false, 2000);
      addPopup(WORLD_W / 2, 360, '🪞 반사!', '#f8bbd0', 26);
      updateItemUI();
      return;
    }
    if (reflected) {
      showToast('🪞 상대가 방해를 반사했어요! 내 방해가 돌아옵니다!', true, 2200);
    }
    enqueueGimmick(type);
  }


  function drawItemShields(ctx, now) {
    if (game.immuneTimer > 0 || game.mirrorArmed) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(now * 0.008) * 0.15;
      ctx.strokeStyle = game.immuneTimer > 0 ? '#80d8ff' : '#f48fb1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(game.hoopX, game.hoopY, rimHalfW() + 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }


  // ==================== CHARACTER SKILLS (once per match) ====================
  const SKILLS = {
    spongebob: { icon: '🍔', name: '게살버거 연속 굽기', banner: '🍔 게살버거 연속 굽기! 5초 동안 자동 조준 연사!' },
    squidward: { icon: '🎷', name: '예술혼 클라리넷', banner: '🎷 예술혼 클라리넷! 상대의 좌우 조준을 4초 동안 뒤집어요!' },
    patrick: { icon: '🪨', name: '바위 밑 낮잠', banner: '🪨 바위 밑 낮잠! 상대 골대 앞을 바위로 막아요!' },
    krabs: { icon: '💰', name: '돈 세는 중', banner: '💰 돈 세는 중! 5초 동안 골마다 +2점!' },
    plankton: { icon: '🧪', name: '비밀 레시피 훔치기', banner: '🧪 비밀 레시피 훔치기!' },
    sandy: { icon: '🥋', name: '가라데 킥', banner: '🥋 가라데 킥! 방해 제거 + 3초 면역!' },
  };
  const ROCK_DURATION = 3.0;
  const REVERSE_AIM_DURATION = 4.0;

  function mySkillId() {
    return SKILLS[appState.myCharacter] ? appState.myCharacter : 'spongebob';
  }

  function showSkillBanner(text) {
    const el = dom.skillBanner;
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(game.skillBannerTimer);
    game.skillBannerTimer = setTimeout(() => el.classList.add('hidden'), 1800);
  }

  function updateSkillUI() {
    const btn = dom.btnSkill;
    if (!btn) return;
    const sk = SKILLS[mySkillId()];
    btn.classList.toggle('hidden', !ENABLE_SKILLS || !screens.game.classList.contains('active'));
    dom.skillIcon.textContent = sk.icon;
    dom.skillName.textContent = sk.name;
    const used = !!game.skillUsed;
    btn.disabled = used || game.ended || !(game.running || screens.game.classList.contains('active'));
    btn.classList.toggle('used', used);
    dom.skillState.textContent = used ? '사용 완료' : '1회 사용';
  }

  function useSkill() {
    if (!ENABLE_SKILLS) return;
    if (game.skillUsed || game.ended || !(game.running || screens.game.classList.contains('active'))) return;
    SoundEngine.unlock();
    const id = mySkillId();
    game.skillUsed = true;
    const isMulti = appState.mode === 'multi';

    if (id === 'spongebob') {
      game.rapidTimer = 5;
      showSkillBanner(SKILLS.spongebob.banner);
    } else if (id === 'krabs') {
      game.bonusPointTimer = 5;
      showSkillBanner(SKILLS.krabs.banner);
    } else if (id === 'sandy') {
      const had = !!game.activeGimmick || game.gimmickQueue.length > 0 || game.rockTimer > 0;
      game.activeGimmick = null;
      game.gimmickQueue = [];
      game.rockTimer = 0;
      game.reverseAimTimer = 0;
      game.immuneTimer = Math.max(game.immuneTimer, 3);
      dom.warningBanner.classList.add('hidden');
      showSkillBanner(had ? SKILLS.sandy.banner : '🥋 가라데 준비! 3초 면역!');
      spawnBurst(WORLD_W / 2, 420, 20, ['#fff59d', '#ffffff', '#ff8a80'], 80, 220);
    } else if (id === 'squidward') {
      showSkillBanner(SKILLS.squidward.banner);
      if (isMulti) sendPeerMessage({ type: 'SKILL', skill: 'squidward' });
      else game.ai.disruptedTimer = 3;
    } else if (id === 'patrick') {
      showSkillBanner(SKILLS.patrick.banner);
      if (isMulti) sendPeerMessage({ type: 'SKILL', skill: 'patrick' });
      else game.ai.disruptedTimer = 3.5;
    } else if (id === 'plankton') {
      showSkillBanner(SKILLS.plankton.banner);
      if (isMulti) {
        sendPeerMessage({ type: 'SKILL', skill: 'plankton' });
      } else {
        game.ai.disruptedTimer = 3;
        showToast('🧪 컴퓨터 AI의 방해 준비를 흐트러뜨렸어요!', false, 1800);
      }
    }
    SoundEngine.powerup();
    updateSkillUI();
    updateHud();
  }

  // Opponent used a skill against me
  function receiveSkill(skill, reflected) {
    if (game.ended) return;
    const hostile = skill === 'squidward' || skill === 'patrick' || skill === 'plankton';
    if (!hostile) return;

    if (game.immuneTimer > 0) {
      showToast('⏸️ 면역! 상대 스킬을 막아냈어요.', false, 1600);
      if (skill === 'plankton') sendPeerMessage({ type: 'SKILL_RESULT', skill: 'plankton', blocked: true });
      return;
    }
    if (game.mirrorArmed && (skill === 'squidward' || skill === 'patrick')) {
      game.mirrorArmed = false;
      sendPeerMessage({ type: 'SKILL', skill, reflected: true });
      showToast('🪞 반사! 상대 스킬을 되돌려 보냈어요!', false, 2000);
      updateItemUI();
      return;
    }

    const prefix = reflected ? '🪞 반사당함! ' : '';
    if (skill === 'squidward') {
      game.reverseAimTimer = REVERSE_AIM_DURATION;
      SoundEngine.gimmickClarinet();
      showToast(prefix + '🎷 상대의 예술혼 클라리넷! 4초 동안 좌우 조준이 반대가 되고 조준선이 사라져요!', true, 2400);
    } else if (skill === 'patrick') {
      game.rockTimer = ROCK_DURATION;
      showToast(prefix + '🪨 상대의 바위가 골대 앞을 막아요!', true, 2000);
    } else if (skill === 'plankton') {
      if (game.heldItem) {
        const stolen = game.heldItem;
        game.heldItem = null;
        sendPeerMessage({ type: 'SKILL_RESULT', skill: 'plankton', item: stolen });
        showToast('🧪 플랑크톤이 ' + ITEMS[stolen].icon + ' ' + ITEMS[stolen].name + ' 아이템을 훔쳐갔어요!', true, 2400);
        updateItemUI();
      } else {
        game.attackGauge = 0;
        sendPeerMessage({ type: 'SKILL_RESULT', skill: 'plankton', gaugeReset: true });
        showToast('🧪 플랑크톤이 내 방해 게이지를 0으로 만들었어요!', true, 2200);
        updateHud();
      }
    }
  }

  function updateSkillTimers(dt) {
    if (game.rapidTimer > 0) game.rapidTimer = Math.max(0, game.rapidTimer - dt);
    if (game.bonusPointTimer > 0) game.bonusPointTimer = Math.max(0, game.bonusPointTimer - dt);
    if (game.reverseAimTimer > 0) game.reverseAimTimer = Math.max(0, game.reverseAimTimer - dt);
    if (game.rockTimer > 0) game.rockTimer = Math.max(0, game.rockTimer - dt);
    updateSkillUI();
  }

  function drawRock(ctx, now) {
    if (!(game.rockTimer > 0)) return;
    const x = game.hoopX;
    const y = game.hoopY + 58;
    const fade = Math.min(1, game.rockTimer / 0.4);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(x, y + Math.sin(now * 0.02) * 1.5);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 40, 62, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d8d8d';
    ctx.strokeStyle = '#3e3e3e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-62, 36);
    ctx.quadraticCurveTo(-70, -10, -34, -34);
    ctx.quadraticCurveTo(0, -52, 36, -32);
    ctx.quadraticCurveTo(70, -8, 62, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a8a8a8';
    ctx.beginPath();
    ctx.ellipse(-18, -14, 16, 9, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Patrick sleeping on top
    ctx.fillStyle = '#f48fb1';
    ctx.strokeStyle = '#ad4f74';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(14, -40, 22, 12, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#7a2d4c';
    ctx.beginPath();
    ctx.moveTo(4, -42); ctx.lineTo(12, -42);
    ctx.moveTo(18, -43); ctx.lineTo(26, -43);
    ctx.stroke();
    ctx.font = "900 16px 'Jua', sans-serif";
    ctx.fillStyle = '#fff';
    ctx.fillText('💤', 40, -52);
    ctx.restore();
  }

  function rockBlocks(ball) {
    if (!(game.rockTimer > 0) || ball.scored || ball.blocked) return false;
    const dx = ball.x - game.hoopX;
    const dy = ball.y - (game.hoopY + 58);
    if (Math.abs(dx) < 62 + ball.r * 0.5 && dy > -44 - ball.r * 0.5 && dy < 40 + ball.r && ball.vy < 200 && ball.y < 440) {
      ball.blocked = true;
      handleBallMissed(ball);
      ball.vy = Math.abs(ball.vy) * 0.35 + 120;
      ball.vx = (dx >= 0 ? 1 : -1) * (160 + Math.random() * 120);
      SoundEngine.clank();
      spawnBurst(ball.x, ball.y, 12, ['#bdbdbd', '#ffffff', '#eeeeee'], 60, 180);
      addPopup(game.hoopX, game.hoopY + 10, '🪨 퍽!', '#eeeeee', 24);
      return false; // keep ball, bounced away
    }
    return false;
  }

  // ==================== COUNTDOWN & MATCH LIFECYCLE ====================
  function beginCountdownAndStart(startAtTimestamp) {
    appState.returnToWaiting = false;
    appState.myFinishData = null;
    appState.oppFinishData = null;
    appState.myRematch = false;
    appState.oppRematch = false;
    clearTimeout(appState.finishWaitTimer);

    resetGameState();
    showScreen('game');
    grantSecretItem();
    updateItemUI();
    updateSkillUI();
    startGameLoop();

    // Sync with host startAt, clamped sensibly against huge device clock skew
    const rawDelta = startAtTimestamp - Date.now();
    const waitMs = clamp(rawDelta, 1200, 6500);
    const localEnd = performance.now() + waitMs;

    dom.countdownOverlay.classList.remove('hidden');
    let lastStage = '';
    let started = false;

    const finishCountdown = () => {
      if (started) return;
      started = true;
      if (appState.countdownRaf) {
        cancelAnimationFrame(appState.countdownRaf);
        appState.countdownRaf = null;
      }
      dom.countdownOverlay.classList.add('hidden');
      activateMatchClock(MATCH_DURATION);
      sendScoreUpdate();
    };

    // Fallback timeout ensures countdown always starts match on time even if rAF throttles
    const guardTimer = setTimeout(finishCountdown, waitMs + 480);

    const stepCountdown = (now) => {
      if (started) return;
      const rem = (localEnd - now) / 1000;
      let stage = '';
      if (rem > 2.0) stage = '3';
      else if (rem > 1.0) stage = '2';
      else if (rem > 0.0) stage = '1';
      else stage = 'START!';

      if (stage !== lastStage) {
        lastStage = stage;
        dom.countdownText.textContent = stage;
        dom.countdownText.style.animation = 'none';
        void dom.countdownText.offsetWidth;
        dom.countdownText.style.animation = '';
        SoundEngine.countdown(stage === 'START!');
      }

      if (rem <= -0.45) {
        clearTimeout(guardTimer);
        finishCountdown();
        return;
      }
      appState.countdownRaf = requestAnimationFrame(stepCountdown);
    };
    appState.countdownRaf = requestAnimationFrame(stepCountdown);
  }

  function buildMyFinishPayload() {
    return {
      type: 'FINISH',
      nickname: appState.myNickname,
      score: game.score,
      maxCombo: game.maxCombo,
      made: game.made,
      attempts: game.attempts,
      attacksSent: game.attacksSent,
    };
  }

  function updateAiOpponent(dt) {
    const ai = game.ai;
    if (ai.disruptedTimer > 0) {
      ai.disruptedTimer = Math.max(0, ai.disruptedTimer - dt);
    }

    // Periodic AI shot attempts (~2.0 to 3.5s cadence)
    ai.shotTimer -= dt;
    if (ai.shotTimer <= 0) {
      ai.shotTimer = 2.0 + Math.random() * 1.5;
      ai.attempts += 1;

      const baseAcc = game.feverActive ? 0.54 : 0.62;
      const makeProb = ai.disruptedTimer > 0 ? Math.max(0.2, baseAcc - 0.3) : baseAcc;
      if (Math.random() < makeProb) {
        const isClean = Math.random() < 0.36;
        const basePts = isClean ? 3 : 2;
        const pts = game.feverActive ? basePts * 2 : basePts;
        ai.score += pts;
        ai.made += 1;
        ai.streak += 1;
        if (ai.streak > ai.maxCombo) ai.maxCombo = ai.streak;
      } else {
        ai.streak = 0;
      }
    }

    // Periodic AI random gimmick attack (~15s +/- 2s interval)
    ai.attackTimer -= dt;
    if (ENABLE_STREAK_ATTACK && ai.attackTimer <= 0) {
      ai.attackTimer = 13.0 + Math.random() * 4.0;
      const types = ['eat', 'rudolph', 'clarinet'];
      const chosen = types[Math.floor(Math.random() * types.length)];
      ai.attacksSent += 1;
      receiveAttack(chosen, false);
    }
  }

  function finishMatch() {
    if (game.ended) return;
    game.running = false;
    game.ended = true;
    game.dragging = false;
    SoundEngine.buzzer();

    appState.myFinishData = buildMyFinishPayload();

    if (appState.mode === 'ai') {
      appState.oppFinishData = {
        nickname: game.ai.nickname,
        score: game.ai.score,
        maxCombo: game.ai.maxCombo,
        made: game.ai.made,
        attempts: game.ai.attempts,
        attacksSent: game.ai.attacksSent,
      };
      setTimeout(() => {
        showResultScreen();
      }, 650);
      return;
    }

    // Multiplayer: send FINISH and wait up to 3 seconds for opponent's FINISH
    sendPeerMessage(appState.myFinishData);

    if (appState.oppFinishData) {
      setTimeout(() => showResultScreen(), 450);
      return;
    }

    dom.finishWaitOverlay.classList.remove('hidden');
    clearTimeout(appState.finishWaitTimer);
    appState.finishWaitTimer = setTimeout(() => {
      dom.finishWaitOverlay.classList.add('hidden');
      showResultScreen();
    }, 3000);
  }

  function showResultScreen() {
    clearTimeout(appState.finishWaitTimer);
    dom.finishWaitOverlay.classList.add('hidden');
    dom.disconnectOverlay.classList.add('hidden');
    stopGameLoop();

    const me = appState.myFinishData || buildMyFinishPayload();
    const opp = appState.oppFinishData;
    const isAi = appState.mode === 'ai';

    const fmtRate = (m, a) => {
      const pct = a > 0 ? Math.round((m / a) * 100) : 0;
      return `${m}/${a} (${pct}%)`;
    };

    dom.resMyName.textContent = appState.myNickname;
    dom.resMyScore.textContent = String(me.score);
    dom.thMyName.textContent = appState.myNickname;
    dom.statMyCombo.textContent = `${me.maxCombo}연속`;
    dom.statMyMade.textContent = fmtRate(me.made, me.attempts);
    dom.statMyAttacks.textContent = `${me.attacksSent}회`;

    dom.resultCardMe.classList.remove('winner');
    dom.resultCardOpp.classList.remove('winner');
    dom.rematchStatus.classList.add('hidden');
    dom.btnRematch.disabled = false;
    dom.btnRematch.textContent = isAi ? '🔁 컴퓨터와 다시 하기' : '🔁 한 판 더';
    if (dom.btnBackWaiting) {
      const canWait = !isAi && appState.peerConnected && !!appState.conn && appState.conn.open;
      dom.btnBackWaiting.classList.toggle('hidden', isAi);
      dom.btnBackWaiting.disabled = !canWait;
    }
    if (!isAi && (!appState.conn || !appState.conn.open)) dom.btnRematch.disabled = true;

    dom.resultScoresGrid.classList.remove('solo');
    dom.resultCardOpp.classList.remove('hidden');
    dom.resultVsBadge.classList.remove('hidden');

    if (opp) {
      const oppDisplayName = isAi ? opp.nickname : appState.oppNickname;
      dom.resOppName.textContent = oppDisplayName;
      dom.resOppScore.textContent = String(opp.score);
      dom.thOppName.textContent = oppDisplayName;
      dom.statOppCombo.textContent = `${opp.maxCombo}연속`;
      dom.statOppMade.textContent = fmtRate(opp.made, opp.attempts);
      dom.statOppAttacks.textContent = `${opp.attacksSent}회`;

      if (me.score > opp.score) {
        dom.resultCrown.textContent = '🏆';
        dom.resultHeadline.textContent = '승리!';
        dom.resultSubline.textContent = isAi
          ? `${me.nickname}님이 컴퓨터 AI를 이겼습니다!`
          : `${me.nickname}님의 멋진 크리스마스 역전승!`;
        dom.resultCardMe.classList.add('winner');
      } else if (me.score < opp.score) {
        dom.resultCrown.textContent = '🎄';
        dom.resultHeadline.textContent = '아쉬운 패배!';
        dom.resultSubline.textContent = `${oppDisplayName}의 승리! 다시 한 판 도전!`;
        dom.resultCardOpp.classList.add('winner');
      } else {
        dom.resultCrown.textContent = '🤝';
        dom.resultHeadline.textContent = '무승부!';
        dom.resultSubline.textContent = '막상막하의 승부! 재경기로 결판을 내세요!';
        dom.resultCardMe.classList.add('winner');
        dom.resultCardOpp.classList.add('winner');
      }
    } else {
      dom.resOppName.textContent = appState.oppNickname || '상대방';
      dom.resOppScore.textContent = '?';
      dom.thOppName.textContent = appState.oppNickname || '상대';
      dom.statOppCombo.textContent = '미수신';
      dom.statOppMade.textContent = '미수신';
      dom.statOppAttacks.textContent = '미수신';
      dom.resultCrown.textContent = '🏀';
      dom.resultHeadline.textContent = '경기 종료';
      dom.resultSubline.textContent = '상대방 기록 수신이 지연되어 내 기록만 표시됩니다.';
    }

    showScreen('result');
    renderProfiles();
    if (!isAi && appState.oppRematch && !appState.myRematch) {
      dom.rematchStatus.textContent = '상대방이 한 판 더 하고 싶어 해요! [🔁 한 판 더]를 눌러 주세요.';
      dom.rematchStatus.classList.remove('hidden');
    }
  }

  // ==================== PEERJS P2P MULTIPLAYER ====================
  const APP_VERSION = 'v1.8';
  const PEER_OPTIONS = {
    debug: 1,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        // TURN relays (needed when both phones are on mobile data / different networks)
        { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
        { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
        { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
        { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
      ],
      sdpSemantics: 'unified-plan',
    },
  };
  const START_RESEND_MS = 500;
  const START_ACK_TIMEOUT_MS = 5000;
  const START_LEAD_MS = 4500; // host clock -> shared startAt (leaves room for resends)

  function clearPendingStart() {
    if (appState.pendingStart) {
      clearInterval(appState.pendingStart.retryTimer);
      clearTimeout(appState.pendingStart.timeoutTimer);
      appState.pendingStart = null;
    }
  }

  function cleanupPeer() {
    clearTimeout(appState.finishWaitTimer);
    clearPendingStart();
    if (appState.conn) {
      try { appState.conn.close(); } catch (_) {}
      appState.conn = null;
    }
    if (appState.peer) {
      try { appState.peer.destroy(); } catch (_) {}
      appState.peer = null;
    }
    appState.peerConnected = false;
    appState.myReady = false;
    appState.oppReady = false;
    appState.myRematch = false;
    appState.oppRematch = false;
    appState.returnToWaiting = false;
    appState.oppCharacter = null;
    appState.roomCode = '';
  }

  function sendPeerMessage(payload) {
    if (appState.conn && appState.conn.open) {
      try {
        appState.conn.send(payload);
        return true;
      } catch (err) {
        console.warn('Peer send error:', err);
      }
    }
    return false;
  }

  function buildInviteUrl(roomCode) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('room', roomCode);
    return url.toString();
  }

  function renderRoomQRCode(roomCode) {
    const canvas = dom.roomQrCanvas;
    if (!canvas || !roomCode) return;
    const ctx = canvas.getContext('2d');
    const size = 224; // High-DPI internal canvas resolution for crisp scannability
    canvas.width = size;
    canvas.height = size;
    ctx.imageSmoothingEnabled = false;

    const inviteUrl = buildInviteUrl(roomCode);
    canvas.dataset.inviteUrl = inviteUrl;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    if (typeof window.qrcode === 'function') {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(inviteUrl);
        qr.make();
        const count = qr.getModuleCount();
        const margin = 12;
        const cell = (size - margin * 2) / count;
        ctx.fillStyle = '#0d1b2e';
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(
                Math.floor(margin + c * cell),
                Math.floor(margin + r * cell),
                Math.ceil(cell),
                Math.ceil(cell)
              );
            }
          }
        }
        return;
      } catch (err) {
        console.warn('QR render error:', err);
      }
    }

    // Fallback if offline without QR CDN
    ctx.fillStyle = '#0d1b2e';
    ctx.font = "900 22px 'Jua', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ROOM`, size / 2, size / 2 - 16);
    ctx.fillText(roomCode, size / 2, size / 2 + 16);
  }

  function updateWaitingUI() {
    dom.displayRoomCode.textContent = appState.roomCode || '----';
    if (appState.roomCode) {
      renderRoomQRCode(appState.roomCode);
    }
    dom.waitingMyName.textContent = appState.myNickname;
    dom.slotMe.classList.toggle('ready', appState.myReady);
    dom.waitingMyStatus.textContent = appState.myReady ? '준비 완료!' : '대기 중';
    dom.waitingMyStatus.className = `slot-badge ${appState.myReady ? 'ready' : 'waiting'}`;

    if (appState.peerConnected) {
      dom.slotOpp.classList.remove('empty');
      dom.slotOpp.classList.toggle('ready', appState.oppReady);
      dom.waitingOppName.textContent = appState.oppNickname;
      dom.waitingOppStatus.textContent = appState.oppReady ? '준비 완료!' : '입장 완료';
      dom.waitingOppStatus.className = `slot-badge ${appState.oppReady ? 'ready' : 'waiting'}`;
      dom.connectionStatusText.textContent = '상대방과 연결되었습니다!';
      const starting = !!appState.pendingStart;
      dom.btnReady.disabled = starting;
      dom.btnReady.textContent = starting ? '⏳ 시작 신호 확인 중...' : (appState.myReady ? '준비 취소' : '준비 완료');
      dom.waitingHint.textContent = starting
        ? '상대방에게 시작 신호를 보내고 있어요...'
        : (appState.myReady
          ? '상대방이 준비를 누르면 바로 카운트다운이 시작됩니다!'
          : '양쪽 모두 준비 완료를 누르면 경기가 시작됩니다.');
    } else {
      dom.slotOpp.classList.add('empty');
      dom.slotOpp.classList.remove('ready');
      dom.waitingOppName.textContent = '입장 대기...';
      dom.waitingOppStatus.textContent = '미접속';
      dom.waitingOppStatus.className = 'slot-badge offline';
      dom.btnReady.disabled = true;
      dom.btnReady.textContent = '준비 완료';
      dom.waitingHint.textContent = '두 명 모두 입장하면 준비 버튼이 활성화됩니다.';
    }
    renderProfiles();
  }

  function bindConnection(conn) {
    appState.conn = conn;

    conn.on('open', () => {
      if (appState.conn !== conn) return;
      appState.peerConnected = true;
      sendPeerMessage({ type: 'JOIN', nickname: appState.myNickname, character: appState.myCharacter, version: APP_VERSION });
      updateWaitingUI();
      showToast('상대방과 연결되었습니다!');
    });

    conn.on('data', (msg) => {
      if (appState.conn !== conn) return;
      if (!msg || typeof msg !== 'object') return;
      handlePeerMessage(msg);
    });

    conn.on('close', () => {
      if (appState.conn !== conn) return;
      handlePeerDisconnected('상대방이 방을 나갔거나 연결이 끊겼습니다.');
    });

    conn.on('error', (err) => {
      if (appState.conn !== conn) return;
      console.warn('Connection error:', err);
      handlePeerDisconnected('네트워크 오류로 연결이 끊겼습니다.');
    });
  }

  function isOnResultScreen() {
    return screens.result.classList.contains('active');
  }

  function handlePeerMessage(msg) {
    switch (msg.type) {
      case 'JOIN':
        if (msg.version !== APP_VERSION) {
          showToast(`상대 버전(${msg.version || '구버전'})이 내 버전(${APP_VERSION})과 달라요. 둘 다 새로고침해 주세요!`, true, 6000);
        }
      case 'PROFILE':
        if (msg.type === 'JOIN') appState.peerConnected = true;
        applyOpponentProfile(msg);
        updateWaitingUI();
        // Reply with our own profile so both sides converge (once per JOIN)
        if (msg.type === 'JOIN') sendProfile();
        break;

      case 'READY':
        appState.oppReady = !!msg.ready;
        updateWaitingUI();
        checkBothReadyAndStart();
        break;

      case 'START': {
        if (appState.role !== 'guest') break;
        const matchId = msg.matchId || null;
        // Always acknowledge so the host stops resending
        sendPeerMessage({ type: 'START_ACK', matchId });
        if (matchId && matchId === appState.lastStartedMatchId) break; // duplicate resend
        if (screens.game.classList.contains('active') && !game.ended && appState.currentMatchId === matchId) break;
        appState.lastStartedMatchId = matchId;
        appState.currentMatchId = matchId;
        beginCountdownAndStart(msg.startAt || Date.now() + 3000);
        break;
      }

      case 'START_ACK': {
        const p = appState.pendingStart;
        if (appState.role !== 'host' || !p) break;
        if (msg.matchId && p.matchId && msg.matchId !== p.matchId) break;
        const { startAt, matchId } = p;
        clearPendingStart();
        appState.currentMatchId = matchId;
        appState.lastStartedMatchId = matchId;
        beginCountdownAndStart(startAt);
        break;
      }

      case 'SCORE': {
        if (msg.matchId && appState.currentMatchId && msg.matchId !== appState.currentMatchId) break;
        const sc = Number(msg.score);
        if (!Number.isFinite(sc)) break;
        appState.oppLiveScore = Math.max(0, Math.round(sc));
        appState.oppLiveScoreKnown = true;
        updateOppScoreHud();
        break;
      }

      case 'ATTACK':
        if (game.running && !game.ended && GIMMICK_INFO[msg.gimmick]) {
          receiveAttack(msg.gimmick, !!msg.reflected);
        }
        break;

      case 'SKILL':
        if (ENABLE_SKILLS && game.running && !game.ended) receiveSkill(msg.skill, !!msg.reflected);
        break;

      case 'SKILL_RESULT':
        if (msg.skill === 'plankton') {
          if (msg.blocked) {
            showToast('🧪 상대가 면역으로 비밀 레시피 훔치기를 막았어요.', true, 2000);
          } else if (msg.item && ITEMS[msg.item]) {
            if (!game.heldItem) {
              game.heldItem = msg.item;
              showToast('🧪 상대의 ' + ITEMS[msg.item].icon + ' ' + ITEMS[msg.item].name + ' 아이템을 훔쳐왔어요!', false, 2400);
            } else {
              showToast('🧪 상대의 아이템을 빼앗아 없애버렸어요! (이미 아이템이 있어 가져오진 못했어요)', false, 2600);
            }
            updateItemUI();
          } else if (msg.gaugeReset) {
            showToast('🧪 상대는 아이템이 없어서 상대의 방해 게이지를 0으로 만들었어요!', false, 2200);
          }
        }
        break;

      case 'STEAL': {
        const id = String(msg.id || '');
        const amount = Math.max(0, Math.floor(Number(msg.amount) || 0));
        if (!game.appliedSteals) game.appliedSteals = new Set();
        if (id && !game.appliedSteals.has(id) && !game.ended) {
          game.appliedSteals.add(id);
          game.score = Math.max(0, game.score - amount);
          showToast('🔄 상대가 점수 훔치기! -' + amount + '점', true, 2200);
          addPopup(WORLD_W / 2, 330, '🔄 -' + amount + '점 도둑맞음!', '#ff8a80', 24);
          updateHud();
        }
        sendPeerMessage({ type: 'STEAL_ACK', id, score: game.score });
        sendScoreUpdate();
        break;
      }

      case 'STEAL_ACK': {
        const p = game.pendingSteal;
        if (p && msg.id === p.id) clearPendingSteal();
        const sc = Number(msg.score);
        if (Number.isFinite(sc)) {
          appState.oppLiveScore = Math.max(0, Math.round(sc));
          appState.oppLiveScoreKnown = true;
          updateOppScoreHud();
        }
        break;
      }

      case 'FINISH':
        appState.oppFinishData = {
          nickname: msg.nickname || appState.oppNickname,
          score: Number(msg.score) || 0,
          maxCombo: Number(msg.maxCombo) || 0,
          made: Number(msg.made) || 0,
          attempts: Number(msg.attempts) || 0,
          attacksSent: Number(msg.attacksSent) || 0,
        };
        // Keep live score consistent with the final score
        appState.oppLiveScore = appState.oppFinishData.score;
        appState.oppLiveScoreKnown = true;
        if (game.ended && appState.myFinishData) {
          clearTimeout(appState.finishWaitTimer);
          dom.finishWaitOverlay.classList.add('hidden');
          showResultScreen();
        } else if (isOnResultScreen()) {
          // Late FINISH after our 3s wait expired: refresh the result
          showResultScreen();
        }
        break;

      case 'REMATCH':
        appState.oppRematch = true;
        if (appState.myRematch) {
          triggerRematchIfHost();
        } else if (isOnResultScreen()) {
          dom.rematchStatus.textContent = '상대방이 한 판 더 하고 싶어 해요! [🔁 한 판 더]를 눌러 주세요.';
          dom.rematchStatus.classList.remove('hidden');
        }
        break;

      case 'START_FAILED':
        // Host gave up waiting for our START_ACK: reset so both can ready up again
        clearPendingStart();
        appState.myReady = false;
        appState.oppReady = false;
        appState.myRematch = false;
        appState.oppRematch = false;
        if (screens.waiting.classList.contains('active')) {
          updateWaitingUI();
        } else if (isOnResultScreen()) {
          dom.btnRematch.disabled = !(appState.conn && appState.conn.open);
          dom.btnRematch.textContent = '🔁 한 판 더';
          dom.rematchStatus.textContent = '시작 신호가 제대로 전달되지 않았어요. 두 분 모두 다시 [🔁 한 판 더]를 눌러 주세요.';
          dom.rematchStatus.classList.remove('hidden');
        }
        showToast('시작 신호가 제대로 전달되지 않았어요. 연결을 확인하고 다시 준비해 주세요.', true, 5000);
        break;

      case 'BACK_TO_WAITING':
        if (appState.mode !== 'multi') break;
        if (screens.game.classList.contains('active') && !game.ended) break;
        goToWaitingRoom(false);
        showToast('상대방이 대기실로 돌아갔어요.');
        break;
    }
  }

  // ---------- Robust synchronized start (host waits for guest START_ACK) ----------
  function hostBeginStartHandshake(kind) {
    if (appState.role !== 'host') return;
    if (appState.pendingStart) return;
    if (!appState.conn || !appState.conn.open) {
      showToast('상대방과 연결이 끊겨 시작할 수 없습니다.', true);
      return;
    }
    appState.startSeq += 1;
    const matchId = `${appState.roomCode}-${Date.now()}-${appState.startSeq}`;
    const startAt = Date.now() + START_LEAD_MS;
    const payload = { type: 'START', startAt, matchId, kind };

    const pending = { matchId, startAt, kind, retryTimer: null, timeoutTimer: null };
    appState.pendingStart = pending;
    sendPeerMessage(payload);

    pending.retryTimer = setInterval(() => {
      if (appState.pendingStart !== pending) return;
      sendPeerMessage(payload);
    }, START_RESEND_MS);

    pending.timeoutTimer = setTimeout(() => {
      if (appState.pendingStart !== pending) return;
      clearPendingStart();
      // Do NOT start alone: reset ready states and ask to reconnect
      sendPeerMessage({ type: 'START_FAILED', matchId });
      appState.myReady = false;
      appState.oppReady = false;
      appState.myRematch = false;
      appState.oppRematch = false;
      showToast('시작 신호가 상대방에게 전달되지 않았어요. 연결이 불안정하니 두 분 모두 새로고침 후 다시 접속해 주세요. (한 명은 Wi-Fi, 다른 한 명은 LTE로 바꿔 보세요)', true, 6000);
      if (kind === 'rematch') {
        dom.btnRematch.disabled = false;
        dom.btnRematch.textContent = '🔁 한 판 더';
        dom.rematchStatus.textContent = '시작 신호가 전달되지 않았어요. 다시 [🔁 한 판 더]를 눌러 보세요.';
        dom.rematchStatus.classList.remove('hidden');
      } else {
        sendPeerMessage({ type: 'READY', ready: false });
        updateWaitingUI();
      }
    }, START_ACK_TIMEOUT_MS);

    if (kind === 'rematch') {
      dom.rematchStatus.textContent = '상대방 시작 확인 중...';
      dom.rematchStatus.classList.remove('hidden');
    } else {
      updateWaitingUI();
    }
  }

  function checkBothReadyAndStart() {
    if (appState.role === 'host' && appState.peerConnected && appState.myReady && appState.oppReady
        && screens.waiting.classList.contains('active')) {
      hostBeginStartHandshake('ready');
    }
  }

  function triggerRematchIfHost() {
    if (appState.role === 'host' && appState.myRematch && appState.oppRematch) {
      hostBeginStartHandshake('rematch');
    }
  }

  function updateRematchUI() {
    if (appState.mode !== 'multi') return;
    if (appState.myRematch) {
      dom.btnRematch.disabled = true;
      dom.btnRematch.textContent = appState.pendingStart ? '⏳ 시작 확인 중...' : '⏳ 상대방 기다리는 중...';
      if (!appState.oppRematch) {
        dom.rematchStatus.textContent = '상대방도 [🔁 한 판 더]를 누르면 바로 시작돼요!';
        dom.rematchStatus.classList.remove('hidden');
      }
    }
  }

  function goToWaitingRoom(notify) {
    stopGameLoop();
    clearPendingStart();
    clearTimeout(appState.finishWaitTimer);
    appState.myReady = false;
    appState.oppReady = false;
    appState.myRematch = false;
    appState.oppRematch = false;
    appState.myFinishData = null;
    appState.oppFinishData = null;
    appState.returnToWaiting = false;
    game.ended = true;
    game.running = false;
    if (notify) sendPeerMessage({ type: 'BACK_TO_WAITING' });
    showScreen('waiting');
    updateWaitingUI();
    if (dom.waitingNicknameInput) dom.waitingNicknameInput.value = dom.nicknameInput.value;
  }

  function handlePeerDisconnected(reason) {
    if (!appState.peerConnected && !appState.peer) return;
    appState.peerConnected = false;
    appState.oppReady = false;
    appState.conn = null;
    clearPendingStart();

    if (screens.waiting.classList.contains('active')) {
      showToast(reason, true);
      updateWaitingUI();
      if (appState.role === 'guest') {
        cleanupPeer();
        showScreen('lobby');
      }
    } else if (screens.game.classList.contains('active') && !game.ended) {
      game.running = false;
      game.dragging = false;
      dom.disconnectReason.textContent = reason;
      dom.disconnectOverlay.classList.remove('hidden');
      showToast('상대방 연결이 끊겼습니다.', true);
    } else if (isOnResultScreen()) {
      showToast('상대방이 나갔습니다.', true);
      dom.btnRematch.disabled = true;
      if (dom.btnBackWaiting) dom.btnBackWaiting.disabled = true;
      dom.rematchStatus.textContent = '상대방과 연결이 종료되어 재경기를 시작할 수 없습니다.';
      dom.rematchStatus.classList.remove('hidden');
    }
  }

  function readLobbyNickname(fallback) {
    const nick = sanitizeNickname(dom.nicknameInput.value, fallback);
    appState.myNickname = nick;
    saveProfile();
    return nick;
  }

  function createRoom(retryCount = 0) {
    if (typeof Peer === 'undefined') {
      showToast('PeerJS 라이브러리를 불러오지 못했습니다. 네트워크를 확인해 주세요.', true);
      return;
    }
    cleanupPeer();
    appState.mode = 'multi';
    appState.role = 'host';
    readLobbyNickname('플레이어 1');
    appState.oppNickname = '플레이어 2';
    appState.roomCode = generateRoomCode();

    showScreen('waiting');
    dom.connectionStatusText.textContent = '방 생성 중...';
    if (dom.waitingNicknameInput) dom.waitingNicknameInput.value = dom.nicknameInput.value;
    updateWaitingUI();

    const peerId = `${PEER_PREFIX}${appState.roomCode}`;
    const peer = new Peer(peerId, PEER_OPTIONS);
    appState.peer = peer;

    peer.on('open', () => {
      if (appState.peer !== peer) return;
      dom.connectionStatusText.textContent = '방이 열렸습니다! 상대방 접속 대기 중...';
    });

    peer.on('connection', (conn) => {
      if (appState.peer !== peer) { conn.close(); return; }
      if (appState.conn && appState.conn.open) {
        conn.close();
        return;
      }
      bindConnection(conn);
    });

    peer.on('error', (err) => {
      if (appState.peer !== peer) return;
      console.warn('Host Peer error:', err);
      if (err.type === 'unavailable-id' && retryCount < 4) {
        createRoom(retryCount + 1);
        return;
      }
      showToast(`연결 오류: ${err.type || '서버 접속 실패'}`, true);
      dom.connectionStatusText.textContent = '연결에 실패했습니다. 다시 시도해 주세요.';
    });
  }

  function joinRoom(rawCode) {
    if (typeof Peer === 'undefined') {
      showToast('PeerJS 라이브러리를 불러오지 못했습니다. 네트워크를 확인해 주세요.', true);
      return;
    }
    const code = String(rawCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) {
      showToast('4자리 방 코드를 정확히 입력해 주세요.', true);
      return;
    }

    cleanupPeer();
    appState.mode = 'multi';
    appState.role = 'guest';
    readLobbyNickname('플레이어 2');
    appState.oppNickname = '플레이어 1';
    appState.roomCode = code;

    showScreen('waiting');
    dom.connectionStatusText.textContent = `방 [${code}]에 접속 중...`;
    if (dom.waitingNicknameInput) dom.waitingNicknameInput.value = dom.nicknameInput.value;
    updateWaitingUI();

    const peer = new Peer(undefined, PEER_OPTIONS);
    appState.peer = peer;

    let connectTimeout = setTimeout(() => {
      if (appState.peer === peer && !appState.peerConnected) {
        showToast('방을 찾을 수 없거나 응답이 없습니다. 방 코드와 방장 화면이 켜져 있는지 확인해 주세요.', true);
        cleanupPeer();
        showScreen('lobby');
      }
    }, 20000);

    peer.on('open', () => {
      if (appState.peer !== peer) return;
      const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
      conn.on('open', () => clearTimeout(connectTimeout));
      bindConnection(conn);
    });

    peer.on('error', (err) => {
      if (appState.peer !== peer) return;
      clearTimeout(connectTimeout);
      console.warn('Guest Peer error:', err);
      const msg = err.type === 'peer-unavailable'
        ? '존재하지 않는 방 코드입니다.'
        : `접속 오류: ${err.type || '네트워크 확인 필요'}`;
      showToast(msg, true);
      cleanupPeer();
      showScreen('lobby');
    });
  }

  function startAiMode() {
    cleanupPeer();
    appState.mode = 'ai';
    appState.role = 'host';
    readLobbyNickname('플레이어 1');
    appState.oppNickname = '컴퓨터 AI 🤖';
    appState.myFinishData = null;
    appState.oppFinishData = null;
    resetGameState();
    renderProfiles();
    showScreen('game');
    grantSecretItem();
    updateItemUI();
    updateSkillUI();
    startGameLoop();
    activateMatchClock(MATCH_DURATION);
    showToast('VS AI 대결 시작! 컴퓨터가 ~15초마다 방해를 보냅니다!', false, 2400);
  }

  // ==================== UI EVENT LISTENERS ====================
  function bindEvents() {
    // Profile: nickname inputs (lobby + waiting room)
    dom.nicknameInput.addEventListener('input', () => {
      setMyNickname(dom.nicknameInput.value, dom.nicknameInput);
    });
    if (dom.waitingNicknameInput) {
      dom.waitingNicknameInput.addEventListener('input', () => {
        setMyNickname(dom.waitingNicknameInput.value, dom.waitingNicknameInput);
      });
    }

    // Lobby
    dom.btnCreateRoom.addEventListener('click', () => {
      SoundEngine.unlock();
      createRoom();
    });

    dom.btnShowJoin.addEventListener('click', () => {
      SoundEngine.unlock();
      dom.joinPanel.classList.toggle('hidden');
      if (!dom.joinPanel.classList.contains('hidden')) {
        dom.roomCodeInput.focus();
      }
    });

    dom.btnJoinRoom.addEventListener('click', () => {
      SoundEngine.unlock();
      joinRoom(dom.roomCodeInput.value);
    });

    dom.roomCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        SoundEngine.unlock();
        joinRoom(dom.roomCodeInput.value);
      }
    });

    dom.btnPractice.addEventListener('click', () => {
      SoundEngine.unlock();
      startAiMode();
    });

    // Waiting Room
    dom.btnLeaveWaiting.addEventListener('click', () => {
      cleanupPeer();
      showScreen('lobby');
    });

    dom.btnCopyCode.addEventListener('click', async () => {
      const code = appState.roomCode;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        showToast(`방 코드 [${code}] 복사 완료!`);
      } catch (_) {
        showToast(`방 코드: ${code}`);
      }
    });

    dom.btnCopyLink.addEventListener('click', async () => {
      const code = appState.roomCode;
      if (!code) return;
      const url = buildInviteUrl(code);
      try {
        await navigator.clipboard.writeText(url);
        showToast('초대 링크 복사 완료! 친구에게 바로 보내세요.');
      } catch (_) {
        showToast(url);
      }
    });

    dom.btnReady.addEventListener('click', () => {
      if (!appState.peerConnected) return;
      SoundEngine.unlock();
      appState.myReady = !appState.myReady;
      sendPeerMessage({ type: 'READY', ready: appState.myReady });
      updateWaitingUI();
      checkBothReadyAndStart();
    });

    // In-Game HUD & Practice Test Buttons
    if (dom.btnSkill) {
      dom.btnSkill.addEventListener('click', (e) => {
        e.stopPropagation();
        useSkill();
      });
      dom.btnSkill.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    if (dom.btnItem) {
      dom.btnItem.addEventListener('click', (e) => {
        e.stopPropagation();
        useHeldItem();
      });
      dom.btnItem.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    dom.btnMute.addEventListener('click', () => {
      SoundEngine.unlock();
      SoundEngine.toggleMute();
    });

    dom.btnGameExit.addEventListener('click', () => {
      stopGameLoop();
      cleanupPeer();
      showScreen('lobby');
    });

    dom.btnTestEat.addEventListener('click', () => {
      SoundEngine.unlock();
      enqueueGimmick('eat');
    });

    dom.btnTestRudolph.addEventListener('click', () => {
      SoundEngine.unlock();
      enqueueGimmick('rudolph');
    });

    dom.btnTestClarinet.addEventListener('click', () => {
      SoundEngine.unlock();
      enqueueGimmick('clarinet');
    });

    dom.btnTestFever.addEventListener('click', () => {
      SoundEngine.unlock();
      if (appState.mode !== 'ai' || !game.running) return;
      game.timeLeft = 20.0;
      game.matchEndAt = Date.now() + 20000;
      if (!game.feverActive) {
        game.feverActive = true;
        SoundEngine.fever();
        addPopup(WORLD_W / 2, 210, '🔥 FEVER TIME x2! 🔥', '#ff9100', 28);
        spawnBurst(WORLD_W / 2, 210, 24, ['#ffd54f', '#ff5252', '#ff9100', '#ffffff'], 80, 230);
      }
      updateHud();
    });

    // Disconnect modal buttons
    dom.btnDcResult.addEventListener('click', () => {
      appState.myFinishData = buildMyFinishPayload();
      showResultScreen();
    });

    dom.btnDcLobby.addEventListener('click', () => {
      stopGameLoop();
      cleanupPeer();
      showScreen('lobby');
    });

    // Result Screen buttons
    dom.btnRematch.addEventListener('click', () => {
      SoundEngine.unlock();
      if (appState.mode === 'ai') {
        startAiMode();
        return;
      }
      if (!appState.conn || !appState.conn.open) {
        showToast('상대방과 연결이 끊겨 재경기할 수 없습니다.', true);
        return;
      }
      if (appState.myRematch) return;
      appState.myRematch = true;
      sendPeerMessage({ type: 'REMATCH' });

      if (appState.oppRematch) {
        if (appState.role === 'host') {
          triggerRematchIfHost();
        } else {
          dom.rematchStatus.textContent = '곧 다음 판이 시작됩니다...';
          dom.rematchStatus.classList.remove('hidden');
        }
      }
      updateRematchUI();
    });

    if (dom.btnBackWaiting) {
      dom.btnBackWaiting.addEventListener('click', () => {
        SoundEngine.unlock();
        if (appState.mode !== 'multi') return;
        if (!appState.conn || !appState.conn.open) {
          showToast('상대방과 연결이 끊겨 대기실로 돌아갈 수 없습니다. 로비로 나가 주세요.', true);
          return;
        }
        goToWaitingRoom(true);
      });
    }

    dom.btnBackLobby.addEventListener('click', () => {
      stopGameLoop();
      cleanupPeer();
      showScreen('lobby');
    });

    // Canvas Pointer Events (Unified Mouse + Touch drag)
    const c = dom.gameCanvas;
    c.addEventListener('pointerdown', onCanvasPointerDown);
    c.addEventListener('pointermove', onCanvasPointerMove);
    c.addEventListener('pointerup', onCanvasPointerUp);
    c.addEventListener('pointercancel', onCanvasPointerUp);

    // Prevent pull-to-refresh / pinch zoom on mobile browsers
    document.addEventListener('touchmove', (e) => {
      if (screens.game.classList.contains('active')) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  function checkUrlRoomParam() {
    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get('room') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(roomParam)) {
      dom.roomCodeInput.value = roomParam;
      dom.joinPanel.classList.remove('hidden');
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (_) {}
      // Do not auto-join: let the invited player choose a nickname & character first.
      showToast(`초대받은 방 [${roomParam}] · 닉네임과 캐릭터를 고른 뒤 [입장]을 눌러 주세요!`, false, 4200);
      try { dom.nicknameInput.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  // ==================== BOOTSTRAP ====================
  function applyFeatureSwitches() {
    if (!ENABLE_STREAK_ATTACK) {
      document.querySelectorAll('.tip-streak').forEach((el) => el.classList.add('hidden'));
      const row = document.getElementById('hud-gauge-row');
      if (row) row.classList.add('no-attack-gauge');
    }
    if (!ENABLE_ITEMS) document.querySelectorAll('.tip-items').forEach((el) => el.classList.add('hidden'));
    if (!ENABLE_SKILLS) document.querySelectorAll('.tip-skills').forEach((el) => el.classList.add('hidden'));
  }

  function init() {
    applyFeatureSwitches();
    loadSavedProfile();
    buildPickers();
    bindEvents();
    renderProfiles();
    resizeBgSnow();
    resizeGameCanvas();
    requestAnimationFrame(tickBgSnow);
    checkUrlRoomParam();
  }

  init();
})();
