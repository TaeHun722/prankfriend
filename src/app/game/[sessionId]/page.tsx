import { Game } from "@/components/game/Game";

export default async function GamePage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return <Game sessionId={sessionId} />;
}
