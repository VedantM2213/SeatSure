# SeatSure

A full-stack event ticket booking app where users pick their exact seats on a live seat map. Built to handle the hardest part of ticketing correctly: **two people can never book the same seat**, even when they click at the same moment.

**Live demo:** https://seatsure-alpha.vercel.app
_(The free-tier backend sleeps when idle, so the first load can take up to a minute.)_

![Seat picker](docs/screenshot/seats.png)

## Screenshots

| Home | My bookings | Admin |
| --- | --- | --- |
| ![Home](docs/screenshot/landing_page.png) | ![My bookings](docs/screenshot/my_bookings.png) | ![Admin](docs/screenshot/admin_panel.png) |

## Features

- **Browse events** with dates, venues, prices and live seat availability
- **Interactive seat map**: select up to 6 seats, see the total update instantly
- **Safe booking under concurrency**: row-level locking prevents double booking; the losing request gets a clear "seat just taken" message and a refreshed map
- **Accounts**: sign up and log in with hashed passwords and JWT authentication
- **My bookings**: view upcoming, past and cancelled bookings; cancel upcoming ones to release seats
- **Admin dashboard**: create events with a seat layout, track seats sold and revenue, delete events
- Loading skeletons, empty and error states, responsive layout and accessible controls

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js (App Router), React, Tailwind CSS |
| Backend | Node.js, Express |
| Database | PostgreSQL (node-postgres) |
| Auth | bcrypt password hashing, JSON Web Tokens |

## Architecture

```
Next.js frontend  ──HTTP/JSON──>  Express REST API  ──SQL──>  PostgreSQL
(Server Components fetch data,     (routers: auth, events,      (users, events,
 Client Components handle           bookings, admin; JWT          seats, bookings)
 seat selection and forms)          and admin middleware)
```

## How double booking is prevented

Booking runs inside a single database transaction:

1. `SELECT ... FOR UPDATE` locks the requested seat rows (ordered by id to avoid deadlocks)
2. If any seat already has a booking, the transaction rolls back and the API returns **409 Conflict**
3. Otherwise a booking row is inserted and the seats are linked to it
4. `COMMIT` saves everything and releases the locks

A second request for the same seats waits on the lock, then sees the seats are taken. This was verified by firing two simultaneous requests: without the lock both succeeded; with it, exactly one did.

## Database schema

- **users**: id, name, email (unique), password_hash, role (user/admin)
- **events**: id, title, venue, event_date, price
- **bookings**: id, user_id → users, event_id → events, status (confirmed/cancelled), total_amount
- **seats**: id, event_id → events, row_label, seat_number, booking_id → bookings (NULL = free)

Full definitions with constraints and indexes: [`server/schema.sql`](server/schema.sql)

## API

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | Public | Create an account |
| POST | `/api/auth/login` | Public | Log in, returns a JWT |
| GET | `/api/auth/me` | User | Current user's profile |
| GET | `/api/events` | Public | List events |
| GET | `/api/events/:id` | Public | Event details |
| GET | `/api/events/:id/seats` | Public | Seat map with availability |
| POST | `/api/events` | Admin | Create an event and its seats (in one transaction) |
| DELETE | `/api/events/:id` | Admin | Delete an event |
| POST | `/api/bookings` | User | Book seats (row-locked transaction) |
| GET | `/api/bookings/my` | User | Current user's bookings |
| PATCH | `/api/bookings/:id/cancel` | Owner | Cancel a booking and free its seats |
| GET | `/api/admin/events` | Admin | Events with seats sold and revenue |

## Running locally

**Requirements:** Node.js (LTS) and PostgreSQL.

1. Clone the repo
   ```bash
   git clone https://github.com/VedantM2213/SeatSure.git
   cd SeatSure
   ```
2. Create a PostgreSQL database named `seatsure`, then run `server/schema.sql` on it.
3. Start the backend
   ```bash
   cd server
   npm install
   cp .env.example .env      # then fill in your values
   npm run dev               # http://localhost:4000
   ```
4. Start the frontend (in a second terminal)
   ```bash
   cd client
   npm install
   cp .env.example .env.local
   npm run dev               # http://localhost:3000
   ```
5. To use the admin dashboard, sign up, then make your account an admin:
   ```sql
   UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
   ```
   Log out and in again to get a token with the admin role.

## Possible improvements

- Temporary seat holds with expiry during checkout (e.g. Redis)
- Payment gateway integration in test mode
- Store the JWT in an httpOnly cookie instead of localStorage
- Email tickets with QR codes
- Automated tests for the booking race condition