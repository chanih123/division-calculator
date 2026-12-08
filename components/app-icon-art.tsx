// The app icon, drawn for next/og (ImageResponse): a division sign in line strokes on
// the primary light blue. Full bleed: the phone rounds the corners itself. The sign stays
// in the middle 50%, so Android can crop the icon to any shape ("maskable").
export function AppIconArt({ size }: { size: number }) {
  const stroke = Math.max(2, size * 0.06);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#BFE3F5",
      }}
    >
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 100 100" fill="none">
        <line x1="14" y1="50" x2="86" y2="50" stroke="#0B3A57" strokeWidth={(stroke / (size * 0.5)) * 100} strokeLinecap="round" />
        <circle cx="50" cy="22" r="9" fill="#0B3A57" />
        <circle cx="50" cy="78" r="9" fill="#0B3A57" />
      </svg>
    </div>
  );
}
