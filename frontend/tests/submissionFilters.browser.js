import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import EventEdit from "../src/pages/EventEdit.jsx";
import { AuthContext } from "../src/context/AuthContext.jsx";
import api from "../src/services/api.js";

const results = [];
const originalAdapter = api.defaults.adapter;
const originalConfirm = window.confirm;

const qualifier = { _id: "round-1", name: "Qualifier" };
const finals = { _id: "round-2", name: "Finals" };
const health = { _id: "track-1", name: "Health" };
const fintech = { _id: "track-2", name: "Fintech" };

// 25 submissions in the qualifier, 5 in the finals and 1 without a round or track.
const eventSubmissions = [
  ...Array.from({ length: 25 }, (_, i) => [qualifier, health, i % 2 ? "shortlisted" : "submitted"]),
  [finals, health, "winner"],
  [finals, health, "shortlisted"],
  [finals, health, "submitted"],
  [finals, fintech, "shortlisted"],
  [finals, fintech, "rejected"],
  [null, null, "submitted"],
].map(([round, track, status], i) => ({
  _id: `submission-${i + 1}`,
  projectTitle: `Project ${i + 1}`,
  participant: { name: `Lead ${i + 1}`, email: `lead${i + 1}@example.test` },
  submittedAt: "2026-12-20T10:00:00.000Z",
  round,
  track,
  status,
}));

function equal(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(label + ": expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, label, timeout = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeout) throw new Error("Timed out waiting for " + label);
    await wait(10);
  }
}

// event-1 has the data above, event-2 is empty. Filters and pages like the API,
// which also refuses a round it does not have.
function serveWorkspace() {
  let held = null;
  const server = {
    rounds: [qualifier, finals],
    requests: [],
    // Keeps matching requests waiting until the returned function is called.
    hold(match) {
      let release;
      held = { match, done: new Promise((resolve) => { release = resolve; }) };
      return release;
    },
  };

  api.defaults.adapter = async (config) => {
    const ok = (data) => ({ config, status: 200, data: { success: true, ...data }, headers: {} });
    const eventId = config.url.match(/event-\d/)?.[0];
    const isMain = eventId === "event-1";
    const isList = config.method === "get" && config.url === `/submissions/event/${eventId}`;
    if (isList) server.requests.push({ eventId, ...config.params });
    if (held?.match(config)) await held.done;

    if (isList) {
      const { page, limit, roundId, trackId } = config.params;
      if (roundId && !server.rounds.some((round) => round._id === roundId)) {
        const response = { status: 400, data: { success: false, message: "Invalid round for this event." } };
        throw Object.assign(new Error("Request failed"), { config, response });
      }
      const rows = eventSubmissions.filter(({ round, track }) =>
        isMain && (!roundId || round?._id === roundId) && (!trackId || track?._id === trackId));
      return ok({
        submissions: rows.slice((page - 1) * limit, page * limit),
        currentPage: page,
        totalPages: Math.ceil(rows.length / limit),
        totalCount: rows.length,
      });
    }
    if (config.url === `/events/${eventId}`) return ok({ event: { _id: eventId, title: eventId, organizer: "organizer-1", maxParticipants: null } });
    if (config.url === `/tracks/event/${eventId}`) return ok({ tracks: isMain ? [health, fintech] : [] });
    if (config.url === `/rounds/event/${eventId}`) return ok({ rounds: isMain ? server.rounds : [] });
    if (config.url === `/submissions/event/${eventId}/ai-shortlist`) return ok({ matchedCount: 0, rationale: "None" });
    if (config.url === "/tracks/track-2" && config.method === "delete") return ok({});
    if (config.url === "/submissions/submission-29/re-screen") {
      const plainIds = { participant: "user-29", round: finals._id, track: fintech._id };
      return ok({ submission: { ...eventSubmissions[28], ...plainIds, status: "screening_pending" } });
    }
    throw new Error("Unexpected request: " + config.method + " " + config.url);
  };
  return server;
}

