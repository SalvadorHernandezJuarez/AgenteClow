import test from "node:test";
import assert from "node:assert/strict";
import { interpretMessage } from "../src/assistant.js";

test("interprets a Spanish task with a relative date in local mode", async () => {
  const result = await interpretMessage("Recuérdame comprar leche mañana");
  assert.equal(result.action, "create");
  assert.equal(result.title, "comprar leche");
  assert.ok(result.dueAt);
  assert.equal(new Date(result.dueAt).getHours(), 9);
});

test("interprets list and completion requests in local mode", async () => {
  assert.deepEqual(await interpretMessage("Muestra mis pendientes"), { action: "list" });
  assert.deepEqual(await interpretMessage("Completa llamar al dentista"), {
    action: "complete",
    taskQuery: "llamar al dentista",
  });
});

test("keeps the requested reminder time and moves a past time-only reminder to tomorrow", async () => {
  const now = new Date(2026, 10, 18, 12, 0);
  const result = await interpretMessage("Recuérdame tomar medicina mañana a las 6:30 pm", { now });
  assert.equal(result.title, "tomar medicina");
  assert.equal(new Date(result.dueAt).getHours(), 18);
  assert.equal(new Date(result.dueAt).getMinutes(), 30);

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  assert.equal(new Date(result.dueAt).getDate(), tomorrow.getDate());

  const timeOnly = await interpretMessage("Recuérdame llamar a las 11:30", { now });
  const due = new Date(timeOnly.dueAt);
  assert.equal(due.getDate(), tomorrow.getDate());
  assert.equal(due.getHours(), 11);
});

test("returns help for messages that are not recognized", async () => {
  assert.deepEqual(await interpretMessage("Hola Clow"), { action: "help" });
});

test("uses a configured AI model and validates its response", async () => {
  let requestBody;
  const fetchImpl = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ action: "create", title: "reservar mesa", dueAt: null }) } }],
      }),
    };
  };
  const result = await interpretMessage("Quiero reservar una mesa", {
    apiKey: "test-key",
    fetchImpl,
  });
  assert.equal(result.title, "reservar mesa");
  assert.equal(requestBody.response_format.type, "json_object");
});

test("surfaces AI provider errors instead of hiding them", async () => {
  await assert.rejects(
    interpretMessage("Agrega una tarea", {
      apiKey: "test-key",
      fetchImpl: async () => ({ ok: false, status: 401 }),
    }),
    /status 401/,
  );
});
