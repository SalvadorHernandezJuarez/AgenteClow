# AgenteClow

**Clow** is a local-first personal assistant for capturing and organizing everyday tasks. Write naturally in Spanish to add reminders, review pending work, and mark tasks complete.
Dates are saved with tasks. Optional browser notifications can alert you when tasks are due; allow notifications and keep Clow open for them to work.

## Run locally

Requires Node.js 20 or newer. No packages or external services are needed for local mode.

```powershell
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Tasks are stored in `data/tasks.json` on this computer.

Try:

- `Recuérdame comprar leche mañana`
- `Anota llamar al dentista para el viernes`
- `Muestra mis pendientes`
- `Completa llamar al dentista`

Clow understands common Spanish task phrases and relative dates in local mode. If an OpenAI API key is configured, Clow can also use an AI model to interpret requests:

```powershell
$env:OPENAI_API_KEY = "tu-clave"
$env:OPENAI_MODEL = "gpt-4o-mini" # opcional
npm start
```

With a key configured, the message you send to Clow is sent to OpenAI for interpretation; existing task titles are not sent. Task storage and task actions remain local. Without a key, requests are interpreted locally and no data leaves the computer.

## Development

```powershell
npm test
```

The server listens only on `127.0.0.1`; it is not exposed to the local network.
