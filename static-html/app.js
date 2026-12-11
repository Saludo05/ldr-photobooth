/**
 * ============================================================================
 * FIREBASE CONFIGURATION (OPTIONAL — PLUG IN YOUR FIREBASE PROJECT LATER)
 * ============================================================================
 * Leave `apiKey` empty ("") to test locally across two browser tabs using
 * BroadcastChannel. Once you create a Firebase project + Firestore database,
 * paste your firebaseConfig below and the app will automatically use
 * Firestore (`rooms/{pin}`) for Room PINs, WebRTC signaling, and sync!
 */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB2cwijfTNQN8Jpw_mb31HjOYiofAohDmU",
  authDomain: "ldr-photo-booth.firebaseapp.com",
  databaseURL: "https://ldr-photo-booth-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ldr-photo-booth",
  storageBucket: "ldr-photo-booth.firebasestorage.app",
  messagingSenderId: "942785336998",
  appId: "1:942785336998:web:691f2d3e86b8a9b4f78667",
  measurementId: "G-38XMYCXQVJ",
};

const USE_FIREBASE = Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.databaseURL);
let rtdb = null;
if (USE_FIREBASE && typeof firebase !== "undefined") {
  firebase.initializeApp(FIREBASE_CONFIG);
  rtdb = firebase.database();
  try {
    if (typeof firebase.analytics === "function") {
      firebase.analytics();
    }
  } catch {
    // Ignore analytics errors in unsupported environments
  }
}

// ============================================================================
// CONSTANTS & FILTERS
// ============================================================================
const ROMANTIC_PREFIXES = ["LOVE", "KISS", "HUGS", "MOON", "STAR", "ROSE", "DEAR", "SOUL", "WARM", "HOME"];
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const BOOTH_FILTERS = [
  { id: "original", label: "Natural", cssFilter: "none", canvasFilter: "none" },
  {
    id: "vintage",
    label: "Vintage Film",
    cssFilter: "sepia(0.32) contrast(1.08) brightness(0.98) saturate(0.88)",
    canvasFilter: "sepia(0.32) contrast(1.08) brightness(0.98) saturate(0.88)",
    tintOverlay: "rgba(201, 158, 103, 0.08)",
  },
  {
    id: "bw",
    label: "Classic B&W",
    cssFilter: "grayscale(1) contrast(1.18) brightness(1.02)",
    canvasFilter: "grayscale(1) contrast(1.18) brightness(1.02)",
  },
  {
    id: "warm",
    label: "Golden Hour",
    cssFilter: "sepia(0.18) saturate(1.24) brightness(1.04) contrast(1.04)",
    canvasFilter: "sepia(0.18) saturate(1.24) brightness(1.04) contrast(1.04)",
    tintOverlay: "rgba(245, 180, 140, 0.09)",
  },
  {
    id: "rose",
    label: "Soft Rose",
    cssFilter: "saturate(1.08) contrast(0.96) brightness(1.05) hue-rotate(-6deg)",
    canvasFilter: "saturate(1.08) contrast(0.96) brightness(1.05) hue-rotate(-6deg)",
    tintOverlay: "rgba(217, 107, 120, 0.11)",
  },
  {
    id: "retro90s",
    label: "Retro '90s",
    cssFilter: "contrast(1.15) saturate(0.82) brightness(1.03) sepia(0.12)",
    canvasFilter: "contrast(1.15) saturate(0.82) brightness(1.03) sepia(0.12)",
    tintOverlay: "rgba(120, 155, 165, 0.08)",
  },
];

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

const POSE_PACKS = [
  {
    id: "romantic",
    name: "Sweet & Romantic",
    poses: ["Big Warm Smile 😊", "Blow a Kiss 😘", "Half-Heart Hands 🫶", "Dreamy Gaze ✨"],
  },
  {
    id: "playful",
    name: "Goofy & Playful",
    poses: ["Silly Face 😜", "Peace Signs ✌️", "Shocked Reaction 😲", "Finger Guns 👉"],
  },
  {
    id: "cozy",
    name: "Cozy Date Night",
    poses: ["Cheers with a Mug ☕", "Cheeky Wink 😉", "Chin Rest Pose 😌", "Group Hug Wave 👋"],
  },
  {
    id: "classic",
    name: "Classic Photobooth",
    poses: ["Say Cheese! 📸", "Look at Partner 👀", "Laugh Out Loud 😄", "Cute Pout 🥺"],
  },
];

const STRIP_THEMES = [
  { id: "cream", label: "Cream", bg: "#FFFDF9", border: "#E7D9CE", frameBg: "#F4ECE6", ink: "#2D2220", muted: "#7A635E" },
  { id: "blush", label: "Blush", bg: "#FCEBE8", border: "#F0C8C4", frameBg: "#F7DCD8", ink: "#2D2220", muted: "#8C5D5A" },
  { id: "midnight", label: "Midnight", bg: "#221B1A", border: "#4A3B38", frameBg: "#332927", ink: "#FAF4EE", muted: "#C9B4AE" },
  { id: "espresso", label: "Cocoa", bg: "#3B2D2A", border: "#634C47", frameBg: "#4E3C38", ink: "#FAF4EE", muted: "#D4BEB7" },
];

// ============================================================================
// APP STATE
// ============================================================================
const peerId = `peer_${Math.random().toString(36).slice(2, 9)}`;
let boothMode = "couple"; // "solo" | "couple" | "group"
let currentPin = null;
let isHost = false;
let partnerConnected = false;
let activeFilterId = "original";
let activeArEffect = "none"; // "none" | "dog" | "bunny" | "hearts" | "blush"
let activePosePackIndex = 0;
let activeStripThemeId = "cream";
let stripLayout = "vertical";
let countdownSeconds = 3;
let activeStickerPack = "none";
let customStripCaption = "";
let sessionRunning = false;
let micEnabled = true;
let camEnabled = true;

let localStream = null;
let cameraReady = false;
let currentFacingMode = "user"; // "user" | "environment"
// Map<remotePeerId, { pc, cardEl, videoEl, tintEl, badgeEl, stream, pendingIce, name }>
const remotePeers = new Map();
let capturedFrames = [];
let latestStripPng = null;

// Session Video Recording state
let recordSessionEnabled = true;
let mediaRecorder = null;
let recordedChunks = [];
let recordedVideoUrl = null;
let recordingAnimId = null;
let recordingAudioCtx = null;
let recordingOverlayState = { shotText: "", countdownText: "", poseText: "", flashAlpha: 0 };

// Signaling transport (BroadcastChannel or Firebase Realtime Database)
let broadcastChannel = null;
let rtdbListeners = [];

// ============================================================================
// DOM ELEMENTS
// ============================================================================
const landingView = document.getElementById("landing-view");
const roomView = document.getElementById("room-view");
const syncModeLabel = document.getElementById("sync-mode-label");
const nicknameInput = document.getElementById("nickname-input");
const createRoomBtn = document.getElementById("create-room-btn");
const joinRoomForm = document.getElementById("join-room-form");
const joinCodeInput = document.getElementById("join-code-input");
const landingError = document.getElementById("landing-error");
const createdRoomBox = document.getElementById("created-room-box");
const createdRoomCode = document.getElementById("created-room-code");
const createdRoomLink = document.getElementById("created-room-link");
const copyCreatedLinkBtn = document.getElementById("copy-created-link-btn");
const enterCreatedRoomBtn = document.getElementById("enter-created-room-btn");

const leaveRoomBtn = document.getElementById("leave-room-btn");
const roomPinDisplay = document.getElementById("room-pin-display");
const connectionPill = document.getElementById("connection-pill");
const connectionDot = document.getElementById("connection-dot");
const connectionText = document.getElementById("connection-text");
const copyRoomLinkBtn = document.getElementById("copy-room-link-btn");
const showQrBtn = document.getElementById("show-qr-btn");
const qrInviteBox = document.getElementById("qr-invite-box");
const qrInviteImg = document.getElementById("qr-invite-img");
const qrPinText = document.getElementById("qr-pin-text");
const closeQrBtn = document.getElementById("close-qr-btn");
const floatingReactionsLayer = document.getElementById("floating-reactions-layer");
const timerBar = document.getElementById("timer-bar");
const reactionBar = document.getElementById("reaction-bar");
const stripCaptionInput = document.getElementById("strip-caption-input");
const stickerBar = document.getElementById("sticker-bar");
const shareStripBtn = document.getElementById("share-strip-btn");
const cameraErrorBox = document.getElementById("camera-error-box");
const cameraErrorText = document.getElementById("camera-error-text");
const retryCameraBtn = document.getElementById("retry-camera-btn");

const boothModeBar = document.getElementById("booth-mode-bar");
const soloStartBox = document.getElementById("solo-start-box");
const startSoloBtn = document.getElementById("start-solo-btn");
const multiRoomActions = document.getElementById("multi-room-actions");
const videoStageGrid = document.getElementById("video-stage-grid");
const localVideo = document.getElementById("local-video");
const localArCanvas = document.getElementById("local-ar-canvas");
const arEffectBar = document.getElementById("ar-effect-bar");
const localTint = document.getElementById("local-tint");
const localNameBadge = document.getElementById("local-name-badge");
const remoteVideosContainer = document.getElementById("remote-videos-container");
const waitingCard = document.getElementById("waiting-card");
const waitingTitle = document.getElementById("waiting-title");
const waitingPinText = document.getElementById("waiting-pin-text");
const toggleMicBtn = document.getElementById("toggle-mic-btn");
const toggleCamBtn = document.getElementById("toggle-cam-btn");
const flipCamBtn = document.getElementById("flip-cam-btn");

