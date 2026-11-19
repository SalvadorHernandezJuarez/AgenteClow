import { findDueTasks } from "/reminders.js";

const taskList = document.querySelector("#task-list");
const taskCount = document.querySelector("#task-count");
const assistantForm = document.querySelector("#assistant-form");
const messageInput = document.querySelector("#message");
const reply = document.querySelector("#assistant-reply");
const sendButton = document.querySelector("#send-button");
const notificationToggle = document.querySelector("#notification-toggle");
const completedToggle = document.querySelector("#show-completed");
const notificationPreferenceKey = "clow.notifications-enabled";
let tasks = [];
let showCompleted = false;
let notificationsEnabled = localStorage.getItem(notificationPreferenceKey) === "true";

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
  checkReminders();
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
      const dueDate = new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" }).format(new Date(task.dueAt));
      const overdue = !task.completed && findDueTasks([task]).length > 0;
      due.textContent = overdue ? `Vencida · ${dueDate}` : `Para el ${dueDate}`;
      if (overdue) due.classList.add("overdue");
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

function updateNotificationButton() {
  notificationToggle.textContent = notificationsEnabled ? "Pausar avisos" : "Activar avisos";
  notificationToggle.disabled = !("Notification" in window);
  if (!("Notification" in window)) {
    notificationToggle.textContent = "Avisos no disponibles";
  }
}

function checkReminders() {
  if (!notificationsEnabled || !("Notification" in window) || Notification.permission !== "granted") return;

  const dueTasks = findDueTasks(tasks).filter(
    (task) => localStorage.getItem(`clow.notified.${task.id}`) !== "true",
  );
  if (!dueTasks.length) return;

  const notification = new Notification(
    dueTasks.length === 1 ? "Clow: tienes una tarea pendiente" : `Clow: tienes ${dueTasks.length} tareas pendientes`,
    {
      body: dueTasks.length === 1 ? dueTasks[0].title : `Por ejemplo: ${dueTasks[0].title}`,
      tag: "clow-due-tasks",
    },
  );
  notification.onclick = () => {
    window.focus();
    notification.close();
  };
  for (const task of dueTasks) {
    localStorage.setItem(`clow.notified.${task.id}`, "true");
  }
}

notificationToggle.addEventListener("click", async () => {
  if (notificationsEnabled) {
    notificationsEnabled = false;
    localStorage.setItem(notificationPreferenceKey, "false");
    updateNotificationButton();
    showReply("Pausé los avisos. Puedes volver a activarlos cuando quieras.");
    return;
  }
  if (!("Notification" in window)) {
    showReply("Este navegador no admite notificaciones.");
    return;
  }
  const permission = Notification.permission === "default"
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permission !== "granted") {
    showReply("No tengo permiso para mostrar avisos. Puedes habilitarlos desde la configuración del navegador.");
    return;
  }
  notificationsEnabled = true;
  localStorage.setItem(notificationPreferenceKey, "true");
  updateNotificationButton();
  showReply("Avisos activados. Clow debe permanecer abierto para recordarte las tareas a su hora.");
  checkReminders();
});

updateNotificationButton();
setInterval(checkReminders, 30_000);
loadTasks().catch((error) => showReply(error.message));
