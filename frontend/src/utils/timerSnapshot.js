export function acceptSnapshot(previous, next, eventId, roundId) {
  if (next?.eventId !== eventId || next?.roundId !== roundId) return previous;
  if (previous?.eventId === eventId && previous.roundId === roundId &&
      previous.revision > next.revision) return previous;
  return next;
}

export function remainingSeconds(timer, now) {
  const deadline = Date.parse(timer.deadline);
  if (!Number.isFinite(deadline)) return 0;
  return Math.max(0, Math.floor((deadline + timer.offsetMs - (timer.pausedAt ?? now)) / 1000));
}
