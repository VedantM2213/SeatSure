-- Lesson 18: remember when each ticket was scanned at the gate (NULL = not yet)

ALTER TABLE bookings
  ADD COLUMN checked_in_at TIMESTAMPTZ;