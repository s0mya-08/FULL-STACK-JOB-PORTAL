import { redis } from "../utils/redis.js";

export function limits(env = process.env) {
  const production = env.NODE_ENV === "production";
  return {
    auth: Number(env.AUTH_LIMIT) || (production ? 5 : 30),
    recommend: Number(env.RECOMMEND_LIMIT) || (production ? 10 : 30),
    general: Number(env.API_LIMIT) || (production ? 100 : 300)
  };
}

// Check the current window and optionally consume one request, atomically.
// Blocked requests never extend the expiry.
const windowScript = `
  local count = tonumber(redis.call('GET', KEYS[1]) or '0')
  if count >= tonumber(ARGV[2]) then
    return redis.call('PTTL', KEYS[1])
  end
  if ARGV[3] == 'count' then
    if redis.call('INCR', KEYS[1]) == 1 then
      redis.call('EXPIRE', KEYS[1], ARGV[1])
    end
  end
  return -1
`;

const labels = {
  login: "Too many failed login attempts",
  register: "Too many signup requests",
  recommend: "Too many recommendation requests",
  general: "Too many API requests"
};

export function rateLimit(name, limit, seconds, client) {
  return async (req, res, next) => {
    const connection = client ?? redis;
    if (!connection?.isReady) return next();
    const id = name === "recommend" ? req.id : req.ip;
    const key = "portal:limit:" + name + ":" + id;

    async function blocked(mode) {
      try {
        const remaining = await connection.eval(windowScript, {
          keys: [key], arguments: [String(seconds), String(limit), mode]
        });
        if (remaining < 0) return false;
        const retryAfter = Math.max(1, Math.ceil(remaining / 1000));
        const wait = retryAfter === 1 ? "1 second" : retryAfter + " seconds";
        res.set("Retry-After", String(retryAfter));
        res.status(429).json({ success: false, retryAfter, message: labels[name] + ". Try again in " + wait + "." });
        return true;
      } catch {
        console.warn("Redis rate limit unavailable");
        return false;
      }
    }

    if (name === "login") {
      if (await blocked("check")) return;
      req.recordLoginFailure = () => blocked("count");
    } else if (await blocked("count")) return;
    next();
  };
}
