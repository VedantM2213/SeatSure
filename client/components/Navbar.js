"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function Navbar() {
  const { user, ready, logout } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  function handleLogout() {
    logout();
    closeMenu();
    router.push("/");
  }

  return (
    <header className="bg-stone-900 text-white">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
        <Link href="/" onClick={closeMenu} className="text-2xl font-bold">
          Seat<span className="text-orange-400">Sure</span>
        </Link>

        {/* Laptop and tablet: links in one row */}
        <div className="hidden items-center gap-6 text-sm sm:flex">
          <NavLinks user={user} ready={ready} onNavigate={closeMenu} onLogout={handleLogout} />
        </div>

        {/* Phone: menu button */}
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          className="rounded-lg p-2 hover:bg-stone-800 sm:hidden"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </nav>

      {/* Phone: dropdown menu */}
      {menuOpen && (
        <div id="mobile-menu" className="border-t border-stone-800 px-6 py-3 sm:hidden">
          <div className="flex flex-col gap-1">
            <NavLinks user={user} ready={ready} mobile onNavigate={closeMenu} onLogout={handleLogout} />
          </div>
        </div>
      )}
    </header>
  );
}

// The links, shared by the laptop row and the phone menu
function NavLinks({ user, ready, mobile = false, onNavigate, onLogout }) {
  const linkClass = mobile
    ? "rounded-lg px-3 py-3 text-base text-stone-200 hover:bg-stone-800"
    : "text-stone-300 hover:text-white";

  const adminClass = mobile
    ? "rounded-lg px-3 py-3 text-base text-orange-300 hover:bg-stone-800"
    : "text-orange-300 hover:text-orange-200";

  return (
    <>
      <Link href="/" onClick={onNavigate} className={linkClass}>
        Events
      </Link>

      {user && (
        <Link href="/my-bookings" onClick={onNavigate} className={linkClass}>
          My bookings
        </Link>
      )}

      {user?.role === "admin" && (
        <Link href="/admin" onClick={onNavigate} className={adminClass}>
          Admin
        </Link>
      )}

      {!ready ? (
        <span className="h-9 w-24" />
      ) : user ? (
        <div
          className={
            mobile
              ? "mt-2 flex items-center justify-between gap-4 border-t border-stone-800 px-3 pt-4"
              : "flex items-center gap-4"
          }
        >
          <span className="text-stone-300">
            Hi, <span className="font-semibold text-white">{user.name.split(" ")[0]}</span>
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-stone-600 px-4 py-2 text-sm font-semibold hover:bg-stone-800"
          >
            Log out
          </button>
        </div>
      ) : (
        <div
          className={
            mobile ? "mt-2 flex gap-3 border-t border-stone-800 px-3 pt-4" : "flex items-center gap-3"
          }
        >
          <Link
            href="/login"
            onClick={onNavigate}
            className="rounded-lg px-4 py-2 font-semibold text-stone-300 hover:text-white"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            onClick={onNavigate}
            className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700"
          >
            Sign up
          </Link>
        </div>
      )}
    </>
  );
}