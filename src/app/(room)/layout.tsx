/** Full-screen, dark shell for Grove rooms: no site header or footer. */
export default function RoomLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="on-dark min-h-dvh bg-ink-950 text-ivory-100">
      {children}
    </main>
  );
}
