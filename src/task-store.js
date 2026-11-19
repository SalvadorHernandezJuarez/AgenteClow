import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export class TaskStore {
  #filePath;
  #tasks = [];
  #writeQueue = Promise.resolve();

  constructor(filePath) {
    this.#filePath = filePath;
  }

  async load() {
    try {
      const contents = await readFile(this.#filePath, "utf8");
      const tasks = JSON.parse(contents);
      if (!Array.isArray(tasks)) {
        throw new Error("Task data must be an array");
      }
      this.#tasks = tasks;
    } catch (error) {
      if (error.code === "ENOENT") {
        this.#tasks = [];
        return;
      }
      throw error;
    }
  }

  list() {
    return this.#tasks.map((task) => ({ ...task }));
  }

  create({ title, dueAt = null }) {
    return this.#mutate(() => {
      const task = {
        id: randomUUID(),
        title,
        dueAt,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      this.#tasks.unshift(task);
      return { ...task };
    });
  }

  update(id, updates) {
    return this.#mutate(() => {
      const task = this.#tasks.find((candidate) => candidate.id === id);
      if (!task) return null;
      Object.assign(task, updates);
      return { ...task };
    });
  }

  delete(id) {
    return this.#mutate(() => {
      const index = this.#tasks.findIndex((task) => task.id === id);
      if (index === -1) return false;
      this.#tasks.splice(index, 1);
      return true;
    });
  }

  #mutate(operation) {
    const result = this.#writeQueue.then(async () => {
      const value = operation();
      await mkdir(path.dirname(this.#filePath), { recursive: true });
      const temporaryPath = `${this.#filePath}.${process.pid}.tmp`;
      await writeFile(temporaryPath, JSON.stringify(this.#tasks, null, 2), "utf8");
      await rename(temporaryPath, this.#filePath);
      return value;
    });
    this.#writeQueue = result.then(() => undefined, () => undefined);
    return result;
  }
}
