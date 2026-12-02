import { HomeForm } from "@/components/home/HomeForm";

export default function Home() {
  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8">
      <header className="text-center">
        <h1 className="text-5xl font-black tracking-[0.3em] text-amber-400">THE VEIL</h1>
        <p className="mt-3 text-sm text-neutral-400">5일 뒤 도시는 무너진다. 누가 지키고, 누가 훔칠까.</p>
      </header>
      <HomeForm />
      <p className="text-center text-xs text-neutral-500">4~8명 · 권장 6명 · 대화는 실제 목소리로</p>
    </main>
  );
}
