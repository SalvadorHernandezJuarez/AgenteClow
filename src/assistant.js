const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const ACTIONS = new Set(["create", "list", "complete", "help"]);

export async function interpretMessage(message, options = {}) {
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;
  if (apiKey) {
    return interpretWithOpenAI(message, {
      apiKey,
      model: options.model ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini",
      fetchImpl: options.fetchImpl ?? fetch,
    });
  }
  return interpretLocally(message, options.now ?? new Date());
}

function interpretLocally(message, now) {
  const normalized = message.toLocaleLowerCase("es").trim();

  if (/\b(ayuda|help|qué puedes hacer|que puedes hacer)\b/.test(normalized)) {
    return { action: "help" };
  }
  if (/\b(lista|listar|muestra|mostrar|ver|consulta)\b/.test(normalized)
    || /\b(mis|las|tus)\s+(tareas|pendientes|recordatorios)\b/.test(normalized)) {
    return { action: "list" };
  }

  const completion = normalized.match(
    /\b(completa|completar|termina|terminar|finaliza|finalizar|marca como (?:hecha|hecho|completada|completado))\b\s*(.*)/,
  );
  if (completion) {
    const taskQuery = completion[2].trim().replace(/^(?:la tarea|el pendiente)\s+/i, "");
    return taskQuery ? { action: "complete", taskQuery } : { action: "help" };
  }

  const creation = message.match(
    /^\s*(?:por favor\s+)?(?:recuérdame|recuerdame|recuerda|anota|agrega|añade|agenda|crea|crear|tengo que|debo|necesito)\s+(.+?)\s*$/i,
  );
  if (creation) {
    const { title, dueAt } = extractDueDate(creation[1], now);
    if (title) return { action: "create", title, dueAt };
  }

  return { action: "help" };
}

function extractDueDate(text, now) {
  const localDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = /\bmañana\b|\bmanana\b/i;
  const today = /\bhoy\b/i;
  const weekdayNames = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  let date = null;
  let title = text;

  if (tomorrow.test(text)) {
    date = new Date(localDate);
    date.setDate(date.getDate() + 1);
    title = title.replace(tomorrow, "");
  } else if (today.test(text)) {
    date = localDate;
    title = title.replace(today, "");
  } else {
    const weekdayPattern = new RegExp(`\\b(?:el\\s+)?(${weekdayNames.join("|")})\\b`, "i");
    const match = text.match(weekdayPattern);
    if (match) {
      const targetDay = weekdayNames.indexOf(match[1].toLocaleLowerCase("es"));
      const daysAhead = (targetDay - localDate.getDay() + 7) % 7 || 7;
      date = new Date(localDate);
      date.setDate(date.getDate() + daysAhead);
      title = title.replace(match[0], "");
    }
  }

  const timePattern = /\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?(?:\s*([ap])\.?\s*m\.?)?|\b(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s*m\.?)?\b/i;
  const timeMatch = text.match(timePattern);
  let hour = 9;
  let minute = 0;
  if (timeMatch) {
    hour = Number(timeMatch[1] ?? timeMatch[4]);
    minute = Number(timeMatch[2] ?? timeMatch[5] ?? 0);
    const meridiem = (timeMatch[3] ?? timeMatch[6])?.toLocaleLowerCase("es");
    const validHour = meridiem ? hour >= 1 && hour <= 12 : hour >= 0 && hour <= 23;
    if (validHour && minute >= 0 && minute <= 59) {
      if (meridiem === "p") hour = hour % 12 + 12;
      if (meridiem === "a") hour %= 12;
      title = title.replace(timeMatch[0], "");
      if (!date) {
        date = new Date(localDate);
        const requestedTime = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute);
        if (requestedTime <= now) date.setDate(date.getDate() + 1);
      }
    } else {
      hour = 9;
      minute = 0;
    }
  }

  title = title.replace(/\bpara\s*$/i, "").replace(/\s+/g, " ").trim();
  const dueAt = date ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute).toISOString() : null;
  return { title, dueAt };
}

async function interpretWithOpenAI(message, { apiKey, model, fetchImpl }) {
  const response = await fetchImpl(OPENAI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "Interpreta mensajes de un asistente personal en español. Devuelve solo JSON.",
            'Usa {"action":"create","title":"...","dueAt":null} para crear tareas, con dueAt ISO 8601 si el usuario indica fecha.',
            'Usa {"action":"list"} para consultar tareas, {"action":"complete","taskQuery":"..."} para completar una tarea, o {"action":"help"} si no queda claro.',
            "No inventes acciones ni ejecutes nada. La fecha y hora actuales son " + new Date().toISOString() + ".",
          ].join(" "),
        },
        { role: "user", content: message },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI request failed with status ${response.status}`);
  }
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("OpenAI response did not contain an assistant message");
  }
  let result;
  try {
    result = JSON.parse(content);
  } catch {
    throw new Error("OpenAI response was not valid JSON");
  }
  if (!result || !ACTIONS.has(result.action)) {
    throw new Error("OpenAI response contained an unsupported action");
  }

  if (result.action === "create") {
    if (typeof result.title !== "string" || !result.title.trim()) {
      throw new Error("OpenAI response did not contain a task title");
    }
    if (result.title.trim().length > 200) {
      throw new Error("OpenAI response contained a task title that was too long");
    }
    if (result.dueAt != null && !isValidDate(result.dueAt)) {
      throw new Error("OpenAI response contained an invalid due date");
    }
    return {
      action: "create",
      title: result.title.trim(),
      dueAt: result.dueAt == null ? null : new Date(result.dueAt).toISOString(),
    };
  }
  if (result.action === "complete") {
    if (typeof result.taskQuery !== "string" || !result.taskQuery.trim()) {
      throw new Error("OpenAI response did not contain a task to complete");
    }
    return { action: "complete", taskQuery: result.taskQuery.trim() };
  }
  return { action: result.action };
}

function isValidDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}
