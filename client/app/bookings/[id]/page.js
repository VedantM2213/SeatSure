import { Suspense } from "react";
import TicketView from "@/components/TicketView";

export const metadata = { title: "Your ticket" };

export default function BookingPage({ params }) {
  return (
    <main>
      <Suspense fallback={<TicketSkeleton />}>
        <BookingContent params={params} />
      </Suspense>
    </main>
  );
}

async function BookingContent({ params }) {
  const { id } = await params;
  return <TicketView bookingId={id} />;
}

function TicketSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 lg:grid-cols-2">
      <div className="h-72 animate-pulse rounded-3xl bg-line" />
      <div className="mx-auto h-[560px] w-full max-w-[420px] animate-pulse rounded-[28px] bg-line" />
    </div>
  );
}