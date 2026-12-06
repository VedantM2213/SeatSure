import Link from "next/link";

export default function Navbar() {
  return (
    <header className="bg-stone-900 text-white">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <Link href="/" className="text-2xl font-bold">
          Seat<span className="text-orange-400">Sure</span>
        </Link>

        <div className="flex items-center gap-6 text-sm">
          <Link href="/" className="text-stone-300 hover:text-white">
            Events
          </Link>
          <Link href="/my-bookings" className="text-stone-300 hover:text-white">
            My bookings
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700"
          >
            Log in
          </Link>
        </div>
      </nav>
    </header>
  );
}