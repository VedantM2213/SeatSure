"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function Navbar() {
  const { user, ready, logout } = useAuth();
  const router = useRouter();

  function handleLogout() {
    logout();
    router.push("/");
  }

  return (
    <header className="bg-stone-900 text-white">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <Link href="/" className="text-2xl font-bold">
          Seat<span className="text-orange-400">Sure</span>
        </Link>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <Link href="/" className="text-stone-300 hover:text-white">
            Events
          </Link>

          {user && (
            <Link href="/my-bookings" className="text-stone-300 hover:text-white">
              My bookings
            </Link>
          )}

          {user?.role === "admin" && (
            <Link href="/admin" className="text-orange-300 hover:text-orange-200">
              Admin
            </Link>
          )}

          {!ready ? (
            <span className="h-9 w-24" />
          ) : user ? (
            <div className="flex items-center gap-4">
              <span className="text-stone-300">
                Hi, <span className="font-semibold text-white">{user.name.split(" ")[0]}</span>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-stone-600 px-4 py-2 font-semibold hover:bg-stone-800"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link href="/login" className="font-semibold text-stone-300 hover:text-white">
                Log in
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}