import type { CSSProperties } from "react";

type MarkProps = { size?: number; compact?: boolean };
export function BrandMark({ size = 44 }: MarkProps) {
  return <svg className="fb-brand-symbol" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="نشان فولادبان" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="fbSteel" x1="5" y1="4" x2="43" y2="44" gradientUnits="userSpaceOnUse"><stop stopColor="#B8D7E9"/><stop offset=".48" stopColor="#367FA8"/><stop offset="1" stopColor="#153D5A"/></linearGradient></defs>
    <path d="M24 2.8 43 13.7v20.6L24 45.2 5 34.3V13.7L24 2.8Z" fill="url(#fbSteel)"/>
    <path d="m24 8.2 13.2 7.5v16.6L24 39.8 10.8 32.3V15.7L24 8.2Z" fill="#102F46" fillOpacity=".76" stroke="#D7EAF5" strokeOpacity=".7" strokeWidth="1.2"/>
    <path d="M15 17.2h18v4H19v4h11v4H19v4h-4V17.2Z" fill="#F4FAFD"/>
    <path d="M33 17.2v4h-3v-4h3Z" fill="#E4B66D"/>
    <circle cx="34.5" cy="33.2" r="2.1" fill="#E4B66D"/>
  </svg>;
}
type GlyphName = "overview" | "intelligence" | "procurement" | "sales" | "supply";
export function NavGlyph({ name }: { name: GlyphName }) {
  const paths: Record<GlyphName, React.ReactNode> = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></>,
    intelligence: <><path d="M4 17.5 9 12l3.5 3 7-8"/><path d="M15.5 7H20v4.5"/><circle cx="5" cy="6" r="1.5"/></>,
    procurement: <><path d="M3.5 5.5h2l2.2 10.2h10.8l2-7.2H7"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></>,
    sales: <><path d="M4 19V11"/><path d="M10 19V5"/><path d="M16 19v-8"/><path d="M3 19.5h18"/></>,
    supply: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 8 7.5 4.5L19.5 8M12 12.5V21"/></>
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
