export function CityStage({ integrity }: { integrity: number }) {
  const v = Math.max(0, Math.min(100, integrity));
  const color = v > 60 ? "bg-emerald-500" : v > 30 ? "bg-amber-500" : "bg-red-500";
  const city = v > 60 ? "🏙️" : v > 30 ? "🏚️" : v > 0 ? "🔥" : "💥";
  return (
    <div className="rounded-xl bg-neutral-900 px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm text-neutral-400">
          <span className="mr-1 text-xl">{city}</span>도시 내구도
        </span>
        <span className="font-mono text-xl font-bold tabular-nums">{v}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-neutral-800" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label="도시 내구도">
        <div className={`h-full ${color} transition-all duration-700`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}
