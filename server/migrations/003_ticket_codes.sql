-- Lesson 15: every booking gets a secret ticket code (shown as a QR code)

ALTER TABLE bookings
  ADD COLUMN ticket_code VARCHAR(32) NOT NULL UNIQUE
  DEFAULT replace(gen_random_uuid()::text, '-', '');