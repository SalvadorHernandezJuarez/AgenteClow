const taskList = document.querySelector("#task-list");
const taskCount = document.querySelector("#task-count");
const assistantForm = document.querySelector("#assistant-form");
const messageInput = document.querySelector("#message");
const reply = document.querySelector("#assistant-reply");
const sendButton = document.querySelector("#send-button");
const completedToggle = document.querySelector("#show-completed");
let tasks = [];
let showCompleted = false;

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "No se pudo completar la solicitud.");
  return result;
}

async function loadTasks() {
  const result = await request("/api/tasks");
  tasks = result.tasks;
  renderTasks();
}

function renderTasks() {
  const visible = tasks.filter((task) => task.completed === showCompleted);
  taskCount.textContent = String(tasks.filter((task) => !task.completed).length);
  completedToggle.textContent = showCompleted ? "Ver pendientes" : "Ver completadas";
  taskList.replaceChildren();

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = showCompleted ? "Todavía no has completado tareas." : "Tu lista está despejada. Agrega algo cuando quieras.";
    taskList.append(empty);
    return;
  }

  for (const task of visible) {
    const card = document.createElement("article");
    card.className = `task-card${task.completed ? " completed" : ""}`;
    const check = document.createElement("button");
    check.className = "check-button";
    check.type = "button";
    check.setAttribute("aria-label", task.completed ? "Marcar pendiente" : "Completar tarea");
    check.textContent = task.completed ? "✓" : "";
    check.addEventListener("click", () => updateTask(task.id, !task.completed));

    const content = document.createElement("div");
    content.className = "task-content";
    const title = document.createElement("div");
    title.className = "task-title";
    title.textContent = task.title;
    content.append(title);
    if (task.dueAt) {
      const due = document.createElement("div");
      due.className = "task-due";
      due.textContent = `Para el ${new Intl.DateTimeFormat("es", { dateStyle: "long" }).format(new Date(task.dueAt))}`;
      content.append(due);
    }

    const remove = document.createElement("button");
    remove.className = "delete-button";
    remove.type = "button";
    remove.setAttribute("aria-label", "Eliminar tarea");
    remove.textContent = "×";
    remove.addEventListener("click", () => deleteTask(task.id));
    card.append(check, content, remove);
    taskList.append(card);
  }
}

async function updateTask(id, completed) {
  try {
    await request(`/api/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ completed }),
    });
    await loadTasks();
  } catch (error) {
    showReply(error.message);
  }
}

async function deleteTask(id) {
  try {
    await request(`/api/tasks/${id}`, { method: "DELETE" });
    await loadTasks();
  } catch (error) {
    showReply(error.message);
  }
}

function showReply(message) {
  reply.textContent = message;
  reply.hidden = false;
}

assistantForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();
  if (!message) return;
  sendButton.disabled = true;
  sendButton.textContent = "Un momento...";
  try {
    const result = await request("/api/assistant", {
      method: "POST",
      body: JSON.stringify({ message }),
    });
    showReply(result.message);
    messageInput.value = "";
    if (result.tasks) {
      tasks = [...result.tasks, ...tasks.filter((task) => task.completed)];
    }
    if (result.task) {
      const index = tasks.findIndex((task) => task.id === result.task.id);
      if (index === -1) tasks.unshift(result.task);
      else tasks[index] = result.task;
    }
    await loadTasks();
  } catch (error) {
    showReply(error.message);
  } finally {
    sendButton.disabled = false;
    sendButton.innerHTML = 'Enviar <span aria-hidden="true">↗</span>';
    messageInput.focus();
  }
});

completedToggle.addEventListener("click", () => {
  showCompleted = !showCompleted;
  renderTasks();
});

loadTasks().catch((error) => showReply(error.message));
