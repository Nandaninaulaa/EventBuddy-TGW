const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { bookingSchema } = require("../utils/schedulingEngine");
const { reserve } = require("../utils/schedulingService");
const Reservation = require("../models/ScheduleReservation");
const Lock = require("../models/ScheduleLock");
test("MongoDB concurrent reservations across events commit only one overlapping booking", { skip: !process.env.SCHEDULING_TEST_MONGODB_URI }, async () => {
  await mongoose.connect(process.env.SCHEDULING_TEST_MONGODB_URI, { dbName: "scheduling_test_" + randomUUID().replace(/-/g, "") });
  try {
    await Promise.all([Reservation.init(), Lock.init()]);
    const event = () => ({ _id: new mongoose.Types.ObjectId() });
    const booking = bookingSchema.parse({ start: "2027-01-01T10:00:00Z", end: "2027-01-01T11:00:00Z", venue: "room", speakers: ["speaker"] });
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => reserve(event(), { ...booking, venue: i % 2 ? "other room" : "room" })));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await Reservation.countDocuments(), 1);
    const adjacent = { ...booking, start: booking.end, end: new Date("2027-01-01T12:00:00Z") };
    assert.ok(await reserve(event(), adjacent));
    assert.equal(await Reservation.countDocuments(), 2);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
