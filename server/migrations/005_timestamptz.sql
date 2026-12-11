-- Lesson 19: store booking and payment times as exact moments (with time zone)
-- Old rows were saved in the database's own time zone, so we read them that way.

ALTER TABLE bookings
  ALTER COLUMN created_at TYPE TIMESTAMPTZ
  USING created_at AT TIME ZONE current_setting('TimeZone');

ALTER TABLE payments
  ALTER COLUMN created_at TYPE TIMESTAMPTZ
  USING created_at AT TIME ZONE current_setting('TimeZone');