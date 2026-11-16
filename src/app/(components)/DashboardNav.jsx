"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  BookMarked,
  CalendarCheck,
  CarFront,
  Contact,
  FileText,
  Warehouse,
  ChevronsLeft,
  Clock,
  Inbox,
  KeyRound,
  LayoutDashboard,
  MailCheck,
  Truck,
  ListChecks,
  LogOut,
  Menu,
  ScanSearch,
  Settings,
  X,
} from "lucide-react";
import { initialsOf } from "./UserMenu";

const cx = (...c) => c.filter(Boolean).join(" ");

const GROUPS = [
  {
    items: [
      { label: "Übersicht", href: "/dashboard", icon: LayoutDashboard, roles: ["user", "admin"], exact: true },
    ],
  },
  {
    title: "Verkauf",
    items: [
      { label: "Kaufverträge", href: "/dashboard/vertraege", icon: FileText, roles: ["user", "admin"] },
      { label: "Kunden", href: "/dashboard/kunden", icon: Contact, roles: ["user", "admin"] },
      { label: "Fahrzeugverwaltung", href: "/dashboard/fahrzeugverwaltung", icon: Warehouse, roles: ["user", "admin"] },
      { label: "Schlüssel", href: "/schluessel", icon: KeyRound, roles: ["user", "admin"] },
      { label: "Rote Kennzeichen", href: "/dashboard/rotkennzeichen", icon: BookMarked, roles: ["user", "admin"] },
      { label: "Archiv", href: "/dashboard/archiv", icon: Archive, roles: ["admin"] },
    ],
  },
  {
    title: "Anfragen & Planung",
    items: [
      { label: "Ankauf bestätigen", href: "/dashboard/ankauf/bestaetigung", icon: MailCheck, roles: ["user", "admin"] },
      { label: "Ankauf-Check", href: "/dashboard/ankauf-check", icon: ScanSearch, roles: ["user", "admin"] },
      { label: "Abholungen", href: "/dashboard/abholungen", icon: Truck, roles: ["user", "admin"], badgeKey: "pickups" },
      { label: "Wochenplan", href: "/dashboard/wochenplan", icon: CalendarCheck, roles: ["user", "admin"] },
    ],
  },
  {
    title: "Management",
    items: [
      { label: "Anfragen", href: "/dashboard/anfragen", icon: Inbox, roles: ["user", "admin"], badgeKey: "unread" },
      { label: "Ankauf", href: "/dashboard/ankauf", icon: CarFront, roles: ["user", "admin"], badgeKey: "tradeins" },
      // hidden for now – the pages still work under their address
      { label: "Stempeluhr", href: "/dashboard/stempeluhr", icon: Clock, roles: ["user", "admin"], hidden: true },
      { label: "Zeiterfassung", href: "/dashboard/zeiterfassung", icon: ListChecks, roles: ["admin"], hidden: true },
      { label: "Einstellungen", href: "/dashboard/einstellungen", icon: Settings, roles: ["user", "admin"] },
    ],
  },
];