const countdownOverlay = document.getElementById("countdown-overlay");
const shotIndicator = document.getElementById("shot-indicator");
const activePosePrompt = document.getElementById("active-pose-prompt");
const countdownNumber = document.getElementById("countdown-number");
const poseBreakBanner = document.getElementById("pose-break-banner");
const nextPoseHint = document.getElementById("next-pose-hint");
const posePackName = document.getElementById("pose-pack-name");
const poseSuggestionPreview = document.getElementById("pose-suggestion-preview");
const shufflePosesBtn = document.getElementById("shuffle-poses-btn");
const stripThemeBar = document.getElementById("strip-theme-bar");
const flashOverlay = document.getElementById("flash-overlay");
const filterBar = document.getElementById("filter-bar");
const toggleRecordBtn = document.getElementById("toggle-record-btn");
const recordToggleDot = document.getElementById("record-toggle-dot");
const recordToggleLabel = document.getElementById("record-toggle-label");
const recordingBadge = document.getElementById("recording-badge");
const recordedVideoBox = document.getElementById("recorded-video-box");
const recordedVideoPlayer = document.getElementById("recorded-video-player");
const downloadVideoBtn = document.getElementById("download-video-btn");
const startSessionBtn = document.getElementById("start-session-btn");
const startSessionLabel = document.getElementById("start-session-label");

const memoryPinLabel = document.getElementById("memory-pin-label");
const memoryCountBadge = document.getElementById("memory-count-badge");
const memoryEmpty = document.getElementById("memory-empty");
const memoryGrid = document.getElementById("memory-grid");

const stripModal = document.getElementById("strip-modal");
const closeStripModalBtn = document.getElementById("close-strip-modal-btn");
const stripPreviewImg = document.getElementById("strip-preview-img");
const modalPinLabel = document.getElementById("modal-pin-label");
const stripLayoutBar = document.getElementById("strip-layout-bar");
const downloadPngBtn = document.getElementById("download-png-btn");
const downloadJpgBtn = document.getElementById("download-jpg-btn");

// ============================================================================
// UTILITIES
// ============================================================================
function normalizePin(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

function isValidPin(pin) {
  return /^[A-Z0-9]{6}$/.test(pin);
}

function generatePin() {
  if (Math.random() < 0.65) {
    const prefix = ROMANTIC_PREFIXES[Math.floor(Math.random() * ROMANTIC_PREFIXES.length)];
    const c1 = CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    const c2 = CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return `${prefix}${c1}${c2}`;
  }
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function getInviteUrl(pin) {
  const url = new URL(window.location.href);
  url.searchParams.set("pin", pin);
  url.searchParams.set("mode", boothMode);
  return url.toString();
}

function showLandingError(msg) {
  if (!msg) {
    landingError.classList.add("hidden");
    return;
  }
  landingError.textContent = msg;
  landingError.classList.remove("hidden");
}

function playCountdownBeep(count) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(count === 1 ? 880 : 620, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore audio restrictions
  }
}

function playShutterSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch {
    // Ignore audio restrictions
  }
}

// ============================================================================
// SIGNALING LAYER (BROADCASTCHANNEL FALLBACK OR FIREBASE REALTIME DATABASE)
// ============================================================================
function getMaxPeersForMode() {
  if (boothMode === "solo") return 1;
  if (boothMode === "group") return 4;
  return 2;
}

function sendSignal(type, payload = {}, to = null) {
  if (boothMode === "solo") return;
  const message = { type, payload, sender: peerId, to, ts: Date.now() };
  if (USE_FIREBASE && rtdb && currentPin) {
    rtdb.ref(`rooms/${currentPin}/signals`).push(message).catch(() => {});
  } else if (broadcastChannel) {
    broadcastChannel.postMessage(message);
  }
}

async function connectSignaling(pin) {
  disconnectSignaling();
  if (boothMode === "solo") return;

  if (USE_FIREBASE && rtdb) {
    const roomRef = rtdb.ref(`rooms/${pin}`);
    const snap = await roomRef.child("meta").get();
    if (!snap.exists()) {
      await roomRef.child("meta").set({
        pin,
        mode: boothMode,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        filterId: "original",
      });
    }

    const joinTime = Date.now() - 2000;
    const signalsRef = roomRef.child("signals").orderByChild("ts").startAt(joinTime);
    const onChildAdded = (childSnap) => {
      const msg = childSnap.val();
      if (msg && msg.sender !== peerId && (!msg.to || msg.to === peerId)) {
        handleSignalMessage(msg);
      }
    };
    signalsRef.on("child_added", onChildAdded);
    rtdbListeners.push({ ref: signalsRef, event: "child_added", fn: onChildAdded });
  } else {
    broadcastChannel = new BroadcastChannel(`ldr_photobooth_${pin}`);
    broadcastChannel.onmessage = (event) => {
      const msg = event.data;
      if (msg && msg.sender !== peerId && (!msg.to || msg.to === peerId)) {
        handleSignalMessage(msg);
      }
    };
  }

  // Announce presence
  const myName = nicknameInput.value.trim() || "Partner";
  sendSignal("hello", { name: myName });
}

function disconnectSignaling() {
  if (broadcastChannel) {
    broadcastChannel.close();
    broadcastChannel = null;
  }
  for (const item of rtdbListeners) {
    item.ref.off(item.event, item.fn);
  }
  rtdbListeners = [];
}

async function handleSignalMessage(msg) {
  const { type, payload, sender } = msg;

  if (type === "hello") {
    if (remotePeers.size + 1 >= getMaxPeersForMode() && !remotePeers.has(sender)) {
      return;
    }
    const pc = createPeerConnection(sender, payload.name);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal(
      "webrtc-offer",
      { offer: offer.toJSON ? offer.toJSON() : offer, name: nicknameInput.value.trim() || "Partner" },
      sender
    );
  } else if (type === "webrtc-offer") {
    const pc = createPeerConnection(sender, payload.name);
    await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
    const entry = remotePeers.get(sender);
    if (entry) {
      for (const c of entry.pendingIce) {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      }
      entry.pendingIce = [];
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    sendSignal("webrtc-answer", { answer: answer.toJSON ? answer.toJSON() : answer }, sender);
  } else if (type === "webrtc-answer") {
    const entry = remotePeers.get(sender);
    if (!entry) return;
    await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
    for (const c of entry.pendingIce) {
      await entry.pc.addIceCandidate(new RTCIceCandidate(c));
    }
    entry.pendingIce = [];
  } else if (type === "webrtc-ice") {
    const entry = remotePeers.get(sender);
    if (!entry) return;
    if (!entry.pc.remoteDescription) {
      entry.pendingIce.push(payload.candidate);
    } else {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // Ignore late ICE candidate
      }
    }
  } else if (type === "filter-change") {
    applyFilter(payload.filterId, false);
  } else if (type === "pose-pack-change") {
    setPosePack(payload.index, false);
  } else if (type === "strip-theme-change") {
    setStripTheme(payload.themeId, false);
  } else if (type === "timer-change") {
    setCountdownSeconds(payload.seconds, false);
  } else if (type === "reaction") {
    spawnFloatingReaction(payload.emoji, false);
  } else if (type === "strip-saved") {
    renderMemoryLane(currentPin);
  } else if (type === "session-start") {
    runSynchronizedSession();
  } else if (type === "bye") {
    removeRemotePeer(sender);
  }
}

