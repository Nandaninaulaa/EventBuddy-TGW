import test from "node:test";
import assert from "node:assert/strict";
import { createChannelReplay } from "../src/utils/channelReplay.js";

class FakeSocket {
  connected = true;
  listeners = new Map();
  replayResponders = [];

  on(name, handler) {
    const handlers = this.listeners.get(name) || new Set();
    handlers.add(handler);
    this.listeners.set(name, handlers);
  }

  off(name, handler) {
    this.listeners.get(name)?.delete(handler);
  }

  timeout() {
    return this;
  }

  emit(name, data, ack) {
    if (name === "join_channel") {
      ack(null, { success: true });
    } else if (name === "channel_replay") {
      const responder = this.replayResponders.shift();
      if (responder) responder(ack, data);
      else ack(null, { success: true, resetRequired: false, hasMore: false, events: [] });
    }
  }

  trigger(name, payload) {
    for (const handler of this.listeners.get(name) || []) handler(payload);
  }
}

const tick = () => new Promise((resolve) => setImmediate(resolve));
const event = (cursor, payload = {}) => ({
  room: "channel_community-general",
  cursor,
  event: "chat_message",
  payload,
});

test("replay/live overlap applies the same cursor only once", async () => {
  const socket = new FakeSocket();
  const applied = [];
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };

  let finishReplay;
  socket.replayResponders.push((ack) => {
    finishReplay = () => ack(null, {
      success: true,
      resetRequired: false,
      hasMore: false,
      events: [event("10-1", { id: "message-1" })],
    });
  });

  const stop = createChannelReplay({
    socket,
    channel: { communityId: "community", channelId: "general" },
    storage,
    key: "cursor",
    refresh: async () => {},
    apply: (item) => applied.push(item.cursor),
    onError: (error) => { throw error; },
  });

  await tick();
  socket.trigger("channel_replay_event", event("10-1", { id: "message-1" }));
  finishReplay();
  await tick();

  assert.deepEqual(applied, ["10-1"]);
  assert.equal(values.get("cursor"), "10-1");
  stop();
});

test("reconnect requests from persisted cursor and applies only newer live events", async () => {
  const socket = new FakeSocket();
  const applied = [];
  const values = new Map([["cursor", "20-2"]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const requestedCursors = [];

  socket.replayResponders.push((ack, data) => {
    requestedCursors.push(data.cursor);
    ack(null, { success: true, resetRequired: false, hasMore: false, events: [] });
  });

  const stop = createChannelReplay({
    socket,
    channel: { communityId: "community", channelId: "general" },
    storage,
    key: "cursor",
    refresh: async () => {},
    apply: (item) => applied.push(item.cursor),
    onError: (error) => { throw error; },
  });

  await tick();
  socket.trigger("channel_replay_event", event("20-2"));
  socket.trigger("channel_replay_event", event("20-3"));
  await tick();

  assert.deepEqual(requestedCursors, ["20-2"]);
  assert.deepEqual(applied, ["20-3"]);
  assert.equal(values.get("cursor"), "20-3");
  stop();
});
