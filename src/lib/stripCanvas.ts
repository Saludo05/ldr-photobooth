import { getBoothFilter } from "./filters";

export interface CapturedCoupleFrame {
  localDataUrl: string;
  remoteDataUrl: string | null;
}

/**
 * Draws a video element onto a target rectangle using object-fit: cover cropping.
 */
function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror: boolean
) {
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

/**
 * Captures a single still frame from both local and remote <video> elements simultaneously.
 */
export function captureSimultaneousFrames(
  localVideo: HTMLVideoElement | null,
  remoteVideo: HTMLVideoElement | null
): CapturedCoupleFrame {
  const w = 640;
  const h = 480;

  const captureOne = (video: HTMLVideoElement | null, mirror: boolean): string | null => {
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    drawVideoCover(ctx, video, 0, 0, w, h, mirror);
    return canvas.toDataURL("image/jpeg", 0.92);
  };

  return {
    localDataUrl: captureOne(localVideo, true) ?? "",
    remoteDataUrl: captureOne(remoteVideo, false),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Composes 4 captured couple frames into a classic photobooth strip (vertical or horizontal)
 * with the selected filter, date, room code, and "LDR Photobooth" watermark.
 */
export async function composePhotoboothStrip(params: {
  frames: CapturedCoupleFrame[];
  filterId: string;
  roomCode: string;
  layout?: "vertical" | "horizontal";
}): Promise<string> {
  const { frames, filterId, roomCode, layout = "vertical" } = params;
  const filter = getBoothFilter(filterId);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const frameCount = Math.min(4, frames.length);
  const subW = 360;
  const subH = 270;
  const innerGap = 8;
  const pairW = subW * 2 + innerGap;
  const pairH = subH;
  const padding = 36;
  const frameGap = 22;
  const footerHeight = 110;

  if (layout === "vertical") {
    canvas.width = pairW + padding * 2;
    canvas.height = padding * 2 + frameCount * pairH + (frameCount - 1) * frameGap + footerHeight;
  } else {
    canvas.width = padding * 2 + frameCount * pairW + (frameCount - 1) * frameGap;
    canvas.height = padding * 2 + pairH + footerHeight;
  }

  // Warm cream photo paper background
  ctx.fillStyle = "#FFFDF9";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle paper border
  ctx.strokeStyle = "#E7D9CE";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  for (let i = 0; i < frameCount; i++) {
    const frame = frames[i];
    const x = layout === "vertical" ? padding : padding + i * (pairW + frameGap);
    const y = layout === "vertical" ? padding + i * (pairH + frameGap) : padding;

    // Frame backing
    ctx.fillStyle = "#F4ECE6";
    ctx.fillRect(x - 2, y - 2, pairW + 4, pairH + 4);

    // Draw Left (Local) & Right (Remote)
    const drawHalf = async (dataUrl: string | null, hx: number, hy: number) => {
      if (!dataUrl) {
        ctx.fillStyle = "#EFE4DC";
        ctx.fillRect(hx, hy, subW, subH);
        ctx.fillStyle = "#8C756E";
        ctx.font = "italic 20px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("Camera Off", hx + subW / 2, hy + subH / 2);
        return;
      }

      const img = await loadImage(dataUrl);
      ctx.save();
      ctx.filter = filter.canvasFilter;
      ctx.drawImage(img, hx, hy, subW, subH);
      ctx.restore();

      if (filter.tintOverlay) {
        ctx.fillStyle = filter.tintOverlay;
        ctx.fillRect(hx, hy, subW, subH);
      }
    };

    await drawHalf(frame.localDataUrl, x, y);
    await drawHalf(frame.remoteDataUrl, x + subW + innerGap, y);
  }

  // Dashed divider above branding footer
  const footerTop = canvas.height - footerHeight;
  ctx.save();
  ctx.strokeStyle = "#DFCFC3";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(padding, footerTop + 14);
  ctx.lineTo(canvas.width - padding, footerTop + 14);
  ctx.stroke();
  ctx.restore();

  // Branding: "LDR Photobooth" + Date + Room Code
  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  ctx.fillStyle = "#2D2220";
  ctx.font = "italic 600 32px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("LDR Photobooth", padding, footerTop + 62);

  ctx.fillStyle = "#D96B78";
  ctx.font = "24px Georgia, serif";
  ctx.fillText("♥", padding + 235, footerTop + 61);

  ctx.fillStyle = "#7A635E";
  ctx.font = "500 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "right";
  ctx.fillText(`ROOM ${roomCode}  ·  ${dateStr.toUpperCase()}`, canvas.width - padding, footerTop + 60);

  ctx.fillStyle = "#A38E87";
  ctx.font = "13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("SNAP TOGETHER · MILES APART", canvas.width - padding, footerTop + 86);

  return canvas.toDataURL("image/png");
}

export async function convertPngToJpgDataUrl(pngDataUrl: string): Promise<string> {
  const img = await loadImage(pngDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return pngDataUrl;
  ctx.fillStyle = "#FFFDF9";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.94);
}