// ============================================================================
// WEBRTC & CAMERA
// ============================================================================
async function initCamera() {
  cameraErrorBox.classList.add("hidden");
  cameraErrorBox.classList.remove("flex");
  cameraReady = false;

  // 1. Ensure secure context & mediaDevices support
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    cameraErrorText.textContent =
      "Webcam requires HTTPS or http://localhost. Please open this page via http://localhost (e.g. npx serve static-html) or HTTPS.";
    cameraErrorBox.classList.remove("hidden");
    cameraErrorBox.classList.add("flex");
    updateStartButtonState();
    return false;
  }

  // 2. Check existing camera permission state if supported
  if (navigator.permissions && navigator.permissions.query) {
    try {
      const perm = await navigator.permissions.query({ name: "camera" });
      if (perm.state === "denied") {
        cameraErrorText.textContent =
          "Camera permission is blocked in your browser settings. Click the lock/camera icon in the address bar, set Camera to Allow, then click Allow Camera & Retry.";
        cameraErrorBox.classList.remove("hidden");
        cameraErrorBox.classList.add("flex");
        updateStartButtonState();
        return false;
      }
    } catch {
      // Some browsers don't support querying "camera" permission; proceed to getUserMedia
    }
  }

  // 3. Stop any previous tracks so the webcam isn't locked on retry
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }

  // 4. Request webcam with progressive fallbacks for maximum device compatibility
  const constraintsList = [
    { video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: currentFacingMode }, audio: true },
    { video: { facingMode: currentFacingMode }, audio: false },
    { video: true, audio: false },
  ];

  let stream = null;
  let lastError = null;
  for (const constraints of constraintsList) {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (constraints.audio === false) {
        micEnabled = false;
        toggleMicBtn.classList.add("bg-[#B8414F]");
      }
      break;
    } catch (err) {
      lastError = err;
      const errName = err && err.name ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        break;
      }
    }
  }

  if (!stream) {
    const name = lastError && lastError.name ? lastError.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      cameraErrorText.textContent =
        "Camera permission was denied. Please allow camera access in your browser's address bar and click Allow Camera & Retry.";
    } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      cameraErrorText.textContent =
        "No webcam was detected. Plug in or enable your camera and click Allow Camera & Retry.";
    } else if (name === "NotReadableError" || name === "TrackStartError") {
      cameraErrorText.textContent =
        "Your webcam is currently in use by another app (like Zoom, Teams, or OBS). Close it and click Allow Camera & Retry.";
    } else {
      cameraErrorText.textContent =
        "Could not access your webcam. Please check your camera permissions and click Allow Camera & Retry.";
    }
    cameraErrorBox.classList.remove("hidden");
    cameraErrorBox.classList.add("flex");
    updateStartButtonState();
    return false;
  }

  localStream = stream;
  camEnabled = true;
  toggleCamBtn.classList.remove("bg-[#B8414F]");

  // 5. Attach to local <video> and ensure playback starts
  localVideo.muted = true;
  localVideo.playsInline = true;
  localVideo.setAttribute("playsinline", "");
  localVideo.setAttribute("webkit-playsinline", "");
  localVideo.style.transform = currentFacingMode === "user" ? "scaleX(-1)" : "none";
  localVideo.srcObject = localStream;
  try {
    await localVideo.play();
  } catch {
    // Autoplay policy fallback
  }

  cameraReady = localStream.getVideoTracks().some((t) => t.readyState === "live");
  updateStartButtonState();

  // 6. Attach or replace tracks on all active RTCPeerConnections
  for (const entry of remotePeers.values()) {
    for (const track of localStream.getTracks()) {
      const existingSender = entry.pc
        .getSenders()
        .find((s) => s.track && s.track.kind === track.kind);
      if (existingSender) {
        await existingSender.replaceTrack(track);
      } else {
        entry.pc.addTrack(track, localStream);
      }
    }
  }

  return cameraReady;
}

function updateStartButtonState() {
  if (sessionRunning) {
    startSessionBtn.disabled = true;
    return;
  }
  if (!cameraReady) {
    startSessionBtn.disabled = true;
    startSessionLabel.textContent = "Allow Camera Permission First";
    return;
  }
  if (boothMode !== "solo" && remotePeers.size === 0) {
    startSessionBtn.disabled = true;
    startSessionLabel.textContent = boothMode === "group" ? "Waiting for Group to Start" : "Waiting for Partner to Start";
    return;
  }
  startSessionBtn.disabled = false;
  startSessionLabel.textContent = "Start Photobooth (4 Shots)";
}

function createPeerConnection(remotePeerId, remoteName = "Partner") {
  removeRemotePeer(remotePeerId);

  const pc = new RTCPeerConnection(RTC_CONFIG);
  if (localStream) {
    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  }

  const cardEl = document.createElement("div");
  cardEl.className = "relative aspect-[3/4] sm:aspect-[4/5] rounded-2xl overflow-hidden bg-[#241B19] border border-[#E5D6CC]";

  const videoEl = document.createElement("video");
  videoEl.autoplay = true;
  videoEl.playsInline = true;
  videoEl.setAttribute("playsinline", "");
  videoEl.setAttribute("webkit-playsinline", "");
  videoEl.className = "h-full w-full object-cover";

  const tintEl = document.createElement("div");
  tintEl.className = "hidden absolute inset-0 pointer-events-none";

  const badgeEl = document.createElement("div");
  badgeEl.className = "absolute bottom-3 left-3 rounded-full bg-[#2D2220]/70 backdrop-blur-sm px-3 py-1 text-xs text-[#FAF4EE] font-medium";
  badgeEl.textContent = remoteName || "Partner";

  const filter = BOOTH_FILTERS.find((f) => f.id === activeFilterId) || BOOTH_FILTERS[0];
  videoEl.style.filter = filter.cssFilter;
  if (filter.tintOverlay) {
    tintEl.style.backgroundColor = filter.tintOverlay;
    tintEl.classList.remove("hidden");
  }

  cardEl.appendChild(videoEl);
  cardEl.appendChild(tintEl);
  cardEl.appendChild(badgeEl);
  remoteVideosContainer.appendChild(cardEl);

  const entry = {
    pc,
    cardEl,
    videoEl,
    tintEl,
    badgeEl,
    stream: null,
    pendingIce: [],
    name: remoteName || "Partner",
  };
  remotePeers.set(remotePeerId, entry);

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      sendSignal("webrtc-ice", { candidate: event.candidate.toJSON() }, remotePeerId);
    }
  };

  pc.ontrack = (event) => {
    if (event.streams && event.streams[0]) {
      entry.stream = event.streams[0];
      videoEl.srcObject = event.streams[0];
      videoEl.play().catch(() => {});
    }
  };

  syncRoomLayoutUI();
  return pc;
}

function removeRemotePeer(remotePeerId) {
  const entry = remotePeers.get(remotePeerId);
  if (!entry) return;
  entry.pc.close();
  entry.cardEl.remove();
  remotePeers.delete(remotePeerId);
  syncRoomLayoutUI();
}

function closeAllPeerConnections() {
  for (const id of Array.from(remotePeers.keys())) {
    removeRemotePeer(id);
  }
}

function syncRoomLayoutUI() {
  const totalPeople = 1 + remotePeers.size;
  const maxPeople = getMaxPeersForMode();
  partnerConnected = boothMode === "solo" || remotePeers.size > 0;

  if (boothMode === "solo") {
    videoStageGrid.className = "relative grid grid-cols-1 max-w-2xl mx-auto w-full gap-4";
    waitingCard.classList.add("hidden");
    connectionPill.className =
      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200";
    connectionDot.className = "h-1.5 w-1.5 rounded-full bg-emerald-500";
    connectionText.textContent = "Solo Booth";
  } else {
    videoStageGrid.className = "relative grid grid-cols-2 gap-2.5 sm:gap-4";
    if (totalPeople >= maxPeople) {
      waitingCard.classList.add("hidden");
    } else {
      waitingCard.classList.remove("hidden");
      waitingTitle.textContent =
        boothMode === "group"
          ? `Waiting for friends (${totalPeople}/${maxPeople})...`
          : "Waiting for partner...";
    }

    if (remotePeers.size > 0) {
      connectionPill.className =
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200";
      connectionDot.className = "h-1.5 w-1.5 rounded-full bg-emerald-500";
      connectionText.textContent = `Connected (${totalPeople}/${maxPeople})`;
    } else {
      connectionPill.className =
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-[#FCEBE8] text-[#B84F5B] border border-[#F2D3CE]";
      connectionDot.className = "h-1.5 w-1.5 rounded-full bg-[#D96B78] animate-pulse";
      connectionText.textContent = `Waiting (1/${maxPeople})`;
    }
  }

  updateStartButtonState();
}

// ============================================================================
// FILTERS & SYNCHRONIZED 4-SHOT SESSION
// ============================================================================
function renderFilterButtons() {
  filterBar.innerHTML = `<span class="text-[11px] uppercase tracking-[0.16em] text-[#7A635E] font-medium shrink-0 mr-1">Filter:</span>`;
  BOOTH_FILTERS.forEach((f) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = f.label;
    btn.dataset.filterId = f.id;
    btn.className = `shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
      activeFilterId === f.id
        ? "bg-[#2D2220] text-[#FAF4EE]"
        : "bg-[#FAF4EE] text-[#5C4944] border border-[#E5D6CC] hover:border-[#D96B78]"
    }`;
    btn.addEventListener("click", () => {
      if (!sessionRunning) applyFilter(f.id, true);
    });
    filterBar.appendChild(btn);
  });
}

function applyFilter(filterId, broadcast = false) {
  activeFilterId = filterId;
  const filter = BOOTH_FILTERS.find((f) => f.id === filterId) || BOOTH_FILTERS[0];
  localVideo.style.filter = filter.cssFilter;
  if (filter.tintOverlay) {
    localTint.style.backgroundColor = filter.tintOverlay;
    localTint.classList.remove("hidden");
  } else {
    localTint.classList.add("hidden");
  }

  for (const entry of remotePeers.values()) {
    entry.videoEl.style.filter = filter.cssFilter;
    if (filter.tintOverlay) {
      entry.tintEl.style.backgroundColor = filter.tintOverlay;
      entry.tintEl.classList.remove("hidden");
    } else {
      entry.tintEl.classList.add("hidden");
    }
  }

  renderFilterButtons();
  if (broadcast) {
    sendSignal("filter-change", { filterId });
  }
}

