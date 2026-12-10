"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, X, Check, Sparkles, Columns2, Rows4 } from "lucide-react";
import { convertPngToJpgDataUrl } from "@/lib/stripCanvas";

interface StripPreviewModalProps {
  isOpen: boolean;
  stripDataUrl: string | null;
  roomCode: string;
  layout: "vertical" | "horizontal";
  isSaving: boolean;
  savedToMemoryLane: boolean;
  onChangeLayout: (layout: "vertical" | "horizontal") => void;
  onClose: () => void;
}

export function StripPreviewModal({
  isOpen,
  stripDataUrl,
  roomCode,
  layout,
  isSaving,
  savedToMemoryLane,
  onChangeLayout,
  onClose,
}: StripPreviewModalProps) {
  const [downloading, setDownloading] = useState<"png" | "jpg" | null>(null);

  const handleDownload = async (format: "png" | "jpg") => {
    if (!stripDataUrl) return;
    setDownloading(format);
    try {
      const href =
        format === "jpg" ? await convertPngToJpgDataUrl(stripDataUrl) : stripDataUrl;
      const a = document.createElement("a");
      a.href = href;
      a.download = `ldr-photobooth-${roomCode}-${Date.now()}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && stripDataUrl && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2D2220]/70 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            className="relative w-full max-w-3xl rounded-3xl bg-[#FFFAF6] border border-[#EADCD3] p-5 sm:p-7 photo-shadow my-auto"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close strip preview"
              className="absolute top-4 right-4 h-9 w-9 rounded-full bg-[#FAF4EE] border border-[#E5D6CC] flex items-center justify-center text-[#7A635E] hover:text-[#2D2220] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col md:flex-row gap-6 items-center md:items-start">
              {/* Strip Image */}
              <div className="w-full md:w-1/2 flex justify-center bg-[#FAF4EE] rounded-2xl border border-[#EADCD3] p-4 max-h-[68vh] overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={stripDataUrl}
                  alt="Your LDR Photobooth Strip"
                  className="max-h-[60vh] w-auto rounded-lg shadow-md object-contain"
                />
              </div>

              {/* Actions & Details */}
              <div className="w-full md:w-1/2 space-y-5 pt-1">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEBE8] px-3 py-1 text-xs font-medium text-[#B84F5B]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Fresh out of the booth!</span>
                  </div>
                  <h2 className="font-serif text-3xl font-semibold text-[#2D2220] mt-2">
                    Your Couple Strip
                  </h2>
                  <p className="text-sm text-[#7A635E] mt-1">
                    4 synchronized moments captured together in Room{" "}
                    <span className="font-mono font-semibold text-[#2D2220]">{roomCode}</span>.
                  </p>
                </div>

                {/* Layout Toggle */}
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.15em] text-[#7A635E] font-medium">
                    Strip Orientation
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeLayout("vertical")}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-xs font-medium transition cursor-pointer ${
                        layout === "vertical"
                          ? "bg-[#2D2220] text-[#FAF4EE] border-[#2D2220]"
                          : "bg-white text-[#2D2220] border-[#E2D2C7] hover:border-[#D96B78]"
                      }`}
                    >
                      <Rows4 className="h-3.5 w-3.5" />
                      Vertical Strip
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLayout("horizontal")}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-xs font-medium transition cursor-pointer ${
                        layout === "horizontal"
                          ? "bg-[#2D2220] text-[#FAF4EE] border-[#2D2220]"
                          : "bg-white text-[#2D2220] border-[#E2D2C7] hover:border-[#D96B78]"
                      }`}
                    >
                      <Columns2 className="h-3.5 w-3.5" />
                      Horizontal Strip
                    </button>
                  </div>
                </div>

                {/* Memory Lane Status */}
                <div className="rounded-xl bg-[#FAF4EE] border border-[#EADCD3] px-4 py-3 flex items-center gap-2.5 text-xs">
                  {isSaving ? (
                    <span className="text-[#7A635E]">Saving to Memory Lane...</span>
                  ) : savedToMemoryLane ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="text-[#2D2220]">
                        Saved to <strong>Memory Lane</strong> for Room {roomCode}.
                      </span>
                    </>
                  ) : (
                    <span className="text-[#7A635E]">Ready to save & download.</span>
                  )}
                </div>

                {/* Download Buttons */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => handleDownload("png")}
                    disabled={downloading !== null}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D96B78] hover:bg-[#C45764] text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    {downloading === "png" ? "Preparing PNG..." : "Download Strip (PNG)"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownload("jpg")}
                    disabled={downloading !== null}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-[#E2D2C7] hover:border-[#D96B78] text-[#2D2220] font-medium text-sm py-2.5 px-4 transition cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-4 w-4 text-[#7A635E]" />
                    {downloading === "jpg" ? "Preparing JPG..." : "Download Strip (JPG)"}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
