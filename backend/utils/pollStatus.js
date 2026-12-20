function isPollExpired(poll, now = Date.now()) {
  return poll.expiresAt != null && new Date(poll.expiresAt).getTime() <= now;
}

function serializePoll(poll, now = Date.now()) {
  const data = typeof poll.toObject === "function" ? poll.toObject() : poll;
  const isExpired = isPollExpired(data, now);
  return { ...data, isExpired, isClosed: Boolean(data.isClosed || isExpired) };
}

module.exports = { isPollExpired, serializePoll };