function setValue(element, value, event) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value").set.call(element, value);
  flushSync(() => element.dispatchEvent(new Event(event, { bubbles: true })));
}

async function scenario(name, run) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  window.confirm = () => true;
  const server = serveWorkspace();
  const router = createMemoryRouter(
    [{ path: "/organizer/events/:id/edit", element: React.createElement(EventEdit) }],
    { initialEntries: ["/organizer/events/event-1/edit"] }
  );
  const page = {
    host,
    server,
    router,
    button: (text) => [...host.querySelectorAll("button")].find((button) => button.textContent.startsWith(text)),
    click: (text) => flushSync(() => page.button(text).click()),
    select: (label) => {
      const match = [...host.querySelectorAll("label")].find((element) => element.textContent === label);
      return match ? document.getElementById(match.htmlFor) : null;
    },
    choose: (label, value) => setValue(page.select(label), value, "change"),
    titles: () => [...host.querySelectorAll("h3")].map((title) => title.textContent).filter((text) => text.startsWith("Project ")),
    card: (title) => [...host.querySelectorAll(".glass-card")].find((card) => card.querySelector("h3")?.textContent === title),
    loaded: (text) => waitFor(() => host.querySelector('[role="status"]')?.textContent.startsWith("Loaded " + text), text),
    openSubmissions: async () => {
      await waitFor(() => page.button("Submissions"), "event workspace");
      page.click("Submissions");
    },
  };
  try {
    const auth = { user: { id: "organizer-1", role: "organizer" } };
    flushSync(() => root.render(
      React.createElement(AuthContext.Provider, { value: auth }, React.createElement(RouterProvider, { router }))
    ));
    await page.openSubmissions();
    await page.loaded("20 of 31");
    await waitFor(() => page.select("Round"), "round select");
    await run(page);
    results.push({ name, passed: true });
  } catch (error) {
    results.push({ name, passed: false, error: String(error.stack || error) });
  } finally {
    flushSync(() => root.unmount());
    api.defaults.adapter = originalAdapter;
    window.confirm = originalConfirm;
    host.remove();
  }
}

const query = (params) => ({ eventId: "event-1", page: 1, limit: 20, ...params });

