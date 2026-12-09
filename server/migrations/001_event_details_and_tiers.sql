-- Lesson 6: event details and ticket tiers

-- 1. New details for every event
ALTER TABLE events
  ADD COLUMN start_time TIME NOT NULL DEFAULT '19:00',
  ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'other'
    CHECK (category IN ('music', 'comedy', 'theatre', 'sports', 'talks', 'other')),
  ADD COLUMN description TEXT NOT NULL DEFAULT '';

-- Give existing events a sensible category based on their title
UPDATE events SET category = 'music'
WHERE title ILIKE ANY (ARRAY['%music%', '%jazz%', '%concert%', '%band%']);

UPDATE events SET category = 'talks'
WHERE title ILIKE ANY (ARRAY['%talk%', '%pitch%', '%workshop%']);

UPDATE events SET category = 'comedy'
WHERE title ILIKE ANY (ARRAY['%comedy%', '%stand-up%', '%standup%']);

-- 2. Ticket tiers: one event can sell seats at different prices
CREATE TABLE ticket_tiers (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name VARCHAR(40) NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  color VARCHAR(20) NOT NULL DEFAULT 'silver'
    CHECK (color IN ('gold', 'silver', 'balcony')),
  UNIQUE (event_id, name)
);

CREATE INDEX idx_ticket_tiers_event_id ON ticket_tiers (event_id);

-- 3. Every existing event gets one "Standard" tier at its current price
INSERT INTO ticket_tiers (event_id, name, price)
SELECT id, 'Standard', price FROM events;

-- 4. Every seat belongs to a tier
ALTER TABLE seats ADD COLUMN tier_id INTEGER REFERENCES ticket_tiers(id);

UPDATE seats
SET tier_id = ticket_tiers.id
FROM ticket_tiers
WHERE ticket_tiers.event_id = seats.event_id;

ALTER TABLE seats ALTER COLUMN tier_id SET NOT NULL;

CREATE INDEX idx_seats_tier_id ON seats (tier_id);