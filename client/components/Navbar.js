"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import Button from "@/components/Button";

export default function Navbar() {
  const { user, ready, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

    const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const authReady = ready && hydrated;
  const currentUser = authReady ? user : null;

  function closeMenu() {
    setMenuOpen(false);
  }

  function handleLogout() {
    logout();
    closeMenu();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <nav className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-3">
        <Link href="/" onClick={closeMenu} className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-[22px] font-bold">SeatSure</span>
        </Link>

        {/* Laptop: page links */}
        <div className="hidden items-center gap-1 md:flex">
          <NavLinks user={currentUser} pathname={pathname} onNavigate={closeMenu} />
        </div>

        <div className="flex-1" />

        {/* Laptop: city and account */}
        <span className="hidden items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium md:flex">
          <PinIcon />
          Mumbai
        </span>
        <div className="hidden items-center gap-2 md:flex">
          <AccountArea user={currentUser} ready={authReady} onLogout={handleLogout} onNavigate={closeMenu} />
        </div>

        {/* Phone: menu button */}
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-ground md:hidden"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </nav>

      {/* Phone: dropdown menu */}
      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line bg-white px-6 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            <NavLinks user={currentUser} pathname={pathname} mobile onNavigate={closeMenu} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <AccountArea user={currentUser} ready={authReady} onLogout={handleLogout} onNavigate={closeMenu} />
          </div>
        </div>
      )}
    </header>
  );
}

// The page links, shared by the laptop row and the phone menu
function NavLinks({ user, pathname, mobile = false, onNavigate }) {
  const links = [
    { href: "/", label: "Events", show: true },
    { href: "/my-bookings", label: "My tickets", show: !!user },
    { href: "/admin", label: "Admin", show: user?.role === "admin" },
    { href: "/explore", label: "Explore", show: true },    
  ];

  return links
    .filter((link) => link.show)
    .map((link) => {
      const active = pathname === link.href;
      const sizeClass = mobile ? "py-3 text-base" : "py-2.5 text-[15px]";
      const colorClass = active ? "bg-ground text-ink" : "text-ink-soft hover:text-ink";

      return (
        <Link
          key={link.href}
          href={link.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={`rounded-xl px-3.5 font-medium ${sizeClass} ${colorClass}`}
        >
          {link.label}
        </Link>
      );
    });
}

// Right side: a placeholder while loading, the user's name, or Log in / Sign up
function AccountArea({ user, ready, onLogout, onNavigate }) {
  if (!ready) {
    return <span className="h-11 w-40" aria-hidden="true" />;
  }

  if (user) {
    return (
      <>
        <span className="flex items-center gap-2 text-[15px]">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-sun font-bold">
            {user.name[0].toUpperCase()}
          </span>
          <span className="font-semibold">{user.name.split(" ")[0]}</span>
        </span>
        <Button variant="ghost" onClick={onLogout}>
          Log out
        </Button>
      </>
    );
  }

  return (
    <>
      <Button href="/login" variant="ghost" onClick={onNavigate}>
        Log in
      </Button>
      <Button href="/signup" variant="dark" onClick={onNavigate}>
        Sign up
      </Button>
    </>
  );
}

function Logo() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0E1014" />
      <path
        d="M9 20v-6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6M7 20h18v3H7z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="9" r="3" fill="#D13F22" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}