async function runAll() {
  await scenario("round, track and status narrow the list together", async (page) => {
    page.choose("Round", "round-2");
    await page.loaded("5 of 5");
    equal(page.server.requests.at(-1), query({ roundId: "round-2" }), "round request");

    page.click("shortlisted");
    equal(page.titles(), ["Project 27", "Project 29"], "round and status");

    page.choose("Track", "track-1");
    await page.loaded("3 of 3");
    equal(page.server.requests.at(-1), query({ trackId: "track-1", roundId: "round-2" }), "round and track request");
    equal(page.titles(), ["Project 27"], "status stays on after the track changes");

    page.choose("Round", "");
    await page.loaded("20 of 28");
    equal(page.server.requests.at(-1), query({ trackId: "track-1" }), "track request");
  });

  await scenario("a filter change goes back to page 1 and Load more keeps the filter", async (page) => {
    page.click("Load more");
    await page.loaded("31 of 31");

    const release = page.server.hold((config) => config.params?.roundId === "round-1");
    page.choose("Round", "round-1");
    await waitFor(() => page.titles().length === 0, "old rows to clear before the answer");
    release();
    await page.loaded("20 of 25 submissions (page 1 of 2)");
    equal(page.server.requests.at(-1), query({ roundId: "round-1" }), "first page of the round");

    page.click("Load more");
    await page.loaded("25 of 25 submissions (page 2 of 2)");
    equal(page.server.requests.at(-1), query({ page: 2, roundId: "round-1" }), "second page of the round");
    equal(page.titles().length, 25, "rows of both pages");
  });

  await scenario("a slow answer for an earlier filter is ignored", async (page) => {
    const release = page.server.hold((config) => config.params?.roundId === "round-1");
    page.choose("Round", "round-1");
    await waitFor(() => page.server.requests.at(-1).roundId === "round-1", "slow request");
    page.choose("Round", "round-2");
    await page.loaded("5 of 5");

    release();
    await wait(50);
    equal(page.titles().length, 5, "rows of the newer filter");
    await page.loaded("5 of 5");
  });

  await scenario("the refresh after an AI shortlist uses the filter picked in the meantime", async (page) => {
    const release = page.server.hold((config) => config.url.endsWith("/ai-shortlist"));
    setValue(page.host.querySelector('[aria-label="Shortlist prompt"]'), "best demos", "input");
    page.click("Filter Shortlist");
    page.choose("Round", "round-2");
    await page.loaded("5 of 5");

    const sent = page.server.requests.length;
    release();
    await waitFor(() => page.server.requests.length > sent, "refresh");
    equal(page.server.requests.at(-1), query({ roundId: "round-2" }), "refresh request");
    await page.loaded("5 of 5");
  });

  await scenario("rows name their round and track, also after a new screening", async (page) => {
    page.click("Load more");
    await page.loaded("31 of 31");
    const missing = (title, texts) => texts.filter((text) => !page.card(title).textContent.includes(text));
    equal(missing("Project 31", ["No Round", "General Track"]), [], "fallbacks");
    equal(missing("Project 29", ["Round: Finals", "Track: Fintech"]), [], "names");

    flushSync(() => [...page.card("Project 29").querySelectorAll("button")]
      .find((button) => button.textContent.includes("Run AI Screening")).click());
    await waitFor(() => page.card("Project 29").textContent.includes("screening pending"), "screening status");
    equal(missing("Project 29", ["Round: Finals", "Track: Fintech", "Lead 29"]), [], "names after screening");
  });

  await scenario("filters stay on when another tab was open in between", async (page) => {
    page.choose("Round", "round-2");
    await page.loaded("5 of 5");
    const sent = page.server.requests.length;
    page.click("Settings");
    await page.openSubmissions();
    await waitFor(() => page.server.requests.length > sent, "request of the second visit");
    await page.loaded("5 of 5");
    equal(page.server.requests.slice(sent), [query({ roundId: "round-2" })], "requests of the second visit");
    equal(page.select("Round").value, "round-2", "round select");
  });

  await scenario("a deleted track or round is no longer applied", async (page) => {
    page.choose("Track", "track-2");
    await page.loaded("2 of 2");
    page.click("Settings");
    const track = [...page.host.querySelectorAll("h4")].find((title) => title.textContent === "Fintech").parentElement;
    flushSync(() => track.querySelector('[title="Delete Track"]').click());
    await waitFor(() => !page.host.textContent.includes("Fintech"), "track removal");
    await page.openSubmissions();
    await page.loaded("20 of 31");
    equal(page.server.requests.at(-1), query(), "request without the track");

    page.choose("Round", "round-2");
    await page.loaded("5 of 5");
    const sent = page.server.requests.length;
    page.click("Settings");
    page.server.rounds = [qualifier];
    await page.openSubmissions();
    await page.loaded("20 of 31");
    equal(page.server.requests.slice(sent), [query()], "requests once the round is gone");
    equal([...page.select("Round").options].map((option) => option.textContent), ["All rounds", "Qualifier"], "round options");
  });

  await scenario("another event starts without filters and hides the empty selects", async (page) => {
    page.choose("Round", "round-2");
    page.choose("Track", "track-1");
    await page.loaded("3 of 3");

    await page.router.navigate("/organizer/events/event-2/edit");
    await waitFor(() => !page.select("Round"), "other event");
    await page.openSubmissions();
    await page.loaded("0 of 0");
    equal(
      page.server.requests.filter((request) => request.eventId === "event-2"),
      [{ eventId: "event-2", page: 1, limit: 20 }],
      "requests for the other event"
    );
    equal([page.select("Round"), page.select("Track")], [null, null], "selects");
  });

  const report = document.createElement("pre");
  report.id = "submission-filters-test-results";
  report.textContent = encodeURIComponent(JSON.stringify(results));
  document.body.appendChild(report);
}

runAll();
