import { MessagesSquare, type LucideIcon } from "lucide-react";

export function RoomsHero({
  icons,
}: {
  icons: { id: string; theme: string; icon: LucideIcon }[];
}) {
  return (
    <div className="rooms-hero w-full border-0 border-b border-solid border-border-hero">
      <div className="rooms-hero-content grid min-h-[320px] grid-cols-[minmax(0,1fr)_256px] items-center gap-8 px-8 py-[clamp(32px,4.5vw,64px)]">
        <div className="flex min-w-0 max-w-[640px] flex-col gap-2">
          <h1>Good conversations start with a hello</h1>
          <p>Pick a room to start chatting. No account needed</p>
        </div>
        <div
          className="rooms-hero-art relative aspect-square"
          aria-hidden="true"
        >
          {icons.map(({ id, theme, icon: Icon }) => (
            <span
              key={id}
              className="rooms-decor-icon absolute grid size-10 place-items-center rounded-[16px] border border-solid border-[var(--room-border)] bg-[var(--room-tint)] text-[var(--room-accent)] shadow-hero-icon"
              data-room-theme={theme}
            >
              <Icon size={20} />
            </span>
          ))}
          <div className="absolute inset-0 grid place-items-center text-white drop-shadow-hero-glow">
            <MessagesSquare size={48} />
          </div>
        </div>
      </div>
    </div>
  );
}
