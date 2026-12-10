"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera,
  Heart,
  Sparkles,
  Copy,
  Check,
  ArrowRight,
  Link as LinkIcon,
  Film,
  ShieldCheck,
} from "lucide-react";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/roomCode";

export function LandingClient() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [createdRoom, setCreatedRoom] = useState<{ code: string; link: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const saveNickname = () => {
    if (typeof window !== "undefined" && nickname.trim()) {
      sessionStorage.setItem("ldr_nickname", nickname.trim().slice(0, 24));
    }
  };

  const handleCreateRoom = async () => {
    setIsCreating(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      if (!res.ok) throw new Error("Failed to create room");
      const data = await res.json();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      setCreatedRoom({
        code: data.code,
        link: `${origin}/room/${data.code}`,
      });
    } catch {
      setJoinError("Could not create a room right now. Please try again.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopyLink = async () => {
    if (!createdRoom) return;
    try {
      await navigator.clipboard.writeText(createdRoom.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handleEnterCreatedRoom = () => {
    if (!createdRoom) return;
    saveNickname();
    router.push(`/room/${createdRoom.code}`);
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(clean)) {
      setJoinError("Please enter a 6-character code (e.g. LOVE99).");
      return;
    }

    setIsJoining(true);
    setJoinError(null);
    try {
      const res = await fetch(`/api/rooms?code=${encodeURIComponent(clean)}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setJoinError(err.error || "Invalid room code.");
        setIsJoining(false);
        return;
      }
      saveNickname();
      router.push(`/room/${clean}`);
    } catch {
      setJoinError("Unable to reach the server. Please try again.");
      setIsJoining(false);
    }
  };

  return (
    <main className="relative min-h-screen flex flex-col justify-between overflow-hidden px-5 py-8 md:px-10 lg:px-16">
      {/* Ambient soft blush & warm gold glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-[#F5CBD1]/45 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-40 -right-24 h-[460px] w-[460px] rounded-full bg-[#EBD3B5]/45 blur-3xl"
      />

      {/* Header */}
      <header className="relative z-10 mx-auto w-full max-w-6xl flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FCEBE8] border border-[#EBC4C0] text-[#D96B78]">
            <Camera className="h-5 w-5" />
          </div>
          <div>
            <span className="font-serif text-xl font-semibold tracking-tight text-[#2D2220]">
              LDR Photobooth
            </span>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#7A635E]">
              Snap Together · Miles Apart
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 rounded-full bg-[#FFFAF6]/80 border border-[#EADCD3] px-3.5 py-1.5 text-xs text-[#7A635E]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#D96B78]" />
          <span>Peer-to-Peer Encrypted Video</span>
        </div>
      </header>

      {/* Main Content */}
      <section className="relative z-10 mx-auto my-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left: Hero & Room Actions */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="lg:col-span-7 space-y-7"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-[#FCEBE8] border border-[#F0CBC6] px-3.5 py-1 text-xs font-medium text-[#B84F5B]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>4-Shot Classic Strip · Synchronized Countdown</span>
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-[#2D2220]">
            A cozy photobooth for{" "}
            <span className="italic text-[#D96B78]">two hearts</span> in different time zones.
          </h1>

          <p className="max-w-xl text-base sm:text-lg leading-relaxed text-[#6E5954]">
            Step into a private booth together. See each other live via peer-to-peer webcam, pick a
            vintage film filter, and strike four synchronized poses—then save your strip to Memory
            Lane.
          </p>

          {/* Main Card: Create or Join */}
          <div className="rounded-3xl bg-[#FFFAF6] border border-[#EADCD3] p-5 sm:p-7 photo-shadow space-y-6">
            {/* Optional Nickname */}
            <div>
              <label
                htmlFor="nickname"
                className="block text-xs font-medium uppercase tracking-[0.14em] text-[#7A635E] mb-2"
              >
                Your Name (Optional)
              </label>
              <input
                id="nickname"
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g., Maya or Alex"
                className="w-full rounded-xl bg-[#FAF4EE] border border-[#E5D6CC] px-4 py-2.5 text-sm text-[#2D2220] placeholder:text-[#B3A19B] focus:outline-none focus:ring-2 focus:ring-[#D96B78]/40 focus:border-[#D96B78]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              {/* Create Room */}
              <div className="flex flex-col justify-between rounded-2xl bg-[#FCEBE8]/65 border border-[#F2D3CE] p-4 space-y-3">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#2D2220] flex items-center gap-2">
                    <Heart className="h-4 w-4 text-[#D96B78] fill-[#D96B78]" />
                    Start a New Booth
                  </h2>
                  <p className="text-xs text-[#7A635E] mt-1">
                    Generate a private 6-character code to invite your partner.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateRoom}
                  disabled={isCreating}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D96B78] hover:bg-[#C45764] active:scale-[0.99] transition text-white font-medium text-sm py-3 px-4 shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  {isCreating ? "Generating Code..." : "Create a Room"}
                </button>
              </div>

              {/* Join Room */}
              <form
                onSubmit={handleJoinRoom}
                className="flex flex-col justify-between rounded-2xl bg-[#FAF4EE] border border-[#E8DAD0] p-4 space-y-3"
              >
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#2D2220] flex items-center gap-2">
                    <LinkIcon className="h-4 w-4 text-[#C99E67]" />
                    Join Partner&apos;s Room
                  </h2>
                  <p className="text-xs text-[#7A635E] mt-1">
                    Enter the 6-character code they shared with you.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(normalizeRoomCode(e.target.value));
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="LOVE99"
                    aria-label="Room Code"
                    className="w-full min-w-0 rounded-xl bg-white border border-[#E2D2C7] px-3 py-2.5 font-mono text-sm uppercase tracking-[0.2em] text-[#2D2220] placeholder:text-[#C5B6AF] focus:outline-none focus:ring-2 focus:ring-[#D96B78]/40 focus:border-[#D96B78]"
                  />
                  <button
                    type="submit"
                    disabled={isJoining}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2D2220] hover:bg-[#433330] active:scale-[0.99] transition text-[#FAF4EE] font-medium text-sm px-4 py-2.5 disabled:opacity-60 cursor-pointer"
                  >
                    <span>{isJoining ? "..." : "Join"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>

            {/* Error Banner */}
            <AnimatePresence>
              {joinError && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="text-xs font-medium text-[#B8414F] bg-[#FCE8EA] border border-[#F2C3C8] rounded-xl px-3.5 py-2.5"
                >
                  {joinError}
                </motion.p>
              )}
            </AnimatePresence>

            {/* Generated Room Preview */}
            <AnimatePresence>
              {createdRoom && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-2xl bg-[#FAF4EE] border border-[#E6D5C9] p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.16em] text-[#7A635E]">
                          Your Private Room Code
                        </p>
                        <p className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.22em] text-[#D96B78] mt-0.5">
                          {createdRoom.code}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E2D2C7] hover:border-[#D96B78] px-3.5 py-2 text-xs font-medium text-[#2D2220] transition cursor-pointer"
                        >
                          {copied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Link Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-[#7A635E]" />
                              <span>Copy Invite Link</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={handleEnterCreatedRoom}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D2220] hover:bg-[#433330] px-4 py-2 text-xs font-medium text-[#FAF4EE] transition cursor-pointer"
                        >
                          <span>Enter Photobooth</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#7A635E] truncate">
                      Shareable link: <span className="font-mono">{createdRoom.link}</span>
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Right: Classic Photobooth Strip Preview */}
        <motion.div
          initial={{ opacity: 0, y: 24, rotate: 2 }}
          animate={{ opacity: 1, y: 0, rotate: 2 }}
          transition={{ duration: 0.65, delay: 0.12, ease: "easeOut" }}
          className="lg:col-span-5 flex justify-center"
        >
          <div className="relative w-full max-w-[310px] rounded-2xl bg-[#FFFDF9] border border-[#E8DCD2] p-4 pb-6 photo-shadow">
            {/* Decorative tape */}
            <div
              aria-hidden="true"
              className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-20 rounded-sm bg-[#EBD3B5]/75 backdrop-blur-sm rotate-[-2deg] border border-[#DEC29F]/50"
            />

            <div className="space-y-2.5">
              {[
                { label: "01 · Say Cheese", bg: "from-[#F7D6DA] to-[#F3E2D2]" },
                { label: "02 · Blow a Kiss", bg: "from-[#F2E0D0] to-[#F6D2D6]" },
                { label: "03 · Silly Face", bg: "from-[#EBD7DC] to-[#EFE1D2]" },
                { label: "04 · Heart Hands", bg: "from-[#F5D0D5] to-[#EBD8C8]" },
              ].map((frame) => (
                <div
                  key={frame.label}
                  className={`relative h-24 rounded-lg bg-gradient-to-r ${frame.bg} border border-[#E8D8CE] overflow-hidden grid grid-cols-2 gap-1 p-1.5`}
                >
                  <div className="rounded bg-[#FFFAF6]/65 flex items-center justify-center">
                    <span className="font-serif italic text-xs text-[#8A6D68]">You</span>
                  </div>
                  <div className="rounded bg-[#FFFAF6]/65 flex items-center justify-center">
                    <span className="font-serif italic text-xs text-[#8A6D68]">Partner</span>
                  </div>
                  <span className="absolute bottom-1.5 right-2 text-[10px] font-mono text-[#7A635E]/80">
                    {frame.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-[#E4D6CB] flex items-center justify-between">
              <div>
                <p className="font-serif italic text-base font-semibold text-[#2D2220]">
                  LDR Photobooth
                </p>
                <p className="font-mono text-[10px] text-[#7A635E] tracking-wider">
                  ROOM LOVE99 · DEC 2026
                </p>
              </div>
              <Film className="h-4 w-4 text-[#D96B78]" />
            </div>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 mx-auto w-full max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8D7771] pt-4 border-t border-[#EADCD3]/70">
        <p>Built for long-distance couples · Video stays 100% peer-to-peer.</p>
        <p className="font-mono text-[11px]">4 POSES · 3-2-1 FLASH · MEMORY LANE</p>
      </footer>
    </main>
  );
}
