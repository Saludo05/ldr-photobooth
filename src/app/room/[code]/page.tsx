import { Suspense } from "react";
import { notFound } from "next/navigation";
import { FilmGrain } from "@/components/FilmGrain";
import { PhotoboothRoom } from "@/components/PhotoboothRoom";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/roomCode";

async function RoomContent({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCode(code)) {
    notFound();
  }

  return <PhotoboothRoom roomCode={code} />;
}

export default function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <>
      <FilmGrain />
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center text-sm text-[#7A635E]">
            Entering photobooth...
          </div>
        }
      >
        <RoomContent params={params} />
      </Suspense>
    </>
  );
}
