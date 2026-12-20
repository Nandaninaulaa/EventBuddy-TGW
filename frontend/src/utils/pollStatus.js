export function getPollAvailability(poll, now = Date.now()) {
  if (poll.isExpired || (poll.expiresAt != null && new Date(poll.expiresAt).getTime() <= now)) return "expired";
  return poll.isClosed ? "closed" : "open";
}
