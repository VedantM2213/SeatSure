import redis from "./redis.js";

// How long a seat stays held for one person
export const HOLD_SECONDS = 10 * 60;

// The Redis key for one seat's hold, e.g. "hold:12:345"
export function holdKey(eventId, seatId) {
  return `hold:${eventId}:${seatId}`;
}

// Runs inside Redis, all at once, so nobody can sneak in halfway.
// KEYS = one key per seat. ARGV[1] = user id. ARGV[2] = seconds.
// Seats this user already holds keep their original timer (no endless extending).
// Returns 0 if every seat is now held for this user,
// or the position (1, 2, 3...) of the first seat someone else holds.
const HOLD_SCRIPT = `
for i, key in ipairs(KEYS) do
  local holder = redis.call("GET", key)
  if holder and holder ~= ARGV[1] then
    return i
  end
end
for i, key in ipairs(KEYS) do
  if redis.call("GET", key) ~= ARGV[1] then
    redis.call("SET", key, ARGV[1], "EX", ARGV[2])
  end
end
return 0
`;

// Deletes only the holds that belong to this user. Returns how many it deleted.
const RELEASE_SCRIPT = `
local released = 0
for i, key in ipairs(KEYS) do
  if redis.call("GET", key) == ARGV[1] then
    redis.call("DEL", key)
    released = released + 1
  end
end
return released
`;

// Try to hold these seats for this user.
// Returns { ok: true } or { ok: false, takenSeatId }
export async function holdSeats(eventId, seatIds, userId) {
  const keys = seatIds.map((seatId) => holdKey(eventId, seatId));
  const result = await redis.eval(HOLD_SCRIPT, keys.length, ...keys, String(userId), HOLD_SECONDS);

  if (result === 0) {
    return { ok: true };
  }
  return { ok: false, takenSeatId: seatIds[result - 1] };
}

// Let go of this user's holds on these seats
export async function releaseSeats(eventId, seatIds, userId) {
  const keys = seatIds.map((seatId) => holdKey(eventId, seatId));
  return redis.eval(RELEASE_SCRIPT, keys.length, ...keys, String(userId));
}

// Who holds each seat? Returns a list in the same order: a user id (as text) or null
export async function getHolders(eventId, seatIds) {
  if (seatIds.length === 0) return [];
  return redis.mget(seatIds.map((seatId) => holdKey(eventId, seatId)));
}

// When does the earliest of these holds end? Returns a Date.
export async function holdExpiresAt(eventId, seatIds) {
  const msLeft = await Promise.all(seatIds.map((seatId) => redis.pttl(holdKey(eventId, seatId))));
  return new Date(Date.now() + Math.min(...msLeft));
}