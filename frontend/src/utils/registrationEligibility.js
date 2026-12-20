// Keep lifecycle and inclusive date boundaries aligned with backend/routes/registrations.js.
export function getRegistrationClosedReason(event, now = new Date()) {
  if (!event) return "This event no longer exists.";
  switch (event.status) {
    case "published": break;
    case "ongoing": return "This event is already in progress.";
    case "completed": return "This event has ended.";
    case "cancelled": return "This event has been cancelled.";
    case "draft": return "This event has not been published.";
    default: return "This event is not accepting registrations.";
  }
  if (event.registrationStart && new Date(event.registrationStart) > now) {
    return "Registration period has not opened yet.";
  }
  if (event.registrationEnd && new Date(event.registrationEnd) < now) {
    return "Registration period has concluded.";
  }
  return null;
}
