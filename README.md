# Clow

Tu asistente personal para sacar pendientes de la cabeza y ponerlos en orden. Escribe en español para guardar tareas, consultar lo que tienes pendiente y marcarlo como hecho.

## Empezar

Necesitas Node.js 20 o una versión más reciente. Clow no requiere instalar paquetes.

```powershell
npm start
```

Abre [http://127.0.0.1:4173](http://127.0.0.1:4173). Tus tareas se guardan en `data/tasks.json`, en este equipo.

## Qué puedes decirle

- `Recuérdame comprar leche mañana`
- `Anota llamar al dentista para el viernes a las 18:30`
- `Agrega pagar la luz hoy a las 5 pm`
- `Muestra mis pendientes`
- `Completa llamar al dentista`

Clow entiende frases comunes, fechas como **hoy**, **mañana** y días de la semana, además de horas. Si no indicas una hora, usa las 9:00. También puedes marcar tareas como completadas o eliminarlas desde la lista.

## Avisos

Activa **Activar avisos** desde la página y permite las notificaciones en el navegador. Clow te avisará cuando llegue la fecha y hora de una tarea. La página debe permanecer abierta; por ahora, no hay avisos cuando Clow está cerrado.

## Usar un modelo de IA (opcional)

Clow funciona sin una clave de API: en ese modo interpreta localmente los comandos habituales. Si quieres que un modelo de OpenAI entienda más tipos de frases, configura tu clave antes de iniciarlo:

```powershell
$env:OPENAI_API_KEY = "tu-clave"
$env:OPENAI_MODEL = "gpt-4o-mini" # opcional
npm start
```

Al usar el modelo, el mensaje que escribes se envía a OpenAI para interpretarlo; los títulos de tus tareas no se envían. Clow guarda las tareas y realiza las acciones en este equipo. Sin una clave configurada, no se envían datos a ningún servicio externo.

## Desarrollo

```powershell
npm test
```

El servidor escucha solo en `127.0.0.1`; no queda expuesto a otros equipos de la red.