function setPosePack(index, broadcast = false) {
  activePosePackIndex = ((index % POSE_PACKS.length) + POSE_PACKS.length) % POSE_PACKS.length;
  const pack = POSE_PACKS[activePosePackIndex];
  posePackName.textContent = pack.name;
  poseSuggestionPreview.textContent = pack.poses.map((p, i) => `${i + 1}. ${p}`).join("  ·  ");
  if (broadcast) {
    sendSignal("pose-pack-change", { index: activePosePackIndex });
  }
}

function renderStripThemes() {
  stripThemeBar.innerHTML = `<span class="text-[11px] uppercase tracking-[0.14em] text-[#7A635E]">Paper:</span>`;
  STRIP_THEMES.forEach((t) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = t.label;
    btn.className = `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium border transition cursor-pointer ${
      activeStripThemeId === t.id
        ? "border-[#D96B78] bg-[#FCEBE8] text-[#2D2220]"
        : "border-[#E5D6CC] bg-white text-[#7A635E] hover:border-[#D96B78]"
    }`;
    btn.innerHTML = `<span class="h-2.5 w-2.5 rounded-full border border-black/15" style="background:${t.bg}"></span>${t.label}`;
    btn.addEventListener("click", () => {
      if (!sessionRunning) setStripTheme(t.id, true);
    });
    stripThemeBar.appendChild(btn);
  });
}

function setStripTheme(themeId, broadcast = false) {
  activeStripThemeId = themeId;
  renderStripThemes();
  if (broadcast) {
    sendSignal("strip-theme-change", { themeId });
  }
}

function updateShotDots(completedCount) {
  document.querySelectorAll("[data-shot-dot]").forEach((dot) => {
    const idx = Number(dot.getAttribute("data-shot-dot"));
    if (idx <= completedCount) {
      dot.className = "h-2.5 w-2.5 rounded-full bg-[#D96B78] scale-110 transition-all";
    } else {
      dot.className = "h-2.5 w-2.5 rounded-full bg-[#E5D6CC] transition-all";
    }
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSynchronizedSession() {
  if (sessionRunning) return;
  sessionRunning = true;
  capturedFrames = [];
  startSessionBtn.disabled = true;
  updateShotDots(0);

  recordedVideoBox.classList.add("hidden");
  if (recordSessionEnabled) {
    startSessionRecording();
  }

  countdownOverlay.classList.remove("hidden");
  countdownOverlay.classList.add("flex");

  const pack = POSE_PACKS[activePosePackIndex];
  const totalShots = 4;
  for (let shot = 1; shot <= totalShots; shot++) {
    shotIndicator.textContent = `SHOT ${shot} OF ${totalShots}`;
    activePosePrompt.textContent = `Pose: ${pack.poses[shot - 1]}`;
    recordingOverlayState.shotText = `SHOT ${shot} OF ${totalShots}`;
    recordingOverlayState.poseText = pack.poses[shot - 1];
    startSessionLabel.textContent = `Taking Shot ${shot} of ${totalShots}...`;
    poseBreakBanner.classList.add("hidden");
    countdownNumber.classList.remove("hidden");

    for (let count = countdownSeconds; count >= 1; count--) {
      countdownNumber.textContent = String(count);
      recordingOverlayState.countdownText = String(count);
      playCountdownBeep(count);
      countdownNumber.classList.remove("animate-countdown-pop");
      void countdownNumber.offsetWidth;
      countdownNumber.classList.add("animate-countdown-pop");
      await sleep(1000);
    }

    // Flash + Simultaneous Capture
    countdownNumber.classList.add("hidden");
    recordingOverlayState.countdownText = "";
    recordingOverlayState.flashAlpha = 0.92;
    flashOverlay.classList.remove("hidden");
    flashOverlay.classList.add("animate-flash");
    playShutterSound();
    setTimeout(() => {
      flashOverlay.classList.add("hidden");
      flashOverlay.classList.remove("animate-flash");
    }, 380);

    capturedFrames.push(captureSimultaneousFrames());
    updateShotDots(shot);
    await sleep(450);

    if (shot < totalShots) {
      nextPoseHint.textContent = `Next up: ${pack.poses[shot]}`;
      recordingOverlayState.poseText = `Next: ${pack.poses[shot]}`;
      poseBreakBanner.classList.remove("hidden");
      await sleep(2000);
    }
  }

  countdownOverlay.classList.add("hidden");
  countdownOverlay.classList.remove("flex");
  sessionRunning = false;

  const videoBlobUrl = await stopSessionRecording();

  if (partnerConnected) {
    startSessionBtn.disabled = false;
    startSessionLabel.textContent = "Start Photobooth (4 Shots)";
  }

  if (capturedFrames.length > 0) {
    latestStripPng = await composePhotoboothStrip(capturedFrames, activeFilterId, currentPin, stripLayout);
    stripPreviewImg.src = latestStripPng;
    modalPinLabel.textContent = currentPin;

    if (videoBlobUrl) {
      recordedVideoPlayer.src = videoBlobUrl;
      recordedVideoBox.classList.remove("hidden");
    }

    stripModal.classList.remove("hidden");
    stripModal.classList.add("flex");

    saveStripToMemoryLane(currentPin, latestStripPng);
  }
}

// ============================================================================
// SESSION VIDEO RECORDING (DUAL-CAM CANVAS + MEDIARECORDER)
// ============================================================================
function startSessionRecording() {
  if (typeof MediaRecorder === "undefined") return;

  try {
    const recCanvas = document.createElement("canvas");
    recCanvas.width = 1280;
    recCanvas.height = 540;
    const ctx = recCanvas.getContext("2d");
    if (!ctx) return;

    const filter = BOOTH_FILTERS.find((f) => f.id === activeFilterId) || BOOTH_FILTERS[0];
    const theme = STRIP_THEMES.find((t) => t.id === activeStripThemeId) || STRIP_THEMES[0];

    const renderLoop = () => {
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, recCanvas.width, recCanvas.height);

      const pad = 20;
      const gap = 12;
      const allVideos = [
        { el: localVideo, mirror: currentFacingMode === "user" },
        ...Array.from(remotePeers.values()).map((p) => ({ el: p.videoEl, mirror: false })),
      ];
      const cols = allVideos.length <= 1 ? 1 : 2;
      const rows = Math.ceil(allVideos.length / cols);
      const areaW = recCanvas.width - pad * 2;
      const areaH = 440;
      const camW = (areaW - gap * (cols - 1)) / cols;
      const camH = (areaH - gap * (rows - 1)) / rows;

      // Draw all active video feeds (Solo, Couple, or Group)
      ctx.save();
      ctx.filter = filter.canvasFilter;
      allVideos.forEach((v, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const vx = pad + col * (camW + gap);
        const vy = pad + row * (camH + gap);
        if (v.el && v.el.readyState >= 2) {
          drawVideoCover(ctx, v.el, vx, vy, camW, camH, v.mirror);
          if (v.el === localVideo && activeArEffect !== "none" && localArCanvas && localArCanvas.width > 0) {
            ctx.drawImage(localArCanvas, vx, vy, camW, camH);
          }
        } else {
          ctx.fillStyle = theme.frameBg;
          ctx.fillRect(vx, vy, camW, camH);
        }
      });
      ctx.restore();

      if (filter.tintOverlay) {
        ctx.fillStyle = filter.tintOverlay;
        allVideos.forEach((_, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          ctx.fillRect(pad + col * (camW + gap), pad + row * (camH + gap), camW, camH);
        });
      }

      // Overlay shot / pose / countdown
      if (recordingOverlayState.shotText) {
        ctx.fillStyle = "rgba(45, 34, 32, 0.78)";
        ctx.fillRect(recCanvas.width / 2 - 80, pad + 14, 160, 28);
        ctx.fillStyle = "#FAF4EE";
        ctx.font = "600 14px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(recordingOverlayState.shotText, recCanvas.width / 2, pad + 33);
      }

      if (recordingOverlayState.countdownText) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
        ctx.font = "italic bold 110px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText(recordingOverlayState.countdownText, recCanvas.width / 2, pad + camH / 2 + 35);
      }

      if (recordingOverlayState.flashAlpha > 0.02) {
        ctx.fillStyle = `rgba(255, 255, 255, ${recordingOverlayState.flashAlpha})`;
        ctx.fillRect(0, 0, recCanvas.width, recCanvas.height);
        recordingOverlayState.flashAlpha *= 0.82;
      }

      // Footer bar
      ctx.fillStyle = theme.ink;
      ctx.font = "italic 600 24px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText("LDR Photobooth  ♥  Behind the Scenes", pad, recCanvas.height - 26);

      ctx.fillStyle = theme.muted;
      ctx.font = "500 14px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.fillText(
        `PIN ${currentPin || ""}  ·  ${recordingOverlayState.poseText || ""}`,
        recCanvas.width - pad,
        recCanvas.height - 27
      );

      recordingAnimId = requestAnimationFrame(renderLoop);
    };

    recordingAnimId = requestAnimationFrame(renderLoop);

    const canvasStream = recCanvas.captureStream(30);
    const combinedTracks = [...canvasStream.getVideoTracks()];

    // Mix local & remote audio if available
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        recordingAudioCtx = new AudioCtx();
        const dest = recordingAudioCtx.createMediaStreamDestination();
        let hasAudio = false;

        if (localStream && localStream.getAudioTracks().length > 0) {
          recordingAudioCtx.createMediaStreamSource(localStream).connect(dest);
          hasAudio = true;
        }
        for (const entry of remotePeers.values()) {
          if (entry.stream && entry.stream.getAudioTracks().length > 0) {
            recordingAudioCtx.createMediaStreamSource(entry.stream).connect(dest);
            hasAudio = true;
          }
        }
        if (hasAudio) {
          combinedTracks.push(...dest.stream.getAudioTracks());
        }
      }
    } catch {
      // Fallback to video-only recording
    }

    const mixedStream = new MediaStream(combinedTracks);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : MediaRecorder.isTypeSupported("video/mp4")
          ? "video/mp4"
          : "";

    recordedChunks = [];
    mediaRecorder = mimeType ? new MediaRecorder(mixedStream, { mimeType }) : new MediaRecorder(mixedStream);
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.start(250);

    recordingBadge.classList.remove("hidden");
    recordingBadge.classList.add("flex");
  } catch {
    // Gracefully skip if MediaRecorder fails
  }
}

