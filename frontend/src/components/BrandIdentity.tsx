import type { ReactNode } from "react";

type MarkProps = { size?: number; compact?: boolean };
export function BrandMark({ size = 44 }: MarkProps) {
  return <img className="fb-brand-symbol" width={size} height={size} src="../icons/icon-192.png" alt="نشان فولادکار" />;
}
type GlyphName = "overview" | "intelligence" | "procurement" | "sales" | "supply";
export function NavGlyph({ name }: { name: GlyphName }) {
  const paths: Record<GlyphName, ReactNode> = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></>,
    intelligence: <><path d="M4 17.5 9 12l3.5 3 7-8"/><path d="M15.5 7H20v4.5"/><circle cx="5" cy="6" r="1.5"/></>,
    procurement: <><path d="M3.5 5.5h2l2.2 10.2h10.8l2-7.2H7"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></>,
    sales: <><path d="M4 19V11"/><path d="M10 19V5"/><path d="M16 19v-8"/><path d="M3 19.5h18"/></>,
    supply: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 8 7.5 4.5L19.5 8M12 12.5V21"/></>
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
