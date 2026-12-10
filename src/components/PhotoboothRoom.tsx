"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Copy,
  Check,
  Heart,
  Sparkles,
  ArrowLeft,
  AlertCircle,
  RefreshCw,
  Users,
} from "lucide-react";
import { BOOTH_FILTERS, getBoothFilter } from "@/lib/filters";
import {
  captureSimultaneousFrames,
  composePhotoboothStrip,
  type CapturedCoupleFrame,
} from "@/lib/stripCanvas";
import type { SavedStrip } from "@/lib/stripStorage";
import { StripPreviewModal } from "./StripPreviewModal";
import { MemoryLane } from "./MemoryLane";

interface PeerInfo {
  socketId: string;
  name: string;
  isHost: boolean;
}

interface SessionState {
  status: "idle" | "countdown" | "capture" | "break" | "complete";
  shot: number;
  totalShots: number;
  count: number;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

function playShutterSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    // Ignore audio context restrictions
  }
}

export function PhotoboothRoom({ roomCode }: { roomCode: string }) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const capturedFramesRef = useRef<CapturedCoupleFrame[]>([]);
  const isHostRef = useRef<boolean>(false);
  const filterIdRef = useRef<string>("original");
  const layoutRef = useRef<"vertical" | "horizontal">("vertical");

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [roomFull, setRoomFull] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [filterId, setFilterId] = useState("original");
  const [sessionState, setSessionState] = useState<SessionState>({
    status: "idle",
    shot: 0,
    totalShots: 4,
    count: 0,
  });
  const [showFlash, setShowFlash] = useState(false);

  // Strip preview & Memory Lane state
  const [stripModalOpen, setStripModalOpen] = useState(false);
  const [stripDataUrl, setStripDataUrl] = useState<string | null>(null);
  const [stripLayout, setStripLayout] = useState<"vertical" | "horizontal">("vertical");
  const [isSavingStrip, setIsSavingStrip] = useState(false);
  const [savedToMemoryLane, setSavedToMemoryLane] = useState(false);
  const [memoryStrips, setMemoryStrips] = useState<SavedStrip[]>([]);
  const [loadingMemory, setLoadingMemory] = useState(true);

  useEffect(() => {
    filterIdRef.current = filterId;
  }, [filterId]);

  useEffect(() => {
    layoutRef.current = stripLayout;
  }, [stripLayout]);

  const fetchMemoryLane = useCallback(async () => {
    try {
      const res = await fetch(`/api/strips/${encodeURIComponent(roomCode)}`);
      if (res.ok) {
        const data = await res.json();
        setMemoryStrips(data.strips ?? []);
      }
    } catch {
      // Ignore transient fetch errors
    } finally {
      setLoadingMemory(false);
    }
  }, [roomCode]);

  const initCamera = useCallback(async () => {
    setCameraError(null);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: "user" },
          audio: true,
        });
      } catch {
        // Fallback to video-only if mic is unavailable
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: "user" },
          audio: false,
        });
        setMicEnabled(false);
      }

      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Attach tracks if peer connection already exists
      const pc = peerConnectionRef.current;
      if (pc) {
        stream.getTracks().forEach((track) => {
          const alreadyAdded = pc.getSenders().some((s) => s.track?.kind === track.kind);
          if (!alreadyAdded) {
            pc.addTrack(track, stream);
          }
        });
      }
      return stream;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setCameraError(
          "Camera access was denied. Please allow camera permissions in your browser's address bar and click Try Again."
        );
      } else if (name === "NotFoundError") {
        setCameraError(
          "No webcam was detected on this device. Connect a camera and click Try Again."
        );
      } else {
        setCameraError(
          "Could not start your camera. Make sure no other app is using it, then click Try Again."
        );
      }
      return null;
    }
  }, []);

  const closePeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    pendingIceRef.current = [];
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const createPeerConnection = useCallback(
    (socket: Socket) => {
      closePeerConnection();
      const pc = new RTCPeerConnection(RTC_CONFIG);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("webrtc-ice-candidate", {
            roomCode,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      peerConnectionRef.current = pc;
      return pc;
    },
    [closePeerConnection, roomCode]
  );

  useEffect(() => {
    let mounted = true;
    fetchMemoryLane();

    const setup = async () => {
      await initCamera();
      if (!mounted) return;

      const socket = io();
      socketRef.current = socket;

      const nickname =
        typeof window !== "undefined" ? sessionStorage.getItem("ldr_nickname") || "" : "";

      socket.on("connect", () => {
        socket.emit("join-room", { roomCode, name: nickname });
      });

      socket.on(
        "room-joined",
        (data: { isHost: boolean; peers: PeerInfo[]; filterId: string }) => {
          setIsHost(data.isHost);
          isHostRef.current = data.isHost;
          setPeers(data.peers);
          if (data.filterId) setFilterId(data.filterId);
        }
      );

      socket.on("room-full", () => {
        setRoomFull(true);
      });

      socket.on("partner-joined", async (data: { peers: PeerInfo[] }) => {
        setPeers(data.peers);
        const pc = createPeerConnection(socket);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("webrtc-offer", { roomCode, offer });
      });

      socket.on("webrtc-offer", async ({ offer }: { offer: RTCSessionDescriptionInit }) => {
        const pc = createPeerConnection(socket);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        for (const candidate of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc-answer", { roomCode, answer });
      });

      socket.on("webrtc-answer", async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
        const pc = peerConnectionRef.current;
        if (!pc) return;
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        for (const candidate of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
        pendingIceRef.current = [];
      });

      socket.on(
        "webrtc-ice-candidate",
        async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
          const pc = peerConnectionRef.current;
          if (!pc || !pc.remoteDescription) {
            pendingIceRef.current.push(candidate);
            return;
          }
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // Ignore late ICE candidates
          }
        }
      );

      socket.on("partner-left", (data: { peers: PeerInfo[] }) => {
        setPeers(data.peers);
        const amHost = data.peers.some((p) => p.socketId === socket.id && p.isHost);
        setIsHost(amHost);
        isHostRef.current = amHost;
        setSessionState({ status: "idle", shot: 0, totalShots: 4, count: 0 });
        closePeerConnection();
      });

      socket.on("filter-changed", ({ filterId: newFilterId }: { filterId: string }) => {
        setFilterId(newFilterId);
      });

      socket.on("strip-saved", () => {
        fetchMemoryLane();
      });

      socket.on("session-state", async (state: SessionState) => {
        if (state.status === "countdown" && state.shot === 1 && state.count === 3) {
          capturedFramesRef.current = [];
          setSavedToMemoryLane(false);
        }

        setSessionState(state);

        if (state.status === "capture") {
          setShowFlash(true);
          playShutterSound();
          setTimeout(() => setShowFlash(false), 320);

          const frame = captureSimultaneousFrames(
            localVideoRef.current,
            remoteVideoRef.current
          );
          capturedFramesRef.current.push(frame);
        }

        if (state.status === "complete") {
          const frames = capturedFramesRef.current;
          if (frames.length > 0) {
            const composed = await composePhotoboothStrip({
              frames,
              filterId: filterIdRef.current,
              roomCode,
              layout: layoutRef.current,
            });
            setStripDataUrl(composed);
            setStripModalOpen(true);

            // Host saves the official strip once to Memory Lane
            if (isHostRef.current) {
              setIsSavingStrip(true);
              try {
                const res = await fetch(`/api/strips/${encodeURIComponent(roomCode)}`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    imageDataUrl: composed,
                    filterId: filterIdRef.current,
                    layout: layoutRef.current,
                  }),
                });
                if (res.ok) {
                  setSavedToMemoryLane(true);
                  socket.emit("strip-saved", { roomCode });
                  fetchMemoryLane();
                }
              } finally {
                setIsSavingStrip(false);
              }
            } else {
              setSavedToMemoryLane(true);
            }
          }
          setSessionState({ status: "idle", shot: 0, totalShots: 4, count: 0 });
        }
      });
    };

    setup();

    return () => {
      mounted = false;
      socketRef.current?.disconnect();
      closePeerConnection();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [closePeerConnection, createPeerConnection, fetchMemoryLane, initCamera, roomCode]);

  const handleFilterSelect = (id: string) => {
    setFilterId(id);
    socketRef.current?.emit("filter-change", { roomCode, filterId: id });
  };

  const handleStartSession = () => {
    if (peers.length < 2 || sessionState.status !== "idle") return;
    socketRef.current?.emit("session-start", { roomCode });
  };

  const handleChangeLayout = async (newLayout: "vertical" | "horizontal") => {
    setStripLayout(newLayout);
    if (capturedFramesRef.current.length > 0) {
      const composed = await composePhotoboothStrip({
        frames: capturedFramesRef.current,
        filterId,
        roomCode,
        layout: newLayout,
      });
      setStripDataUrl(composed);
    }
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    stream.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamEnabled(next);
  };

  const copyRoomLink = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const partnerConnected = peers.length >= 2;
  const activeFilter = getBoothFilter(filterId);
  const myPeer = peers.find((p) => p.socketId === socketRef.current?.id);
  const partnerPeer = peers.find((p) => p.socketId !== socketRef.current?.id);
  const sessionRunning = sessionState.status !== "idle";

  if (roomFull) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#FFFAF6] border border-[#EADCD3] p-8 text-center space-y-4 photo-shadow">
          <Users className="h-10 w-10 text-[#D96B78] mx-auto" />
          <h1 className="font-serif text-3xl font-semibold">This Booth is Full</h1>
          <p className="text-sm text-[#7A635E]">
            Room <span className="font-mono font-semibold">{roomCode}</span> already has two
            partners connected.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D2220] text-[#FAF4EE] px-5 py-2.5 text-sm font-medium"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col px-4 py-5 sm:px-8 lg:px-12 max-w-6xl mx-auto w-full gap-6">
      {/* White Flash Overlay */}
      <AnimatePresence>
        {showFlash && (
          <motion.div
            initial={{ opacity: 0.95 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="fixed inset-0 z-50 bg-white pointer-events-none"
          />
        )}
      </AnimatePresence>

      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFAF6] border border-[#EADCD3] hover:border-[#D96B78] px-3.5 py-1.5 text-xs font-medium text-[#2D2220] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Lobby</span>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-serif text-xl font-semibold text-[#2D2220]">
                Room{" "}
                <span className="font-mono text-[#D96B78] tracking-[0.15em]">{roomCode}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  partnerConnected
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-[#FCEBE8] text-[#B84F5B] border border-[#F2D3CE]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    partnerConnected ? "bg-emerald-500" : "bg-[#D96B78] animate-pulse"
                  }`}
                />
                {partnerConnected ? "Connected (2/2)" : "Waiting (1/2)"}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={copyRoomLink}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFAF6] border border-[#EADCD3] hover:border-[#D96B78] px-4 py-1.5 text-xs font-medium text-[#2D2220] transition cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span>Invite Link Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[#7A635E]" />
              <span>Copy Invite Link</span>
            </>
          )}
        </button>
      </header>

      {/* Camera Permission Error */}
      {cameraError && (
        <div className="rounded-2xl bg-[#FCE8EA] border border-[#F2C3C8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#B8414F] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#6E252E]">{cameraError}</p>
          </div>
          <button
            type="button"
            onClick={initCamera}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#B8414F] text-white px-4 py-2 text-xs font-medium cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try Again
          </button>
        </div>
      )}

      {/* Split-Screen Photobooth Stage */}
      <section className="relative rounded-3xl bg-[#FFFAF6] border border-[#EADCD3] p-4 sm:p-6 photo-shadow space-y-5">
        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Local Partner Video */}
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#241B19] border border-[#E5D6CC]">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{ filter: activeFilter.cssFilter, transform: "scaleX(-1)" }}
              className="h-full w-full object-cover"
            />
            {activeFilter.tintOverlay && (
              <div
                aria-hidden="true"
                style={{ backgroundColor: activeFilter.tintOverlay }}
                className="absolute inset-0 pointer-events-none"
              />
            )}
            <div className="absolute bottom-3 left-3 rounded-full bg-[#2D2220]/70 backdrop-blur-sm px-3 py-1 text-xs text-[#FAF4EE] font-medium">
              {myPeer?.name || "You"} (Local)
            </div>
            <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micEnabled ? "Mute microphone" : "Unmute microphone"}
                className="h-8 w-8 rounded-full bg-[#2D2220]/70 backdrop-blur-sm text-[#FAF4EE] flex items-center justify-center hover:bg-[#D96B78] transition cursor-pointer"
              >
                {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={toggleCam}
                aria-label={camEnabled ? "Turn off camera" : "Turn on camera"}
                className="h-8 w-8 rounded-full bg-[#2D2220]/70 backdrop-blur-sm text-[#FAF4EE] flex items-center justify-center hover:bg-[#D96B78] transition cursor-pointer"
              >
                {camEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Remote Partner Video */}
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#241B19] border border-[#E5D6CC]">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{ filter: activeFilter.cssFilter }}
              className={`h-full w-full object-cover transition-opacity duration-300 ${
                partnerConnected ? "opacity-100" : "opacity-0"
              }`}
            />
            {activeFilter.tintOverlay && partnerConnected && (
              <div
                aria-hidden="true"
                style={{ backgroundColor: activeFilter.tintOverlay }}
                className="absolute inset-0 pointer-events-none"
              />
            )}

            {partnerConnected ? (
              <div className="absolute bottom-3 left-3 rounded-full bg-[#2D2220]/70 backdrop-blur-sm px-3 py-1 text-xs text-[#FAF4EE] font-medium">
                {partnerPeer?.name || "Partner"}
              </div>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2D2220] to-[#3E2E2B] text-[#FAF4EE]">
                <motion.div
                  animate={{ scale: [1, 1.12, 1] }}
                  transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
                  className="h-14 w-14 rounded-full bg-[#D96B78]/20 border border-[#D96B78]/40 flex items-center justify-center mb-3"
                >
                  <Heart className="h-6 w-6 text-[#F5A8B2] fill-[#F5A8B2]" />
                </motion.div>
                <p className="font-serif text-2xl font-medium">Waiting for partner...</p>
                <p className="text-xs text-[#D7C7C1] mt-1.5 max-w-xs">
                  Share room code <span className="font-mono text-white">{roomCode}</span> or copy
                  the invite link above.
                </p>
              </div>
            )}
          </div>

          {/* Synchronized Countdown / Pose Overlay */}
          <AnimatePresence>
            {sessionRunning && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-[#2D2220]/30 backdrop-blur-[1px]"
              >
                <div className="rounded-full bg-[#2D2220]/80 text-[#FAF4EE] px-4 py-1 font-mono text-xs tracking-wider mb-3">
                  SHOT {sessionState.shot} OF {sessionState.totalShots}
                </div>

                {sessionState.status === "countdown" && (
                  <motion.div
                    key={sessionState.count}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 1.3, opacity: 0 }}
                    className="font-serif italic text-8xl sm:text-9xl font-bold text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
                  >
                    {sessionState.count}
                  </motion.div>
                )}

                {sessionState.status === "break" && (
                  <motion.div
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="rounded-2xl bg-[#FFFAF6]/95 px-6 py-3 text-center shadow-lg"
                  >
                    <p className="font-serif italic text-2xl font-semibold text-[#2D2220]">
                      Strike your next pose!
                    </p>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Controls: Filters & Start Photobooth */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pt-2 border-t border-[#EFE3DA]">
          {/* Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            <span className="text-[11px] uppercase tracking-[0.16em] text-[#7A635E] font-medium shrink-0 mr-1">
              Filter:
            </span>
            {BOOTH_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={sessionRunning}
                onClick={() => handleFilterSelect(f.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                  filterId === f.id
                    ? "bg-[#2D2220] text-[#FAF4EE]"
                    : "bg-[#FAF4EE] text-[#5C4944] border border-[#E5D6CC] hover:border-[#D96B78]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Start Button */}
          <button
            type="button"
            disabled={!partnerConnected || sessionRunning}
            onClick={handleStartSession}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#D96B78] hover:bg-[#C45764] disabled:bg-[#E5C5C9] disabled:cursor-not-allowed text-white font-medium text-sm px-6 py-3.5 shadow-sm transition cursor-pointer shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            {sessionRunning
              ? `Taking Shot ${sessionState.shot} of ${sessionState.totalShots}...`
              : partnerConnected
                ? "Start Photobooth (4 Shots)"
                : "Waiting for Partner to Start"}
          </button>
        </div>
      </section>

      {/* Memory Lane Gallery */}
      <MemoryLane roomCode={roomCode} strips={memoryStrips} loading={loadingMemory} />

      {/* Strip Preview Modal */}
      <StripPreviewModal
        isOpen={stripModalOpen}
        stripDataUrl={stripDataUrl}
        roomCode={roomCode}
        layout={stripLayout}
        isSaving={isSavingStrip}
        savedToMemoryLane={savedToMemoryLane}
        onChangeLayout={handleChangeLayout}
        onClose={() => setStripModalOpen(false)}
      />
    </div>
  );
}
