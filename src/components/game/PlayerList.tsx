import type { PublicPlayer } from "@/types/game";

/** Identical look for every player — never hints at what anyone chose. */
export function PlayerList({ players, meId }: { players: PublicPlayer[]; meId: string }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="플레이어">
      {players.map((p) => (
        <li key={p.id} className={`rounded-full px-3 py-1 text-sm ${p.id === meId ? "bg-amber-500/20 text-amber-200" : "bg-neutral-800"}`}>
          🧍 {p.nickname}
        </li>
      ))}
    </ul>
  );
}
