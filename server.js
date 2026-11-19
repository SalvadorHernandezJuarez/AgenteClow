import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { interpretMessage } from "./src/assistant.js";
import { TaskStore } from "./src/task-store.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const dataFile = process.env.CLOW_DATA_FILE ?? path.join(root, "data", "tasks.json");
const store = new TaskStore(path.resolve(dataFile));
const assets = new Map([
  ["/", ["public/index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["public/app.js", "text/javascript; charset=utf-8"]],
  ["/reminders.js", ["public/reminders.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["public/styles.css", "text/css; charset=utf-8"]],
]);

await store.load();

const server = createServer(async (request, response) => {
  try {
    await routeRequest(request, response);
  } catch (error) {
    console.error(error);
    const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
    sendJson(response, status, {
      error: status < 500 ? error.message : "Ocurrió un error interno. Revisa el registro del servidor.",
    });
  }
});

server.listen(Number(process.env.PORT ?? 4173), "127.0.0.1", () => {
  console.log(`Clow está listo en http://127.0.0.1:${server.address().port}`);
});

async function routeRequest(request, response) {
  const url = new URL(request.url, "http://127.0.0.1");
  if (request.method === "GET" && assets.has(url.pathname)) {
    const [file, contentType] = assets.get(url.pathname);
    const content = await readFile(path.join(root, file));
    response.writeHead(200, { "Content-Type": contentType, "X-Content-Type-Options": "nosniff" });
    response.end(content);
    return;
  }

  if (url.pathname === "/api/tasks" && request.method === "GET") {
    sendJson(response, 200, { tasks: store.list() });
    return;
  }

  if (url.pathname === "/api/tasks" && request.method === "POST") {
    const body = await readJson(request);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 200) {
      sendJson(response, 400, { error: "El título debe tener entre 1 y 200 caracteres." });
      return;
    }
    if (body.dueAt != null && !isValidDate(body.dueAt)) {
      sendJson(response, 400, { error: "La fecha indicada no es válida." });
      return;
    }
    const task = await store.create({
      title,
      dueAt: body.dueAt ? new Date(body.dueAt).toISOString() : null,
    });
    sendJson(response, 201, { task });
    return;
  }

  const taskRoute = url.pathname.match(/^\/api\/tasks\/([0-9a-f-]+)$/i);
  if (taskRoute && request.method === "PATCH") {
    const body = await readJson(request);
    if (typeof body.completed !== "boolean") {
      sendJson(response, 400, { error: "El campo completed debe ser verdadero o falso." });
      return;
    }
    const task = await store.update(taskRoute[1], { completed: body.completed });
    sendJson(response, task ? 200 : 404, task ? { task } : { error: "No se encontró la tarea." });
    return;
  }

  if (taskRoute && request.method === "DELETE") {
    const deleted = await store.delete(taskRoute[1]);
    sendJson(response, deleted ? 200 : 404, deleted ? { ok: true } : { error: "No se encontró la tarea." });
    return;
  }

  if (url.pathname === "/api/assistant" && request.method === "POST") {
    const body = await readJson(request);
    if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 1000) {
      sendJson(response, 400, { error: "Escribe un mensaje de hasta 1000 caracteres." });
      return;
    }
    const command = await interpretMessage(body.message.trim());
    const result = await runCommand(command);
    sendJson(response, 200, result);
    return;
  }

  sendJson(response, 404, { error: "No se encontró la ruta." });
}

async function runCommand(command) {
  if (command.action === "create") {
    const task = await store.create(command);
    return { message: `Listo, guardé “${task.title}”${formatDueDate(task.dueAt)}.`, task };
  }
  if (command.action === "list") {
    const tasks = store.list().filter((task) => !task.completed);
    return {
      message: tasks.length
        ? `Tienes ${tasks.length} tarea${tasks.length === 1 ? "" : "s"} pendiente${tasks.length === 1 ? "" : "s"}.`
        : "No tienes tareas pendientes. ¡Todo al día!",
      tasks,
    };
  }
  if (command.action === "complete") {
    const query = command.taskQuery.toLocaleLowerCase("es");
    const matches = store.list().filter(
      (task) => !task.completed && (task.id === command.taskQuery || task.title.toLocaleLowerCase("es").includes(query)),
    );
    if (matches.length !== 1) {
      return {
        message: matches.length
          ? "Encontré varias tareas con ese nombre. Sé un poco más específico."
          : "No encontré una tarea pendiente con ese nombre.",
      };
    }
    const task = await store.update(matches[0].id, { completed: true });
    return { message: `¡Hecho! Completé “${task.title}”.`, task };
  }
  return {
    message: "Puedo guardar tareas, mostrar tus pendientes y marcar tareas como completadas. Prueba: “Recuérdame comprar leche mañana”.",
  };
}

function formatDueDate(dueAt) {
  if (!dueAt) return "";
  const date = new Date(dueAt);
  return ` para el ${new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" }).format(date)}`;
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 16_384) {
      const error = new Error("La solicitud es demasiado grande.");
      error.statusCode = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("El cuerpo de la solicitud debe ser JSON válido.");
    error.statusCode = 400;
    throw error;
  }
}

function isValidDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(value));
}
