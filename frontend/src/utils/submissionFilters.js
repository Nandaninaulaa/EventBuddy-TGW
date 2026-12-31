import { SUBMISSION_PAGE_SIZE } from "./submissionPages.js";

// An unset filter is left out of the query, so the API lists every track or round.
export function submissionPageParams(page, { trackId, roundId }) {
  return {
    page,
    limit: SUBMISSION_PAGE_SIZE,
    ...(trackId && { trackId }),
    ...(roundId && { roundId }),
  };
}

// Keeps a selected ID only while it is still in the list, so a deleted round stops filtering.
export function keepExistingFilter(selectedId, options) {
  return options.some((option) => option._id === selectedId) ? selectedId : "";
}
