import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { Avatar, Badge, Button, Dropdown, Input, Modal, Popover, Tooltip, message, type InputRef } from "antd";
import { rank, type PaletteItem } from "../lib/palette.ts";
import { can } from "../lib/api.ts";
import { faNum, relativeTime } from "../lib/format.ts";
import { productStatus } from "../lib/store.ts";
import { useWorkspace } from "../workspace/state.tsx";
import { useSession } from "../workspace/useSession.ts";

export interface TabDef { to: string; label: string; count?: number; show?: boolean }

function Palette() {
  const ws = useWorkspace();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const ref = useRef<InputRef>(null);
  const items = useMemo<PaletteItem[]>(() => [
    ...[["/", "نمای کلی"], ["/products", "محصولات"], ["/opportunities", "فرصت‌ها"], ["/analysis", "تحلیل بازار"], ["/sources", "منابع و شواهد"], ["/modules", "ماژول‌ها"], ["/settings", "تنظیمات"], ["/admin", "کاربران و ممیزی"]].map(([to, title]) => ({ id: "go:" + to, title, group: "صفحه‌ها", hint: to })),
    { id: "act:new", title: "افزودن محصول جدید", group: "عملیات", keywords: "new add create" },
    { id: "act:refresh", title: "به‌روزرسانی همهٔ قیمت‌ها", group: "عملیات", keywords: "refresh sync" },
    { id: "act:theme", title: ws.theme === "dark" ? "پوستهٔ روشن" : "پوستهٔ تیره", group: "عملیات", keywords: "theme dark light" },
    ...ws.state.products.map((p) => ({ id: "p:" + p.id, title: p.name, group: "محصولات", hint: p.group, keywords: [p.market, p.sourceName, p.productKey].filter(Boolean).join(" ") })),
  ], [ws.state.products, ws.theme]);
  const results = useMemo(() => rank(q, items, 12), [q, items]);
  useEffect(() => { setIdx(0); }, [q]);
  useEffect(() => { if (ws.paletteOpen) { setQ(""); setTimeout(() => ref.current?.focus(), 30); } }, [ws.paletteOpen]);
  const run = (it?: PaletteItem) => {
    if (!it) return;
    ws.setPaletteOpen(false);
    if (it.id.startsWith("go:")) nav(it.id.slice(3));
    else if (it.id.startsWith("p:")) nav("/products/" + encodeURIComponent(it.id.slice(2)));
    else if (it.id === "act:new") nav("/products?new=1");
    else if (it.id === "act:refresh") void ws.refresh();
    else if (it.id === "act:theme") ws.setTheme(ws.theme === "dark" ? "light" : "dark");
  };
  return (
    <Modal open={ws.paletteOpen} onCancel={() => ws.setPaletteOpen(false)} footer={null} closable={false} width={600} className="gh-palette" styles={{ body: { padding: 0 } }} destroyOnClose>
      <Input ref={ref} size="large" variant="borderless" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی محصول، صفحه یا عملیات…"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
          else if (e.key === "Enter") run(results[idx]);
        }} />
      <div className="gh-palette-list" role="listbox">
        {results.length === 0 && <div className="gh-empty-sm">نتیجه‌ای یافت نشد</div>}
        {results.map((r, i) => (
          <div key={r.id} role="option" aria-selected={i === idx} className={"gh-palette-item" + (i === idx ? " active" : "")} onMouseEnter={() => setIdx(i)} onClick={() => run(r)}>
            <span>{r.title}</span><span className="gh-muted">{r.hint ?? r.group}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Inbox() {
  const ws = useWorkspace();
  const ev = ws.state.events.slice(0, 8);
  return (
    <Popover trigger="click" placement="bottomLeft" title="اعلان‌ها" content={
      <div className="gh-inbox">
        {ev.length === 0 && <div className="gh-empty-sm">اعلانی نیست</div>}
        {ev.map((e) => (
          <Link key={e.id} to={"/products/" + encodeURIComponent(e.productId)} className="gh-inbox-item">
            <span className={e.change >= 0 ? "gh-up" : "gh-down"}>{e.change >= 0 ? "▲" : "▼"} {faNum(Math.abs(e.change), 1)}٪</span>
            <span>{e.name}</span><span className="gh-muted">{relativeTime(e.time)}</span>
          </Link>
        ))}
      </div>}>
      <Badge dot={ev.length > 0} offset={[-4, 4]}><Button type="text" className="gh-hdr-btn" aria-label="اعلان‌ها">🔔</Button></Badge>
    </Popover>
  );
}

export function Shell() {
  const ws = useWorkspace();
  const nav = useNavigate();
  const loc = useLocation();
  const session = useSession();
  const { products } = ws.state;
  const perms = session?.permissions;
  const tabs: TabDef[] = [
    { to: "/", label: "نمای کلی" },
    { to: "/products", label: "محصولات", count: products.length },
    { to: "/opportunities", label: "فرصت‌ها" },
    { to: "/analysis", label: "تحلیل" },
    { to: "/sources", label: "منابع", count: products.filter((p) => productStatus(p) === "error").length || undefined },
    { to: "/modules", label: "ماژول‌ها" },
    { to: "/admin", label: "کاربران", show: can(perms, "users", "list") },
    { to: "/settings", label: "تنظیمات" },
  ];
  // میان‌برهای صفحه‌کلید: ‎/‎ و Ctrl+K جستجو، g سپس حرف برای رفتن
  useEffect(() => {
    let pendingG = 0;
    const go: Record<string, string> = { d: "/", p: "/products", o: "/opportunities", a: "/analysis", s: "/settings" };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ws.setPaletteOpen(true); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "/") { e.preventDefault(); ws.setPaletteOpen(true); }
      else if (e.key === "g") pendingG = Date.now();
      else if (pendingG && Date.now() - pendingG < 1200 && go[e.key]) { pendingG = 0; nav(go[e.key]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav, ws]);

  const crumb = loc.pathname === "/" ? "نمای کلی" : tabs.find((t) => t.to !== "/" && loc.pathname.startsWith(t.to))?.label ?? "";
  return (
    <div className="gh-app">
      <a className="gh-skip" href="#gh-main">پرش به محتوا</a>
      <header className="gh-header">
        <Link to="/" className="gh-logo" aria-label="فولادکار"><img className="gh-logo-img" src={`${import.meta.env.BASE_URL}../icons/icon-192.png`} width={30} height={30} alt="" /><strong>فولادکار</strong></Link>
        {crumb && <span className="gh-crumb">/ {crumb}</span>}
        <button className="gh-search" onClick={() => ws.setPaletteOpen(true)} aria-label="جستجوی سراسری">
          <span>جستجو…</span><kbd>/</kbd>
        </button>
        <span className="gh-spacer" />
        <Tooltip title="به‌روزرسانی قیمت‌ها"><Button type="text" className="gh-hdr-btn" loading={ws.busy} onClick={() => void ws.refresh().then((r) => { if (r.failed === 0 && !r.serverError) void message.success(`قیمت‌ها به‌روز شد (${faNum(r.ok)} مورد)`); else void message.warning(`${faNum(r.ok)} موفق، ${faNum(r.failed)} ناموفق${r.serverError ? " · " + r.serverError : ""}`); })} aria-label="به‌روزرسانی">⟳</Button></Tooltip>
        <Dropdown menu={{ items: [{ key: "p", label: "محصول جدید", onClick: () => nav("/products?new=1") }, { key: "a", label: "تحلیل جدید", onClick: () => nav("/analysis") }] }}>
          <Button type="text" className="gh-hdr-btn" aria-label="ایجاد">＋</Button>
        </Dropdown>
        <Inbox />
        <Dropdown menu={{ items: session
          ? [{ key: "u", label: session.user.username, disabled: true }, { key: "t", label: ws.theme === "dark" ? "پوستهٔ روشن" : "پوستهٔ تیره", onClick: () => ws.setTheme(ws.theme === "dark" ? "light" : "dark") }, { key: "s", label: "تنظیمات", onClick: () => nav("/settings") }, { key: "c", label: "نسخهٔ کلاسیک", onClick: () => { window.location.href = "../?classic=1"; } }, { key: "o", label: "خروج", onClick: () => void ws.providers.authProvider.logout().then(() => nav("/login")) }]
          : [{ key: "t", label: ws.theme === "dark" ? "پوستهٔ روشن" : "پوستهٔ تیره", onClick: () => ws.setTheme(ws.theme === "dark" ? "light" : "dark") }, { key: "l", label: "ورود کاربران", onClick: () => nav("/login") }, { key: "c", label: "نسخهٔ کلاسیک", onClick: () => { window.location.href = "../?classic=1"; } }] }}>
          <Avatar size={28} className="gh-avatar">{session ? session.user.username.slice(0, 1).toUpperCase() : "؟"}</Avatar>
        </Dropdown>
      </header>
      <div className="gh-repohead">
        <div className="gh-repotitle"><span className="gh-muted">بازار فولاد ایران و جهان</span> / <strong>پایش قیمت</strong><span className="gh-pill">خصوصی</span></div>
        <nav className="gh-tabs" aria-label="بخش‌ها">
          {tabs.filter((t) => t.show !== false).map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === "/"} className={({ isActive }) => "gh-tab" + (isActive ? " active" : "")}>
              {t.label}{t.count ? <span className="gh-counter">{faNum(t.count)}</span> : null}
            </NavLink>
          ))}
        </nav>
      </div>
      <main id="gh-main" className="gh-main"><Outlet /></main>
      <footer className="gh-footer">فولادکار · <kbd>/</kbd> جستجو · <kbd>g</kbd> سپس <kbd>d</kbd> نمای کلی · <kbd>p</kbd> محصولات · <kbd>o</kbd> فرصت‌ها</footer>
      <Palette />
    </div>
  );
}
