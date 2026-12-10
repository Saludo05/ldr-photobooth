import fs from "fs/promises";
import path from "path";
import { isValidRoomCode } from "./roomCode";

export interface SavedStrip {
  id: string;
  roomCode: string;
  createdAt: string;
  filterId: string;
  layout: "vertical" | "horizontal";
  imageDataUrl: string;
}

const DATA_ROOT = path.join(process.cwd(), "data", "rooms");

function getRoomDir(code: string): string {
  if (!isValidRoomCode(code)) {
    throw new Error("Invalid room code");
  }
  return path.join(DATA_ROOT, code);
}

export async function ensureRoomExists(code: string): Promise<{ code: string; createdAt: string }> {
  const dir = getRoomDir(code);
  await fs.mkdir(dir, { recursive: true });
  const metaPath = path.join(dir, "room.json");
  try {
    const raw = await fs.readFile(metaPath, "utf8");
    return JSON.parse(raw);
  } catch {
    const meta = { code, createdAt: new Date().toISOString() };
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");
    return meta;
  }
}

export async function listRoomStrips(code: string): Promise<SavedStrip[]> {
  const dir = getRoomDir(code);
  const indexPath = path.join(dir, "strips.json");
  try {
    const raw = await fs.readFile(indexPath, "utf8");
    const items = JSON.parse(raw) as SavedStrip[];
    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch {
    return [];
  }
}

export async function saveRoomStrip(
  code: string,
  payload: { imageDataUrl: string; filterId: string; layout: "vertical" | "horizontal" }
): Promise<SavedStrip> {
  await ensureRoomExists(code);
  const dir = getRoomDir(code);
  const indexPath = path.join(dir, "strips.json");

  const existing = await listRoomStrips(code);
  const strip: SavedStrip = {
    id: `strip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    roomCode: code,
    createdAt: new Date().toISOString(),
    filterId: payload.filterId || "original",
    layout: payload.layout === "horizontal" ? "horizontal" : "vertical",
    imageDataUrl: payload.imageDataUrl,
  };

  const updated = [strip, ...existing].slice(0, 50);
  await fs.writeFile(indexPath, JSON.stringify(updated, null, 2), "utf8");
  return strip;
}
