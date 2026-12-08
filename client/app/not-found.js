import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-20 text-center">
      <p className="text-sm font-semibold text-orange-700">404</p>
      <h1 className="mt-2 text-4xl font-bold">Page not found</h1>
      <p className="mt-3 text-stone-600">The page or event you're looking for doesn't exist.</p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white hover:bg-orange-700"
      >
        Back to events
      </Link>
    </main>
  );
}