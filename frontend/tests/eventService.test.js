import { test, describe } from "node:test";
import assert from "node:assert";
import eventService from "../src/services/eventService.js";

describe("Frontend eventService Input Validation Tests", () => {
  test("getEventById throws descriptive Error on missing ID", async () => {
    await assert.rejects(
      async () => {
        await eventService.getEventById(null);
      },
      {
        name: "Error",
        message: "Invalid or missing event ID.",
      }
    );

    await assert.rejects(
      async () => {
        await eventService.getEventById("undefined");
      },
      {
        name: "Error",
        message: "Invalid or missing event ID.",
      }
    );

    await assert.rejects(
      async () => {
        await eventService.getEventById("");
      },
      {
        name: "Error",
        message: "Invalid or missing event ID.",
      }
    );
  });

  test("updateEvent throws descriptive Error on missing ID", async () => {
    await assert.rejects(
      async () => {
        await eventService.updateEvent(null, { title: "Updated" });
      },
      {
        name: "Error",
        message: "Invalid or missing event ID.",
      }
    );
  });

  test("deleteEvent throws descriptive Error on missing ID", async () => {
    await assert.rejects(
      async () => {
        await eventService.deleteEvent(undefined);
      },
      {
        name: "Error",
        message: "Invalid or missing event ID.",
      }
    );
  });

  test("updateEventStatus throws descriptive Error on missing ID", async () => {
    await assert.rejects(
      async () => {
        await eventService.updateEventStatus("null", "published");
      },
      {
        name: "Error",
        message: "Invalid or missing event ID.",
      }
    );
  });
});
