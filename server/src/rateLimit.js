// Rate limit en memoria por IP, ventana deslizante.
// Sin dependencias ni tablas: el estado vive en este proceso y se pierde al
// reiniciar, lo cual alcanza para frenar spam de un script contra una sola API.

function positiveInt(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function createRateLimiter({ max, windowMs, message }) {
  // ip -> timestamps (ms) de los intentos dentro de la ventana, del más viejo al más nuevo
  const hits = new Map();

  function prune(timestamps, now) {
    while (timestamps.length && timestamps[0] <= now - windowMs) timestamps.shift();
  }

  // Barrido periódico para que IPs que ya no vuelven no queden en memoria para siempre.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [ip, timestamps] of hits) {
      prune(timestamps, now);
      if (timestamps.length === 0) hits.delete(ip);
    }
  }, Math.min(windowMs, 60_000));
  sweep.unref();

  return function rateLimit(req, res, next) {
    // req.ip respeta `trust proxy`: sin proxy confiable configurado es la IP
    // del socket, así que X-Forwarded-For no se puede usar para esquivar el límite.
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const timestamps = hits.get(ip) ?? [];
    prune(timestamps, now);

    if (timestamps.length >= max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({ error: message });
    }

    timestamps.push(now);
    hits.set(ip, timestamps);
    next();
  };
}

export const JOKE_POST_LIMIT = positiveInt(process.env.JOKE_POST_LIMIT, 5);
export const JOKE_POST_WINDOW_SECONDS = positiveInt(process.env.JOKE_POST_WINDOW_SECONDS, 600);

// Valor para app.set('trust proxy'). Por defecto false: se ignora X-Forwarded-For.
// TRUST_PROXY acepta un número de saltos (ej. "1") o IPs/subredes/nombres que
// entiende Express (ej. "loopback", "10.0.0.0/8, 127.0.0.1").
export function trustProxySetting(raw = process.env.TRUST_PROXY) {
  const value = raw?.trim();
  if (!value || value === 'false' || value === '0') return false;
  if (value === 'true') return true; // confía en cualquier proxy: solo si la API no es alcanzable directo
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}
