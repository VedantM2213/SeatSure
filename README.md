# SeatSure

**Book events in Mumbai and pick your exact seat on a live seat map.** A full-stack ticketing platform built to get the hard parts right: two people can never get the same seat, payments are verified on the server, and every ticket gets in exactly once.

[![Server tests](https://github.com/VedantM2213/SeatSure/actions/workflows/server-test.yml/badge.svg)](https://github.com/VedantM2213/SeatSure/actions/workflows/server-test.yml)
&nbsp;**[Live demo → seatsure-alpha.vercel.app](https://seatsure-alpha.vercel.app)**
<sub>(The free-tier API sleeps when idle, so the first load can take up to a minute.)</sub>

![Booking two seats on SeatSure, from browsing to ticket](docs/screenshots/booking-demo.gif)

---

## What it does

**For fans**
- **Explore** events by category, date (today / this weekend / next 30 days), price and popularity. Every filter lives in the URL, so filtered views can be shared.
- **Pick exact seats** on a colour-coded seat map with ticket tiers (Gold, Silver, Balcony…).
- **Seats are held for 10 minutes** while you check out, with a live countdown. Nobody else can take them.
- **Live seat map**: seats others hold or book disappear in real time, without refreshing.
- **Pay with Razorpay** (test mode). Prices are calculated on the server.
- **QR ticket** with an "Add to Google Calendar" link, plus a **confirmation email**.
- **My tickets**: upcoming, past and cancelled. Cancelling a paid booking **refunds automatically**.

**For organizers**
- **Dashboard** with tickets sold, revenue, sell-through, refunds, a 14-day sales chart and a **live feed** of new bookings.
- **Gate scanner**: scan tickets with a phone camera. Valid, already used, wrong event or cancelled is shown in half a second, and a ticket can only ever get in once.
- **Create events** with a seat layout and ticket tiers.

## Screenshots

| Seat map with a live hold | QR ticket |
| --- | --- |
| ![Seat map](docs/screenshots/seat-map.png) | ![Ticket](docs/screenshots/ticket.png) |

| Explore with filters | Organizer dashboard |
| --- | --- |
| ![Explore](docs/screenshots/explore.png) | ![Dashboard](docs/screenshots/dashboard.png) |

**On a phone:** browsing, the ticket, and the gate scanner reading that ticket's QR code.

![Mobile screens](docs/screenshots/mobile.png)

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router, Server Components), React 19, Tailwind CSS 4 |
| Backend | Node.js, Express 5 (REST API) |
| Database | PostgreSQL (Neon) with SQL migrations |
| Seat holds | Redis (Upstash), atomic Lua scripts with expiry |
| Real time | Socket.IO |
| Payments | Razorpay (test mode), HMAC-SHA256 signature verification |
| Email | Resend |
| Auth | bcrypt password hashing, JSON Web Tokens |
| Testing | Node's built-in test runner, 37 integration tests, GitHub Actions CI |
| Hosting | Vercel (frontend), Render (API) |

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>Next.js on Vercel"]
    API["Express API<br/>on Render"]
    PG[("PostgreSQL<br/>Neon")]
    Redis[("Redis<br/>Upstash")]
    RZP["Razorpay"]
    Mail["Resend"]

    Browser -->|"REST / JSON"| API
    API -.->|"Socket.IO pings"| Browser
    API -->|"transactions"| PG
    API -->|"10-minute seat holds"| Redis
    API -->|"orders, refunds"| RZP
    Browser -->|"checkout"| RZP
    API -->|"ticket emails"| Mail
```

## How the hard parts work

**No double booking, in two layers**
1. **Holds (Redis):** picking seats runs one **Lua script** that checks and claims every seat atomically, with a 10-minute expiry. Either all seats are held or none are. In a test, 10 users grab one seat at the same moment and exactly 1 succeeds.
2. **Booking (Postgres):** inside a transaction, the seat rows are locked with `SELECT … FOR UPDATE` (in id order, to avoid deadlocks) and re-checked before the booking is saved.

**Payments you can trust**
- The **server** works out the price from the seats' tiers. Any price the browser sends is ignored.
- Razorpay's response is verified with an **HMAC-SHA256 signature** using `crypto.timingSafeEqual`, so a forged "payment succeeded" books nothing.
- Verification is **idempotent**: the payment row is locked, and confirming twice returns the same booking.
- If seats were somehow taken after payment, the money is **refunded automatically**. Cancelling a paid booking refunds before the transaction commits, and rolls back if the refund fails.

**One entry per ticket**
- Each ticket's QR holds a random, unguessable code (from a UUID), not the booking id.
- Check-in is a single atomic `UPDATE … WHERE checked_in_at IS NULL`, so if five gates scan the same ticket at once, exactly one says "valid".
- A ticket can't be cancelled after it was used at the entrance.

**Also handled**
- **Real time:** Socket.IO rooms per event. The server only sends "something changed" pings, and clients refetch data through the authenticated API.
- **Time zones:** timestamps are `TIMESTAMPTZ`, and "today" and "this weekend" are calculated in India time even though the server runs on UTC.
- **Safe dynamic SQL:** optional filters are built with placeholders only, and sorting uses an allow-list, since `ORDER BY` can't be parameterised.
- **Privacy and access:** other users' bookings return 404, admin routes are protected, and the live feed only shows "Priya S.".

## Testing

```bash
cd server
npm test
```

37 integration tests start the real app and send real HTTP requests to it, backed by real PostgreSQL and Redis. Only Razorpay is replaced, with a fake that records what it was asked to do. They cover authentication, concurrent seat holds, payment verification and refunds, gate check-in races, and search filters, including SQL-injection attempts.

[GitHub Actions](.github/workflows/server-test.yml) runs them on every pull request, with throwaway Postgres and Redis containers.

## Running locally

**You need:** Node.js 22 or newer, PostgreSQL, and a Redis URL (a free [Upstash](https://upstash.com) database works).

```bash
git clone https://github.com/VedantM2213/SeatSure.git
cd SeatSure
```

**1. Database:** create a PostgreSQL database called `seatsure`, run [`server/schema.sql`](server/schema.sql) on it, then apply the migrations:
```bash
cd server
npm install
cp .env.example .env      # fill in your database, Redis, Razorpay test keys, etc.
npm run migrate
```

**2. API** (http://localhost:4000):
```bash
npm run dev
```

**3. Frontend** (http://localhost:3000), in a second terminal:
```bash
cd client
npm install
cp .env.example .env.local
npm run dev
```

**4. Become an admin:** sign up, then run this in your database, and log out and back in:
```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

Payments need [Razorpay test keys](https://dashboard.razorpay.com) and emails need a [Resend](https://resend.com) key. Without them, the rest of the app still works.

**Tests:** create a second database called `seatsure_test`, copy `server/.env.test.example` to `server/.env.test`, then run `npm test`. The tests refuse to run on any database whose name doesn't end in `_test`.

## API

| Method | Endpoint | Access | What it does |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` · `/api/auth/login` | Public | Create an account · log in (returns a JWT) |
| GET | `/api/auth/me` | User | The logged-in user |
| GET | `/api/events` | Public | Events, with filters: `q`, `category`, `when`, `max_price`, `sort`, `limit` |
| GET | `/api/events/:id` · `/api/events/:id/seats` | Public | One event with its tiers · its seat map |
| POST · DELETE | `/api/events` · `/api/events/:id` | Admin | Create an event with seats and tiers · delete one |
| POST · DELETE | `/api/holds` | User | Hold seats for 10 minutes · release them |
| GET | `/api/holds/:eventId` | User | Your current hold for an event |
| POST | `/api/payments/order` | User | Start a Razorpay payment for held seats |
| POST | `/api/payments/verify` | User | Verify the payment and book (idempotent) |
| POST | `/api/bookings` | User | Book held free seats |
| GET | `/api/bookings/my` · `/api/bookings/:id` | Owner | Your bookings · one ticket |
| PATCH | `/api/bookings/:id/cancel` | Owner | Cancel, free the seats, refund if paid |
| POST | `/api/checkin` | Admin | Scan a ticket at the gate |
| GET | `/api/checkin/:eventId` | Admin | How many people are in |
| GET | `/api/admin/overview` · `/api/admin/events` | Admin | Dashboard numbers · sales per event |

Real-time events (Socket.IO): `seats-changed` to everyone viewing an event, and `sales-changed` to open dashboards.

## Project structure

```
client/                 Next.js frontend
  app/                  Pages (home, explore, events, seats, tickets, admin, scanner)
  components/           Seat picker, ticket, event card, admin dashboard parts
  lib/                  API helpers, formatting, explore filters
server/                 Express API
  routes/               auth, events, holds, payments, bookings, checkin, admin
  migrations/           Numbered SQL migrations (npm run migrate)
  tests/                Integration tests (npm test)
  app.js · index.js     The Express app · the HTTP + Socket.IO server
.github/workflows/      CI: runs the server tests on every pull request
```

## What I'd add next

- Store the login token in an httpOnly cookie instead of localStorage
- Razorpay webhooks, as a backup for payments confirmed while the user's browser was closed
- Sign in with Google
- Install as an app on phones (PWA), with tickets available offline

---

Built by [Vedant](https://github.com/VedantM2213), Computer Engineering, RGIT Mumbai.
