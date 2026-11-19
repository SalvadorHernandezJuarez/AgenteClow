import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TaskStore } from "../src/task-store.js";

test("persists created, updated, and deleted tasks", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "clow-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = path.join(directory, "tasks.json");
  const store = new TaskStore(filePath);
  await store.load();

  const task = await store.create({ title: "Comprar café" });
  assert.equal(task.completed, false);
  assert.equal((await readFile(filePath, "utf8")).includes("Comprar café"), true);

  await store.update(task.id, { completed: true });
  const reloaded = new TaskStore(filePath);
  await reloaded.load();
  assert.equal(reloaded.list()[0].completed, true);

  assert.equal(await reloaded.delete(task.id), true);
  assert.deepEqual(reloaded.list(), []);
});

test("serializes concurrent writes without losing tasks", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "clow-store-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = new TaskStore(path.join(directory, "tasks.json"));
  await store.load();

  await Promise.all(
    Array.from({ length: 10 }, (_, index) => store.create({ title: `Tarea ${index}` })),
  );
  assert.equal(store.list().length, 10);
  const persisted = JSON.parse(await readFile(path.join(directory, "tasks.json"), "utf8"));
  assert.equal(persisted.length, 10);
});
