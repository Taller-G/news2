# news2 — El Boilerplate con Fun Facts

Boilerplate full-stack (React + Express + PostgreSQL) con una landing donde el
boilerplate es el protagonista y cuenta chistes sobre su vida. Los usuarios
pueden agregar los suyos, firmados con su nombre, y se comparten entre todos
con persistencia en PostgreSQL.

## Stack

- **client/** — React 18 + Vite + react-router-dom (JavaScript, CSS plano)
- **server/** — Node + Express, `pg` directo (sin ORM)
- **PostgreSQL 16** en Docker Compose (puerto host **5434**)

## Cómo correrlo

```bash
npm install          # instala client y server (npm workspaces)
npm run db:up        # levanta PostgreSQL en Docker (puerto 5434)
npm run db:migrate   # crea la tabla jokes y la puebla con 6 chistes seed
npm run dev          # server en :3001 + client en :5173 (proxy /api)
```

Abrí http://localhost:5173 — la home enlaza a `/fun-facts`.

El server lee `DATABASE_URL` y `PORT` del entorno (ver `server/.env.example`);
sin `.env` usa los defaults que matchean el docker-compose.

## API

- `GET /api/jokes` → los 100 chistes más nuevos, en orden cronológico
  (más viejo primero). Sin rate limit.
- `POST /api/jokes` → `{ text, author }`. Valida: texto no vacío y ≤ 500
  caracteres, autor no vacío y ≤ 100. Responde `201` con el chiste creado,
  `400` si la validación falla, `429` si se pasó el rate limit, `503` si la
  base no responde.

### Rate limit de publicación

`POST /api/jokes` acepta hasta **5 chistes por IP cada 10 minutos** (ventana
deslizante; cuentan todos los intentos, incluso los fallidos). Al pasarse
responde `429` con `{ error }` en castellano y el header `Retry-After` con los
segundos que faltan. El estado vive en memoria del proceso (se reinicia con el
server). Configurable en `server/.env`:

- `JOKE_POST_LIMIT` (default `5`) y `JOKE_POST_WINDOW_SECONDS` (default `600`).
- `TRUST_PROXY` — por defecto vacío: `X-Forwarded-For` se **ignora** y se usa
  la IP de la conexión, así nadie puede elegir su IP para esquivar el límite.
  Configuralo solo detrás de un reverse proxy propio (número de saltos, ej. `1`,
  o IPs/subredes del proxy). En desarrollo todo llega vía el proxy de Vite
  desde `127.0.0.1`, así que el límite es compartido por todos los que usen
  esa máquina.

## Comportamiento de la página fun-facts

- Chistes en 4 formatos: tarjetas, blockquotes, burbujas de chat con avatar y
  ticker/marquee; se reparten por índice (`i % 3`) entre las secciones.
- Polling cada 10 s para traer chistes nuevos sin recargar.
- Estados: skeleton al cargar, vacío amigable sin chistes, banner de error si
  la API/DB no responden.