function stopSessionRecording() {
  return new Promise((resolve) => {
    if (recordingAnimId) {
      cancelAnimationFrame(recordingAnimId);
      recordingAnimId = null;
    }
    recordingBadge.classList.add("hidden");
    recordingBadge.classList.remove("flex");

    if (recordingAudioCtx) {
      recordingAudioCtx.close().catch(() => {});
      recordingAudioCtx = null;
    }

    if (!mediaRecorder || mediaRecorder.state === "inactive") {
      resolve(null);
      return;
    }

    mediaRecorder.onstop = () => {
      if (recordedVideoUrl) {
        URL.revokeObjectURL(recordedVideoUrl);
      }
      const finalType = (mediaRecorder && mediaRecorder.mimeType) || "video/webm";
      const blob = new Blob(recordedChunks, { type: finalType });
      recordedVideoUrl = blob.size > 0 ? URL.createObjectURL(blob) : null;
      if (recordedVideoUrl) {
        recordedVideoPlayer.dataset.ext = finalType.includes("mp4") ? "mp4" : "webm";
      }
      mediaRecorder = null;
      resolve(recordedVideoUrl);
    };
    mediaRecorder.stop();
  });
}

// ============================================================================
// CANVAS API STRIP PROCESSING
// ============================================================================
function drawVideoCover(ctx, video, dx, dy, dw, dh, mirror) {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const targetRatio = dw / dh;
  const videoRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

function captureSimultaneousFrames() {
  const w = 600;
  const h = 750;
  const captureOne = (video, mirror, arCanvas = null) => {
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    drawVideoCover(ctx, video, 0, 0, w, h, mirror);
    if (arCanvas && arCanvas.width > 0 && arCanvas.height > 0) {
      ctx.drawImage(arCanvas, 0, 0, w, h);
    }
    return c.toDataURL("image/jpeg", 0.92);
  };

  const tiles = [
    captureOne(
      localVideo,
      currentFacingMode === "user",
      activeArEffect !== "none" ? localArCanvas : null
    ),
  ];
  if (boothMode !== "solo") {
    for (const entry of remotePeers.values()) {
      tiles.push(captureOne(entry.videoEl, false));
    }
  }
  return { tiles };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function composePhotoboothStrip(frames, filterId, pin, layout = "vertical") {
  const filter = BOOTH_FILTERS.find((f) => f.id === filterId) || BOOTH_FILTERS[0];
  const theme = STRIP_THEMES.find((t) => t.id === activeStripThemeId) || STRIP_THEMES[0];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const frameCount = Math.min(4, frames.length);
  const padding = 36;
  const frameGap = 20;
  const footerHeight = 108;

  // Compute frame slots: [{ frameIndex, x, y, pairW, pairH }]
  const slots = [];
  let cutLineX = null;

  if (layout === "horizontal") {
    const pairW = 420;
    const pairH = 340;
    canvas.width = padding * 2 + frameCount * pairW + (frameCount - 1) * frameGap;
    canvas.height = padding * 2 + pairH + footerHeight;
    for (let i = 0; i < frameCount; i++) {
      slots.push({ frameIndex: i, x: padding + i * (pairW + frameGap), y: padding, pairW, pairH });
    }
  } else if (layout === "grid2x2") {
    const pairW = 480;
    const pairH = 380;
    canvas.width = padding * 2 + pairW * 2 + frameGap;
    canvas.height = padding * 2 + pairH * 2 + frameGap + footerHeight;
    for (let i = 0; i < frameCount; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      slots.push({
        frameIndex: i,
        x: padding + col * (pairW + frameGap),
        y: padding + row * (pairH + frameGap),
        pairW,
        pairH,
      });
    }
  } else if (layout === "heroTrio") {
    const heroW = 860;
    const heroH = 540;
    const smallW = (heroW - frameGap * 2) / 3;
    const smallH = Math.round(smallW * 0.9);
    canvas.width = padding * 2 + heroW;
    canvas.height = padding * 2 + heroH + frameGap + smallH + footerHeight;
    if (frameCount >= 1) {
      slots.push({ frameIndex: 0, x: padding, y: padding, pairW: heroW, pairH: heroH });
    }
    for (let i = 1; i < frameCount; i++) {
      slots.push({
        frameIndex: i,
        x: padding + (i - 1) * (smallW + frameGap),
        y: padding + heroH + frameGap,
        pairW: smallW,
        pairH: smallH,
      });
    }
  } else if (layout === "twinStrip") {
    const pairW = 460;
    const pairH = 340;
    const stripGap = 48;
    canvas.width = padding * 2 + pairW * 2 + stripGap;
    canvas.height = padding * 2 + frameCount * pairH + (frameCount - 1) * frameGap + footerHeight;
    cutLineX = canvas.width / 2;
    for (let col = 0; col < 2; col++) {
      const baseX = padding + col * (pairW + stripGap);
      for (let i = 0; i < frameCount; i++) {
        slots.push({
          frameIndex: i,
          x: baseX,
          y: padding + i * (pairH + frameGap),
          pairW,
          pairH,
        });
      }
    }
  } else {
    // Classic 1x4 vertical (taller portrait-balanced frames)
    const pairW = 600;
    const pairH = 400;
    canvas.width = pairW + padding * 2;
    canvas.height = padding * 2 + frameCount * pairH + (frameCount - 1) * frameGap + footerHeight;
    for (let i = 0; i < frameCount; i++) {
      slots.push({ frameIndex: i, x: padding, y: padding + i * (pairH + frameGap), pairW, pairH });
    }
  }

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  const innerGap = 8;
  for (const slot of slots) {
    const frame = frames[slot.frameIndex];
    const tiles = frame.tiles || [frame.localDataUrl, frame.remoteDataUrl].filter(Boolean);
    const count = Math.max(1, tiles.length);

    ctx.fillStyle = theme.frameBg;
    ctx.fillRect(slot.x - 2, slot.y - 2, slot.pairW + 4, slot.pairH + 4);

    const drawTile = async (dataUrl, tx, ty, tw, th) => {
      if (!dataUrl) {
        ctx.fillStyle = theme.frameBg;
        ctx.fillRect(tx, ty, tw, th);
        ctx.fillStyle = theme.muted;
        ctx.font = "italic 18px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("Camera Off", tx + tw / 2, ty + th / 2);
        return;
      }
      const img = await loadImage(dataUrl);
      ctx.save();
      ctx.filter = filter.canvasFilter;
      ctx.drawImage(img, tx, ty, tw, th);
      ctx.restore();
      if (filter.tintOverlay) {
        ctx.fillStyle = filter.tintOverlay;
        ctx.fillRect(tx, ty, tw, th);
      }
    };

    if (count === 1) {
      await drawTile(tiles[0], slot.x, slot.y, slot.pairW, slot.pairH);
    } else if (count <= 3) {
      const subW = (slot.pairW - innerGap * (count - 1)) / count;
      for (let t = 0; t < count; t++) {
        await drawTile(tiles[t], slot.x + t * (subW + innerGap), slot.y, subW, slot.pairH);
      }
    } else {
      // 4 people: 2x2 grid inside each frame
      const subW = (slot.pairW - innerGap) / 2;
      const subH = (slot.pairH - innerGap) / 2;
      for (let t = 0; t < 4; t++) {
        const col = t % 2;
        const row = Math.floor(t / 2);
        await drawTile(
          tiles[t],
          slot.x + col * (subW + innerGap),
          slot.y + row * (subH + innerGap),
          subW,
          subH
        );
      }
    }
  }

  // Optional center cut line for Twin Strip
  if (cutLineX !== null) {
    ctx.save();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(cutLineX, 18);
    ctx.lineTo(cutLineX, canvas.height - 18);
    ctx.stroke();
    ctx.restore();
  }

  // Stickers overlay on strip
  if (activeStickerPack === "hearts") {
    ctx.font = "28px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#D96B78";
    ctx.fillText("♥", 26, 36);
    ctx.fillText("♥", canvas.width - 26, 36);
    ctx.fillText("♥", 26, canvas.height - 20);
    ctx.fillText("♥", canvas.width - 26, canvas.height - 20);
  } else if (activeStickerPack === "sparkles") {
    ctx.font = "24px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#C99E67";
    ctx.fillText("✦", 26, 36);
    ctx.fillText("✦", canvas.width - 26, 36);
    ctx.fillText("✨", 28, canvas.height - 22);
    ctx.fillText("✨", canvas.width - 28, canvas.height - 22);
  } else if (activeStickerPack === "tape") {
    ctx.save();
    ctx.fillStyle = "rgba(235, 211, 181, 0.78)";
    ctx.translate(canvas.width / 2, 16);
    ctx.rotate(-0.04);
    ctx.fillRect(-58, -10, 116, 22);
    ctx.restore();
  }

  const footerTop = canvas.height - footerHeight;
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(padding, footerTop + 14);
  ctx.lineTo(canvas.width - padding, footerTop + 14);
  ctx.stroke();
  ctx.restore();

  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  ctx.fillStyle = theme.ink;
  ctx.font = "italic 600 32px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(customStripCaption.trim() || "LDR Photobooth", padding, footerTop + 62);

  if (!customStripCaption.trim()) {
    ctx.fillStyle = "#D96B78";
    ctx.font = "24px Georgia, serif";
    ctx.fillText("♥", padding + 235, footerTop + 61);
  }

  ctx.fillStyle = theme.muted;
  ctx.font = "500 16px ui-monospace, monospace";
  ctx.textAlign = "right";
  ctx.fillText(
    `${boothMode === "solo" ? "SOLO" : `PIN ${pin}`}  ·  ${dateStr.toUpperCase()}`,
    canvas.width - padding,
    footerTop + 60
  );

  ctx.fillStyle = theme.muted;
  ctx.font = "13px ui-monospace, monospace";
  ctx.fillText("SNAP TOGETHER · MILES APART", canvas.width - padding, footerTop + 86);

  return canvas.toDataURL("image/png");
}

// ============================================================================
// MEMORY LANE (LOCALSTORAGE PER ROOM PIN)
// ============================================================================
function getMemoryKey(pin) {
  return `ldr_memory_lane_${pin}`;
}

function loadMemoryLane(pin) {
  try {
    const raw = localStorage.getItem(getMemoryKey(pin));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStripToMemoryLane(pin, dataUrl) {
  const entry = {
    id: `strip_${Date.now()}`,
    createdAt: new Date().toISOString(),
    imageDataUrl: dataUrl,
  };

  try {
    const items = loadMemoryLane(pin);
    items.unshift(entry);
    localStorage.setItem(getMemoryKey(pin), JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignore storage quota exceeded
  }

  if (USE_FIREBASE && rtdb && boothMode !== "solo") {
    rtdb
      .ref(`rooms/${pin}/strips`)
      .push(entry)
      .then(() => {
        sendSignal("strip-saved");
        renderMemoryLane(pin);
      })
      .catch(() => renderMemoryLane(pin));
  } else {
    renderMemoryLane(pin);
  }
}

async function renderMemoryLane(pin) {
  let strips = loadMemoryLane(pin);

  if (USE_FIREBASE && rtdb && boothMode !== "solo") {
    try {
      const snap = await rtdb.ref(`rooms/${pin}/strips`).limitToLast(20).get();
      if (snap.exists()) {
        const remoteList = [];
        snap.forEach((child) => {
          remoteList.push(child.val());
        });
        remoteList.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        strips = remoteList;
      }
    } catch {
      // Fallback to localStorage
    }
  }

  memoryPinLabel.textContent = boothMode === "solo" ? "SOLO" : pin;
  memoryCountBadge.textContent = `${strips.length} ${strips.length === 1 ? "strip" : "strips"}`;

  if (strips.length === 0) {
    memoryEmpty.classList.remove("hidden");
    memoryGrid.classList.add("hidden");
    return;
  }

  memoryEmpty.classList.add("hidden");
  memoryGrid.classList.remove("hidden");
  memoryGrid.innerHTML = "";

  strips.forEach((strip) => {
    const card = document.createElement("div");
    card.className = "rounded-2xl bg-[#FAF4EE] border border-[#EADCD3] p-2.5 flex flex-col gap-2 cursor-pointer";
    card.innerHTML = `
      <div class="aspect-[3/5] w-full overflow-hidden rounded-xl bg-white flex items-center justify-center">
        <img src="${strip.imageDataUrl}" alt="Memory strip" class="h-full w-full object-contain" />
      </div>
      <div class="flex items-center justify-between px-1">
        <span class="font-mono text-[10px] text-[#7A635E]">${new Date(strip.createdAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })}</span>
        <button type="button" class="rounded-lg p-1 text-[#7A635E] hover:text-[#D96B78] text-xs font-medium cursor-pointer">Download</button>
      </div>
    `;
    card.querySelector("button").addEventListener("click", (e) => {
      e.stopPropagation();
      triggerDownload(strip.imageDataUrl, `ldr-photobooth-${pin}-${strip.id}.png`);
    });
    memoryGrid.appendChild(card);
  });
}

function triggerDownload(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// ============================================================================
// NAVIGATION & EVENT LISTENERS
// ============================================================================
function setBoothMode(mode) {
  boothMode = mode === "solo" || mode === "group" ? mode : "couple";
  boothModeBar.querySelectorAll("[data-mode]").forEach((btn) => {
    const active = btn.getAttribute("data-mode") === boothMode;
    btn.className = `mode-btn rounded-xl border py-2.5 px-3 text-xs font-medium transition cursor-pointer ${
      active
        ? "bg-[#2D2220] text-[#FAF4EE] border-[#2D2220]"
        : "bg-white text-[#2D2220] border-[#E2D2C7] hover:border-[#D96B78]"
    }`;
  });

  if (boothMode === "solo") {
    soloStartBox.classList.remove("hidden");
    multiRoomActions.classList.add("hidden");
  } else {
    soloStartBox.classList.add("hidden");
    multiRoomActions.classList.remove("hidden");
  }
}

async function enterRoom(pin, modeOverride = null) {
  if (modeOverride) setBoothMode(modeOverride);

  currentPin = boothMode === "solo" ? "SOLO01" : normalizePin(pin);
  if (boothMode !== "solo" && !isValidPin(currentPin)) {
    showLandingError("Please enter a valid 6-character Room PIN (e.g., LOVE99).");
    return;
  }

  showLandingError(null);
  landingView.classList.add("hidden");
  roomView.classList.remove("hidden");
  roomView.classList.add("flex");

  roomPinDisplay.textContent = boothMode === "solo" ? "SOLO" : currentPin;
  waitingPinText.textContent = currentPin;
  localNameBadge.textContent = `${nicknameInput.value.trim() || "You"} (Local)`;
  copyRoomLinkBtn.classList.toggle("hidden", boothMode === "solo");
  showQrBtn.classList.toggle("hidden", boothMode === "solo");
  qrInviteBox.classList.add("hidden");
  qrInviteBox.classList.remove("flex");

  const url = new URL(window.location.href);
  if (boothMode === "solo") {
    url.searchParams.delete("pin");
    url.searchParams.set("mode", "solo");
  } else {
    url.searchParams.set("pin", currentPin);
    url.searchParams.set("mode", boothMode);
  }
  window.history.replaceState({}, "", url.toString());

  renderFilterButtons();
  renderStripThemes();
  setPosePack(0, false);
  updateShotDots(0);
  renderMemoryLane(currentPin);
  syncRoomLayoutUI();

  await initCamera();
  await connectSignaling(currentPin);
}

function leaveRoom() {
  sendSignal("bye");
  disconnectSignaling();
  closeAllPeerConnections();
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  cameraReady = false;
  currentPin = null;
  sessionRunning = false;

  const url = new URL(window.location.href);
  url.searchParams.delete("pin");
  url.searchParams.delete("mode");
  window.history.replaceState({}, "", url.toString());

  roomView.classList.add("hidden");
  roomView.classList.remove("flex");
  landingView.classList.remove("hidden");
}

boothModeBar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-mode]");
  if (!btn) return;
  setBoothMode(btn.getAttribute("data-mode"));
});

startSoloBtn.addEventListener("click", () => {
  enterRoom("SOLO01", "solo");
});

createRoomBtn.addEventListener("click", async () => {
  showLandingError(null);
  const pin = generatePin();
  createdRoomCode.textContent = pin;
  createdRoomLink.textContent = getInviteUrl(pin);
  createdRoomBox.classList.remove("hidden");
  createdRoomBox.dataset.pin = pin;

  if (USE_FIREBASE && rtdb) {
    try {
      await rtdb.ref(`rooms/${pin}/meta`).update({
        pin,
        createdAt: firebase.database.ServerValue.TIMESTAMP,
        filterId: "original",
      });
    } catch (err) {
      console.error("Realtime Database room creation error:", err);
      showLandingError("Room PIN generated, but Realtime Database write failed. Check your RTDB rules.");
    }
  }
});

copyCreatedLinkBtn.addEventListener("click", async () => {
  const pin = createdRoomBox.dataset.pin;
  if (!pin) return;
  await navigator.clipboard.writeText(getInviteUrl(pin)).catch(() => {});
  copyCreatedLinkBtn.querySelector("span").textContent = "Link Copied!";
  setTimeout(() => {
    copyCreatedLinkBtn.querySelector("span").textContent = "Copy Invite Link";
  }, 2000);
});

enterCreatedRoomBtn.addEventListener("click", () => {
  const pin = createdRoomBox.dataset.pin;
  if (pin) enterRoom(pin);
});

joinCodeInput.addEventListener("input", () => {
  joinCodeInput.value = normalizePin(joinCodeInput.value);
  showLandingError(null);
});

joinRoomForm.addEventListener("submit", (e) => {
  e.preventDefault();
  enterRoom(joinCodeInput.value);
});

leaveRoomBtn.addEventListener("click", leaveRoom);
retryCameraBtn.addEventListener("click", initCamera);
shufflePosesBtn.addEventListener("click", () => {
  if (!sessionRunning) setPosePack(activePosePackIndex + 1, true);
});

copyRoomLinkBtn.addEventListener("click", async () => {
  if (!currentPin) return;
  await navigator.clipboard.writeText(getInviteUrl(currentPin)).catch(() => {});
  copyRoomLinkBtn.querySelector("span").textContent = "Invite Link Copied!";
  setTimeout(() => {
    copyRoomLinkBtn.querySelector("span").textContent = "Copy Invite Link";
  }, 2000);
});

toggleMicBtn.addEventListener("click", () => {
  if (!localStream) return;
  micEnabled = !micEnabled;
  localStream.getAudioTracks().forEach((t) => (t.enabled = micEnabled));
  toggleMicBtn.classList.toggle("bg-[#B8414F]", !micEnabled);
});

toggleCamBtn.addEventListener("click", () => {
  if (!localStream) return;
  camEnabled = !camEnabled;
  localStream.getVideoTracks().forEach((t) => (t.enabled = camEnabled));
  toggleCamBtn.classList.toggle("bg-[#B8414F]", !camEnabled);
});

toggleRecordBtn.addEventListener("click", () => {
  if (sessionRunning) return;
  recordSessionEnabled = !recordSessionEnabled;
  toggleRecordBtn.setAttribute("aria-pressed", String(recordSessionEnabled));
  recordToggleLabel.textContent = recordSessionEnabled ? "Record Video: ON" : "Record Video: OFF";
  recordToggleDot.className = recordSessionEnabled
    ? "h-2.5 w-2.5 rounded-full bg-[#D96B78]"
    : "h-2.5 w-2.5 rounded-full bg-[#C5B6AF]";
});

flipCamBtn.addEventListener("click", async () => {
  if (sessionRunning) return;
  currentFacingMode = currentFacingMode === "user" ? "environment" : "user";
  await initCamera();
});

downloadVideoBtn.addEventListener("click", () => {
  if (recordedVideoUrl) {
    const ext = recordedVideoPlayer.dataset.ext || "webm";
    triggerDownload(recordedVideoUrl, `ldr-photobooth-bts-${currentPin}-${Date.now()}.${ext}`);
  }
});

startSessionBtn.addEventListener("click", async () => {
  if (!partnerConnected || sessionRunning) return;
  if (!cameraReady) {
    const ok = await initCamera();
    if (!ok) return;
  }
  sendSignal("session-start");
  runSynchronizedSession();
});

closeStripModalBtn.addEventListener("click", () => {
  stripModal.classList.add("hidden");
  stripModal.classList.remove("flex");
});

stripLayoutBar.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-layout]");
  if (!btn) return;
  const chosen = btn.getAttribute("data-layout");
  stripLayout = chosen;

  stripLayoutBar.querySelectorAll("[data-layout]").forEach((el) => {
    const active = el.getAttribute("data-layout") === chosen;
    const spanClass = el.getAttribute("data-layout") === "twinStrip" ? " sm:col-span-2" : "";
    el.className = `layout-btn rounded-xl border py-2 px-2.5 text-xs font-medium transition cursor-pointer${spanClass} ${
      active
        ? "bg-[#2D2220] text-[#FAF4EE] border-[#2D2220]"
        : "bg-white text-[#2D2220] border-[#E2D2C7]"
    }`;
  });

  if (capturedFrames.length > 0) {
    latestStripPng = await composePhotoboothStrip(capturedFrames, activeFilterId, currentPin, chosen);
    stripPreviewImg.src = latestStripPng;
  }
});

