process.env.NODE_ENV = "test";

const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Form = require("../models/Form");
const FormResponse = require("../models/FormResponse");
const { errorHandler } = require("../utils/errorHandler");

function makeQuery(result) {
  const query = {
    select: () => query,
    populate: () => query,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    catch: (reject) => Promise.resolve(result).catch(reject),
  };
  return query;
}

describe("Form response pagination and CSV streaming", () => {
  let server;
  let baseUrl;
  let mockResponses = [];
  let cursorCalls = 0;
  let awaitedQueryCalls = 0;
  let lastCursorOptions = null;
  let lastSort = null;
  let lastSkip = null;
  let lastLimit = null;

  const mockUsers = {
    "u-owner": {
      _id: "u-owner",
      role: "organizer",
      email: "owner@forms.test",
      isVerified: true,
    },
    "u-other": {
      _id: "u-other",
      role: "organizer",
      email: "other@forms.test",
      isVerified: true,
    },
    "u-admin": {
      _id: "u-admin",
      role: "admin",
      email: "admin@forms.test",
      isVerified: true,
    },
  };

  const mockForm = {
    _id: "form-1",
    title: "Response export test",
    event: { _id: "event-1", organizer: "u-owner" },
    fields: [
      { label: "Email" },
      { label: "Notes" },
      { label: "Choices" },
    ],
  };

  const originals = {
    userFindById: User.findById,
    formFindById: Form.findById,
    responseFind: FormResponse.find,
    responseCountDocuments: FormResponse.countDocuments,
  };

  const signToken = (id) =>
    jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "1h" });

  const makeResponse = (id, submittedAt, answers = {}) => ({
    _id: id,
    form: "form-1",
    submittedAt: new Date(submittedAt),
    answers,
  });

  const sortRows = (rows, sort) => {
    const entries = Object.entries(sort || {});
    return rows.sort((left, right) => {
      for (const [field, direction] of entries) {
        const a = left[field] instanceof Date
          ? left[field].getTime()
          : String(left[field] ?? "");
        const b = right[field] instanceof Date
          ? right[field].getTime()
          : String(right[field] ?? "");
        if (a < b) return -1 * direction;
        if (a > b) return 1 * direction;
      }
      return 0;
    });
  };

  before(async () => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || "test-jwt-secret-key-minimum-32-chars";

    User.findById = (id) => makeQuery(mockUsers[id?.toString()] || null);
    Form.findById = (id) => makeQuery(id?.toString() === "form-1" ? mockForm : null);

    FormResponse.countDocuments = async (filter) =>
      mockResponses.filter((response) => response.form === filter.form.toString()).length;

    FormResponse.find = (filter) => {
      let rows = mockResponses.filter(
        (response) => response.form === filter.form.toString()
      );
      const query = {
        sort: (spec) => {
          lastSort = spec;
          rows = sortRows([...rows], spec);
          return query;
        },
        skip: (amount) => {
          lastSkip = amount;
          rows = rows.slice(amount);
          return query;
        },
        limit: (amount) => {
          lastLimit = amount;
          rows = rows.slice(0, amount);
          return query;
        },
        lean: () => query,
        then: (resolve, reject) => {
          awaitedQueryCalls += 1;
          return Promise.resolve(rows).then(resolve, reject);
        },
        cursor: (options) => {
          cursorCalls += 1;
          lastCursorOptions = options;
          const cursorRows = [...rows];
          let index = 0;
          return {
            async next() {
              return cursorRows[index++] || null;
            },
            async close() {},
            async *[Symbol.asyncIterator]() {
              while (index < cursorRows.length) {
                yield cursorRows[index++];
              }
            },
          };
        },
      };
      return query;
    };

    const app = express();
    app.use("/api/forms", require("../routes/forms"));
    app.use(errorHandler);

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, "127.0.0.1", () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    User.findById = originals.userFindById;
    Form.findById = originals.formFindById;
    FormResponse.find = originals.responseFind;
    FormResponse.countDocuments = originals.responseCountDocuments;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  const getHeaders = (userId) => ({
    Authorization: `Bearer ${signToken(userId)}`,
  });

  const seedOrderedResponses = () => {
    mockResponses = [
      makeResponse("r1", "2026-01-01T10:00:00.000Z"),
      makeResponse("r2", "2026-01-03T10:00:00.000Z"),
      makeResponse("r3", "2026-01-03T10:00:00.000Z"),
      makeResponse("r4", "2026-01-02T10:00:00.000Z"),
      makeResponse("r5", "2026-01-01T10:00:00.000Z"),
    ];
    lastSort = null;
    lastSkip = null;
    lastLimit = null;
  };

  test("returns the requested page in stable submittedAt and _id order with metadata", async () => {
    seedOrderedResponses();

    const response = await fetch(
      `${baseUrl}/api/forms/form-1/responses?page=2&limit=2`,
      { headers: getHeaders("u-owner") }
    );
    assert.equal(response.status, 200);

    const body = await response.json();
    assert.deepEqual(body.responses.map((item) => item._id), ["r4", "r5"]);
    assert.equal(body.count, 5);
    assert.equal(body.totalCount, 5);
    assert.deepEqual(body.pagination, {
      page: 2,
      currentPage: 2,
      limit: 2,
      totalPages: 3,
      totalCount: 5,
    });
    assert.deepEqual(lastSort, { submittedAt: -1, _id: -1 });
    assert.equal(lastSkip, 2);
    assert.equal(lastLimit, 2);
  });

  test("uses safe defaults for invalid page and limit query values", async () => {
    seedOrderedResponses();

    const response = await fetch(
      `${baseUrl}/api/forms/form-1/responses?page=0&limit=not-a-number`,
      { headers: getHeaders("u-owner") }
    );
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.pagination.currentPage, 1);
    assert.equal(body.pagination.limit, 20);
    assert.equal(body.pagination.totalPages, 1);
    assert.equal(body.responses.length, 5);
  });

  test("caps requested page size at 100", async () => {
    mockResponses = Array.from({ length: 105 }, (_, index) =>
      makeResponse(`r-${index + 1}`, new Date(2026, 0, 1, 0, index).toISOString())
    );

    const response = await fetch(
      `${baseUrl}/api/forms/form-1/responses?limit=500`,
      { headers: getHeaders("u-owner") }
    );
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.responses.length, 100);
    assert.equal(body.pagination.limit, 100);
    assert.equal(body.pagination.totalCount, 105);
    assert.equal(body.pagination.totalPages, 2);
  });

  test("returns an empty response page for out-of-range page numbers", async () => {
    seedOrderedResponses();

    const response = await fetch(
      `${baseUrl}/api/forms/form-1/responses?page=9&limit=2`,
      { headers: getHeaders("u-owner") }
    );
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.responses, []);
    assert.equal(body.pagination.currentPage, 9);
    assert.equal(body.pagination.totalPages, 3);
    assert.equal(body.totalCount, 5);
  });

  test("returns an empty first page and zero total pages when the form has no responses", async () => {
    mockResponses = [];

    const response = await fetch(`${baseUrl}/api/forms/form-1/responses`, {
      headers: getHeaders("u-owner"),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.responses, []);
    assert.equal(body.pagination.currentPage, 1);
    assert.equal(body.pagination.totalPages, 0);
    assert.equal(body.totalCount, 0);
  });

  test("preserves owner and admin access while rejecting another organizer", async () => {
    seedOrderedResponses();

    const forbidden = await fetch(
      `${baseUrl}/api/forms/form-1/responses`,
      { headers: getHeaders("u-other") }
    );
    assert.equal(forbidden.status, 403);

    const allowedAdmin = await fetch(
      `${baseUrl}/api/forms/form-1/responses`,
      { headers: getHeaders("u-admin") }
    );
    assert.equal(allowedAdmin.status, 200);
  });

  test("streams CSV rows from a cursor with proper CSV escaping", async () => {
    mockResponses = [
      makeResponse("r-2", "2026-02-02T12:00:00.000Z", {
        Email: "second@example.test",
        Notes: 'Includes, comma and "quoted" text',
        Choices: ["red", "blue"],
      }),
      makeResponse("r-1", "2026-02-01T12:00:00.000Z", {
        Email: "first@example.test",
        Notes: "Simple note",
        Choices: [],
      }),
    ];
    cursorCalls = 0;
    awaitedQueryCalls = 0;

    const response = await fetch(
      `${baseUrl}/api/forms/form-1/export`,
      { headers: getHeaders("u-owner") }
    );
    const csv = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/csv/);
    assert.match(response.headers.get("content-disposition"), /responses-form-1\.csv/);
    assert.equal(cursorCalls, 1);
    assert.equal(awaitedQueryCalls, 0, "export must not await a fully materialized query");
    assert.deepEqual(lastSort, { submittedAt: -1, _id: -1 });
    assert.equal(lastCursorOptions.batchSize, 250);
    assert.match(csv, /"Response ID","Date Submitted","Email","Notes","Choices"/);
    assert.match(csv, /"r-2","2026-02-02T12:00:00\.000Z","second@example\.test","Includes, comma and ""quoted"" text","red; blue"/);
    assert.match(csv, /"r-1","2026-02-01T12:00:00\.000Z","first@example\.test","Simple note",""/);
  });

  test("enforces ownership before starting a CSV cursor", async () => {
    seedOrderedResponses();
    cursorCalls = 0;

    const response = await fetch(
      `${baseUrl}/api/forms/form-1/export`,
      { headers: getHeaders("u-other") }
    );

    assert.equal(response.status, 403);
    assert.equal(cursorCalls, 0);
  });
});
