export function findDueTasks(tasks, now = Date.now()) {
  return tasks.filter(
    (task) => !task.completed && typeof task.dueAt === "string" && Date.parse(task.dueAt) <= now,
  );
}
