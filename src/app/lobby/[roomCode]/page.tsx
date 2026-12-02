import { Lobby } from "@/components/lobby/Lobby";

export default async function LobbyPage({ params }: { params: Promise<{ roomCode: string }> }) {
  const { roomCode } = await params;
  return <Lobby roomCode={roomCode} />;
}