export default function DashboardNav({ role = "user", badges = {}, user }) {
  const pathname = usePathname() || "";
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setCollapsed(localStorage.getItem("ac-sidebar") === "collapsed");
      } catch {
        /* ignore */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.sidebar = collapsed ? "collapsed" : "open";
    return () => {
      delete document.documentElement.dataset.sidebar;
    };
  }, [collapsed]);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      try {
        localStorage.setItem("ac-sidebar", v ? "open" : "collapsed");
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  // the most specific menu entry wins ("Ankauf bestätigen" vs. "Ankauf")
  const activeHref = GROUPS.flatMap((g) => g.items)
    .filter((i) => (i.exact ? pathname === i.href : i.href !== "/" && (pathname === i.href || pathname.startsWith(`${i.href}/`))))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const panel = (mini, desktop = false) => (
    <>
      <nav className="sb-nav no-scrollbar flex-1 overflow-y-auto">
        {GROUPS.map((group, gi) => {
          const items = group.items.filter((i) => !i.hidden && i.roles.includes(role));
          if (!items.length) return null;
          return (
            <div key={group.title || gi}>
              {group.title ? (
                <p className={cx("sb-group", mini && "sb-group-mini")}>{mini ? null : group.title}</p>
              ) : null}
              {items.map(({ icon: Icon, ...item }) => {
                const active = item.href === activeHref;
                const badge = item.badgeKey ? badges[item.badgeKey] : 0;
                const hasCollapse = desktop && item.href === "/dashboard";
                const link = (
                  <Link
                    key={item.label}
                    href={item.href}
                    title={mini ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "sb-link relative flex h-10 w-full items-center gap-3",
                      mini ? "justify-center" : "sb-text pl-5 pr-3",
                      hasCollapse && (mini ? "pr-8" : "pr-10"),
                      active && "sb-active",
                    )}
                  >
                    {/* icons only in the narrow sidebar – open, the names speak for themselves */}
                    {mini ? <Icon className="sb-icon h-[18px] w-[18px] shrink-0" /> : <span className="flex-1 truncate">{item.label}</span>}
                    {badge && !mini ? <span className="sb-badge">{badge}</span> : null}
                    {badge && mini ? <span className="sb-dot absolute right-3 top-2 h-1.5 w-1.5" /> : null}
                  </Link>
                );
                if (!hasCollapse) return link;
                return (
                  <div key={item.label} className="relative">
                    {link}
                    <button
                      type="button"
                      onClick={toggleCollapsed}
                      aria-expanded={!mini}
                      aria-label={mini ? "Menü ausklappen" : "Menü einklappen"}
                      title={mini ? "Menü ausklappen" : "Menü einklappen"}
                      className={cx("sb-collapse absolute right-2 top-1.5 flex h-7 w-6 items-center justify-center", active && "sb-collapse-on-dark")}
                    >
                      <ChevronsLeft aria-hidden="true" className={cx("h-4 w-4 transition-transform", mini && "rotate-180")} />
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </nav>

      {user ? (
        <div className={cx("sb-foot flex shrink-0 items-center gap-2.5 py-2.5 pl-4 pr-2", mini && "flex-col gap-1.5 px-2")}>
          <Link href="/dashboard/einstellungen" title="Einstellungen" className={cx("flex min-w-0 items-center gap-2.5", !mini && "flex-1")}>
            <span className="sb-avatar flex h-8 w-8 shrink-0 items-center justify-center text-[11px] font-bold text-white">
              {initialsOf(user.name) || "?"}
            </span>
            {!mini ? (
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-[#1f252c]">{user.name}</span>
                <span className="block text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#66707c]">
                  {user.role === "admin" ? "Administrator" : "Mitarbeiter"}
                </span>
              </span>
            ) : null}
          </Link>
          <form action="/api/auth/logout" method="POST">
            <button type="submit" title="Abmelden" aria-label="Abmelden" className="sb-logout flex h-8 w-8 items-center justify-center">
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : null}
    </>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cx(
          "sb fixed inset-y-0 left-0 z-40 hidden flex-col transition-[width] duration-200 lg:flex",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        {panel(collapsed, true)}
      </aside>

      {/* Mobile trigger */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Menü öffnen"
        className="flex h-9 w-9 items-center justify-center rounded-lg text-body transition hover:bg-canvas lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button
            type="button"
            aria-label="Menü schließen"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-navy-950/40 backdrop-blur-sm"
          />
          <div className="sb absolute inset-y-0 left-0 flex w-64 flex-col">
            <div className="flex h-10 shrink-0 items-center justify-end border-b border-[#b9bfc7] px-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Menü schließen"
                className="flex h-8 w-8 items-center justify-center text-[#4f5863] hover:text-[#1f252c]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {panel(false)}
          </div>
        </div>
      ) : null}
    </>
  );
}
