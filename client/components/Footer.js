export default function Footer() {
  return (
    <footer className="mt-16 border-t border-stone-200">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-6 text-sm text-stone-500">
        <p>
          Seat<span className="font-semibold text-orange-700">Sure</span> · Pick your exact seat.
        </p>
        <p>Built with Next.js, Node.js, Express and PostgreSQL</p>
      </div>
    </footer>
  );
}