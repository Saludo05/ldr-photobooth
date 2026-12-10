import { NextRequest, NextResponse } from "next/server";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/roomCode";
import { listRoomStrips, saveRoomStrip } from "@/lib/stripStorage";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCode(code)) {
    return NextResponse.json({ error: "Invalid room code." }, { status: 400 });
  }

  const strips = await listRoomStrips(code);
  return NextResponse.json({ strips });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCode(code)) {
    return NextResponse.json({ error: "Invalid room code." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const imageDataUrl = typeof body?.imageDataUrl === "string" ? body.imageDataUrl : "";
    if (!imageDataUrl.startsWith("data:image/")) {
      return NextResponse.json({ error: "Invalid image payload." }, { status: 400 });
    }

    const strip = await saveRoomStrip(code, {
      imageDataUrl,
      filterId: typeof body?.filterId === "string" ? body.filterId : "original",
      layout: body?.layout === "horizontal" ? "horizontal" : "vertical",
    });

    return NextResponse.json({ strip }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save photo strip." }, { status: 500 });
  }
}
