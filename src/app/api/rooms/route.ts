import { NextRequest, NextResponse } from "next/server";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from "@/lib/roomCode";
import { ensureRoomExists } from "@/lib/stripStorage";

export async function POST() {
  const code = generateRoomCode();
  const room = await ensureRoomExists(code);
  return NextResponse.json({ code: room.code, createdAt: room.createdAt }, { status: 201 });
}

export async function GET(request: NextRequest) {
  const rawCode = request.nextUrl.searchParams.get("code") ?? "";
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCode(code)) {
    return NextResponse.json(
      { error: "Please enter a valid 6-character room code." },
      { status: 400 }
    );
  }

  const room = await ensureRoomExists(code);
  return NextResponse.json({ code: room.code, createdAt: room.createdAt });
}
