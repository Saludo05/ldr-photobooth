"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Film, Heart, X } from "lucide-react";
import type { SavedStrip } from "@/lib/stripStorage";

interface MemoryLaneProps {
  roomCode: string;
  strips: SavedStrip[];
  loading: boolean;
}

export function MemoryLane({ roomCode, strips, loading }: MemoryLaneProps) {
  const [selected, setSelected] = useState<SavedStrip | null>(null);

  const downloadStrip = (strip: SavedStrip) => {
    const a = document.createElement("a");
    a.href = strip.imageDataUrl;
    a.download = `ldr-photobooth-${roomCode}-${strip.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <section className="rounded-3xl bg-[#FFFAF6] border border-[#EADCD3] p-5 sm:p-7 photo-shadow space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-[#D96B78]" />
            <h2 className="font-serif text-2xl font-semibold text-[#2D2220]">Memory Lane</h2>
          </div>
          <p className="text-xs text-[#7A635E] mt-0.5">
            Every photo strip captured in Room <span className="font-mono">{roomCode}</span>.
          </p>
        </div>
        <span className="rounded-full bg-[#FAF4EE] border border-[#E5D6CC] px-3 py-1 font-mono text-xs text-[#7A635E]">
          {strips.length} {strips.length === 1 ? "strip" : "strips"}
        </span>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#7A635E]">Loading your memories...</div>
      ) : strips.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2D2C7] bg-[#FAF4EE]/60 py-12 px-4 text-center space-y-2">
          <Heart className="h-7 w-7 text-[#D96B78]/60 mx-auto" />
          <p className="font-serif text-lg text-[#2D2220]">No strips in Memory Lane yet</p>
          <p className="text-xs text-[#7A635E] max-w-sm mx-auto">
            Once you and your partner take your first 4-shot photobooth session, it will appear
            here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {strips.map((strip) => (
            <motion.div
              key={strip.id}
              whileHover={{ y: -3 }}
              className="group relative rounded-2xl bg-[#FAF4EE] border border-[#EADCD3] p-2.5 flex flex-col gap-2 cursor-pointer"
              onClick={() => setSelected(strip)}
            >
              <div className="aspect-[3/5] w-full overflow-hidden rounded-xl bg-white flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={strip.imageDataUrl}
                  alt={`Memory from ${new Date(strip.createdAt).toLocaleDateString()}`}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="flex items-center justify-between px-1">
                <span className="font-mono text-[10px] text-[#7A635E]">
                  {new Date(strip.createdAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadStrip(strip);
                  }}
                  aria-label="Download strip"
                  className="rounded-lg p-1 text-[#7A635E] hover:text-[#D96B78] hover:bg-white transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D2220]/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-xl w-full rounded-3xl bg-[#FFFAF6] border border-[#EADCD3] p-5 flex flex-col items-center gap-4"
            >
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="absolute top-3 right-3 h-8 w-8 rounded-full bg-[#FAF4EE] border border-[#E5D6CC] flex items-center justify-center text-[#7A635E] hover:text-[#2D2220] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selected.imageDataUrl}
                alt="Selected Memory Lane strip"
                className="max-h-[70vh] w-auto rounded-lg shadow"
              />
              <button
                type="button"
                onClick={() => downloadStrip(selected)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#D96B78] hover:bg-[#C45764] text-white text-sm font-medium px-5 py-2.5 transition cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download Strip
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