function setCountdownSeconds(seconds, broadcast = false) {
  countdownSeconds = [3, 5, 10].includes(Number(seconds)) ? Number(seconds) : 3;
  timerBar.querySelectorAll("[data-timer]").forEach((btn) => {
    const active = Number(btn.getAttribute("data-timer")) === countdownSeconds;
    btn.className = `timer-btn rounded-full px-2.5 py-0.5 text-[11px] font-mono border cursor-pointer ${
      active
        ? "border-[#D96B78] bg-[#FCEBE8] text-[#2D2220]"
        : "border-[#E5D6CC] bg-white text-[#7A635E]"
    }`;
  });
  if (broadcast) {
    sendSignal("timer-change", { seconds: countdownSeconds });
  }
}

function spawnFloatingReaction(emoji, broadcast = false) {
  const el = document.createElement("span");
  el.textContent = emoji;
  el.className = "animate-reaction-rise absolute bottom-4 text-2xl sm:text-3xl select-none";
  el.style.left = `${15 + Math.random() * 70}%`;
  floatingReactionsLayer.appendChild(el);
  setTimeout(() => el.remove(), 1950);
  if (broadcast) {
    sendSignal("reaction", { emoji });
  }
}

showQrBtn.addEventListener("click", () => {
  if (!currentPin) return;
  const invite = getInviteUrl(currentPin);
  qrInviteImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(invite)}`;
  qrPinText.textContent = currentPin;
  qrInviteBox.classList.remove("hidden");
  qrInviteBox.classList.add("flex");
});

closeQrBtn.addEventListener("click", () => {
  qrInviteBox.classList.add("hidden");
  qrInviteBox.classList.remove("flex");
});

timerBar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-timer]");
  if (!btn || sessionRunning) return;
  setCountdownSeconds(Number(btn.getAttribute("data-timer")), true);
});

reactionBar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-react]");
  if (!btn) return;
  spawnFloatingReaction(btn.getAttribute("data-react"), true);
});

stripCaptionInput.addEventListener("input", async () => {
  customStripCaption = stripCaptionInput.value;
  if (capturedFrames.length > 0) {
    latestStripPng = await composePhotoboothStrip(capturedFrames, activeFilterId, currentPin, stripLayout);
    stripPreviewImg.src = latestStripPng;
  }
});

stickerBar.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-sticker]");
  if (!btn) return;
  activeStickerPack = btn.getAttribute("data-sticker");
  stickerBar.querySelectorAll("[data-sticker]").forEach((el) => {
    const active = el.getAttribute("data-sticker") === activeStickerPack;
    el.className = `sticker-btn rounded-full px-3 py-1 text-[11px] font-medium border cursor-pointer ${
      active
        ? "border-[#D96B78] bg-[#FCEBE8] text-[#2D2220]"
        : "border-[#E2D2C7] bg-white text-[#7A635E]"
    }`;
  });
  if (capturedFrames.length > 0) {
    latestStripPng = await composePhotoboothStrip(capturedFrames, activeFilterId, currentPin, stripLayout);
    stripPreviewImg.src = latestStripPng;
  }
});

if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
  shareStripBtn.classList.remove("hidden");
  shareStripBtn.addEventListener("click", async () => {
    if (!latestStripPng) return;
    try {
      const res = await fetch(latestStripPng);
      const blob = await res.blob();
      const file = new File([blob], `ldr-photobooth-${currentPin}.png`, { type: "image/png" });
      await navigator.share({
        title: "LDR Photobooth Strip",
        text: "Our photobooth strip!",
        files: [file],
      });
    } catch {
      // User cancelled or file sharing unsupported
    }
  });
}

downloadPngBtn.addEventListener("click", () => {
  if (latestStripPng) triggerDownload(latestStripPng, `ldr-photobooth-${currentPin}-${Date.now()}.png`);
});

downloadJpgBtn.addEventListener("click", async () => {
  if (!latestStripPng) return;
  const img = await loadImage(latestStripPng);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFDF9";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  triggerDownload(c.toDataURL("image/jpeg", 0.94), `ldr-photobooth-${currentPin}-${Date.now()}.jpg`);
});

window.addEventListener("beforeunload", () => {
  if (currentPin) sendSignal("bye");
});

// ============================================================================
// SNAPCHAT-STYLE AR FACE FILTERS (MEDIAPIPE FACEMESH)
// ============================================================================
let faceMeshInstance = null;
let arAnimFrameId = null;
let arProcessing = false;
let latestFaceLandmarks = null;

function mapLandmarkToCanvas(lm, cw, ch) {
  const vw = localVideo.videoWidth || 640;
  const vh = localVideo.videoHeight || 480;
  const targetRatio = cw / ch;
  const videoRatio = vw / vh;

  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (videoRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  const rawX = lm.x * vw;
  const rawY = lm.y * vh;
  let nx = (rawX - sx) / sw;
  const ny = (rawY - sy) / sh;
  if (currentFacingMode === "user") {
    nx = 1 - nx;
  }
  return { x: nx * cw, y: ny * ch };
}

function drawDogFilter(ctx, lm, cw, ch) {
  const leftTemple = mapLandmarkToCanvas(lm[54], cw, ch);
  const rightTemple = mapLandmarkToCanvas(lm[284], cw, ch);
  const noseTip = mapLandmarkToCanvas(lm[1], cw, ch);
  const upperLip = mapLandmarkToCanvas(lm[13], cw, ch);
  const lowerLip = mapLandmarkToCanvas(lm[14], cw, ch);
  const chin = mapLandmarkToCanvas(lm[152], cw, ch);

  const faceW = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
  const angle = Math.atan2(rightTemple.y - leftTemple.y, rightTemple.x - leftTemple.x);
  const earW = faceW * 0.42;
  const earH = faceW * 0.62;

  // Left & Right Floppy Puppy Ears
  const drawEar = (anchor, side) => {
    ctx.save();
    ctx.translate(anchor.x, anchor.y - faceW * 0.08);
    ctx.rotate(angle + side * 0.35);
    ctx.fillStyle = "#8C583A";
    ctx.beginPath();
    ctx.ellipse(side * earW * 0.35, earH * 0.15, earW * 0.52, earH * 0.55, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#F4B4B8";
    ctx.beginPath();
    ctx.ellipse(side * earW * 0.32, earH * 0.18, earW * 0.26, earH * 0.34, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawEar(leftTemple, -1);
  drawEar(rightTemple, 1);

  // Cute Puppy Nose
  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#3A231B";
  ctx.beginPath();
  ctx.ellipse(0, 0, faceW * 0.14, faceW * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath();
  ctx.ellipse(-faceW * 0.04, -faceW * 0.03, faceW * 0.035, faceW * 0.02, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Animated Wagging Pink Dog Tongue
  const mouthOpen = Math.max(0, Math.hypot(lowerLip.x - upperLip.x, lowerLip.y - upperLip.y));
  const tongueLen = Math.max(faceW * 0.26, Math.min(faceW * 0.48, faceW * 0.26 + mouthOpen * 1.4));
  const tongueW = faceW * 0.15;
  const wag = Math.sin(Date.now() / 110) * 0.14;

  ctx.save();
  ctx.translate((upperLip.x + lowerLip.x) / 2, Math.min(chin.y, lowerLip.y));
  ctx.rotate(angle + wag);
  ctx.fillStyle = "#FF7E96";
  ctx.strokeStyle = "#E45A75";
  ctx.lineWidth = Math.max(2, faceW * 0.015);
  ctx.beginPath();
  ctx.moveTo(-tongueW, 0);
  ctx.lineTo(-tongueW * 0.85, tongueLen * 0.65);
  ctx.arc(0, tongueLen * 0.65, tongueW * 0.85, Math.PI, 0, true);
  ctx.lineTo(tongueW, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, tongueLen * 0.12);
  ctx.lineTo(0, tongueLen * 0.72);
  ctx.stroke();
  ctx.restore();
}

function drawBunnyFilter(ctx, lm, cw, ch) {
  const leftTemple = mapLandmarkToCanvas(lm[54], cw, ch);
  const rightTemple = mapLandmarkToCanvas(lm[284], cw, ch);
  const noseTip = mapLandmarkToCanvas(lm[1], cw, ch);
  const faceW = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
  const angle = Math.atan2(rightTemple.y - leftTemple.y, rightTemple.x - leftTemple.x);

  const drawEar = (anchor, tilt) => {
    ctx.save();
    ctx.translate(anchor.x, anchor.y - faceW * 0.15);
    ctx.rotate(angle + tilt);
    ctx.fillStyle = "#FFF9F5";
    ctx.strokeStyle = "#E8D5CD";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -faceW * 0.42, faceW * 0.14, faceW * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#F7BAC5";
    ctx.beginPath();
    ctx.ellipse(0, -faceW * 0.4, faceW * 0.07, faceW * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawEar(leftTemple, -0.15);
  drawEar(rightTemple, 0.15);

  ctx.save();
  ctx.translate(noseTip.x, noseTip.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#F28B9E";
  ctx.beginPath();
  ctx.ellipse(0, 0, faceW * 0.08, faceW * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeartCrownFilter(ctx, lm, cw, ch) {
  const topHead = mapLandmarkToCanvas(lm[10], cw, ch);
  const leftTemple = mapLandmarkToCanvas(lm[54], cw, ch);
  const rightTemple = mapLandmarkToCanvas(lm[284], cw, ch);
  const faceW = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
  const angle = Math.atan2(rightTemple.y - leftTemple.y, rightTemple.x - leftTemple.x);
  const bounce = Math.sin(Date.now() / 240) * (faceW * 0.03);

  ctx.save();
  ctx.translate(topHead.x, topHead.y - faceW * 0.24 + bounce);
  ctx.rotate(angle);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const spots = [-0.36, -0.18, 0, 0.18, 0.36];
  spots.forEach((off, i) => {
    ctx.font = `${Math.round(faceW * (i === 2 ? 0.22 : 0.16))}px Georgia, serif`;
    ctx.fillStyle = i % 2 === 0 ? "#E85D75" : "#F79AAE";
    ctx.fillText("♥", faceW * off, Math.abs(off) * faceW * 0.18);
  });
  ctx.restore();
}

function drawBlushFilter(ctx, lm, cw, ch) {
  const leftCheek = mapLandmarkToCanvas(lm[205], cw, ch);
  const rightCheek = mapLandmarkToCanvas(lm[425], cw, ch);
  const leftTemple = mapLandmarkToCanvas(lm[54], cw, ch);
  const rightTemple = mapLandmarkToCanvas(lm[284], cw, ch);
  const faceW = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
  const r = faceW * 0.16;

  [leftCheek, rightCheek].forEach((pt) => {
    const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
    grad.addColorStop(0, "rgba(242, 120, 145, 0.45)");
    grad.addColorStop(1, "rgba(242, 120, 145, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  });
}

function renderArCanvasLoop() {
  if (activeArEffect === "none") {
    if (localArCanvas) {
      const ctx = localArCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, localArCanvas.width, localArCanvas.height);
    }
    arAnimFrameId = null;
    return;
  }

  const rect = localVideo.getBoundingClientRect();
  const cw = Math.max(300, Math.round(rect.width));
  const ch = Math.max(375, Math.round(rect.height));
  if (localArCanvas.width !== cw || localArCanvas.height !== ch) {
    localArCanvas.width = cw;
    localArCanvas.height = ch;
  }

  const ctx = localArCanvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, cw, ch);
    if (latestFaceLandmarks) {
      if (activeArEffect === "dog") drawDogFilter(ctx, latestFaceLandmarks, cw, ch);
      else if (activeArEffect === "bunny") drawBunnyFilter(ctx, latestFaceLandmarks, cw, ch);
      else if (activeArEffect === "hearts") drawHeartCrownFilter(ctx, latestFaceLandmarks, cw, ch);
      else if (activeArEffect === "blush") drawBlushFilter(ctx, latestFaceLandmarks, cw, ch);
    }
  }

  if (faceMeshInstance && localVideo.readyState >= 2 && !arProcessing) {
    arProcessing = true;
    faceMeshInstance
      .send({ image: localVideo })
      .catch(() => {})
      .finally(() => {
        arProcessing = false;
      });
  }

  arAnimFrameId = requestAnimationFrame(renderArCanvasLoop);
}

function setArEffect(effectId) {
  activeArEffect = effectId;
  arEffectBar.querySelectorAll("[data-ar]").forEach((btn) => {
    const active = btn.getAttribute("data-ar") === activeArEffect;
    btn.className = `ar-btn shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
      active
        ? "bg-[#2D2220] text-[#FAF4EE]"
        : "bg-[#FAF4EE] text-[#5C4944] border border-[#E5D6CC] hover:border-[#D96B78]"
    }`;
  });

  if (activeArEffect === "none") {
    latestFaceLandmarks = null;
    if (arAnimFrameId) {
      cancelAnimationFrame(arAnimFrameId);
      arAnimFrameId = null;
    }
    const ctx = localArCanvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, localArCanvas.width, localArCanvas.height);
    return;
  }

  if (!faceMeshInstance && typeof FaceMesh !== "undefined") {
    faceMeshInstance = new FaceMesh({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
    });
    faceMeshInstance.setOptions({
      maxNumFaces: 1,
      refineLandmarks: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    faceMeshInstance.onResults((results) => {
      latestFaceLandmarks =
        results && results.multiFaceLandmarks && results.multiFaceLandmarks[0]
          ? results.multiFaceLandmarks[0]
          : null;
    });
  }

  if (!arAnimFrameId) {
    arAnimFrameId = requestAnimationFrame(renderArCanvasLoop);
  }
}

arEffectBar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-ar]");
  if (!btn || sessionRunning) return;
  setArEffect(btn.getAttribute("data-ar"));
});

// ============================================================================
// INITIALIZE
// ============================================================================
if (typeof lucide !== "undefined") {
  lucide.createIcons();
}

if (USE_FIREBASE) {
  syncModeLabel.textContent = "P2P Video · Firebase PIN Sync";
}

const urlParams = new URLSearchParams(window.location.search);
const initialMode = urlParams.get("mode");
const initialPin = normalizePin(urlParams.get("pin"));
if (initialMode === "solo") {
  enterRoom("SOLO01", "solo");
} else if (isValidPin(initialPin)) {
  enterRoom(initialPin, initialMode || "couple");
}
