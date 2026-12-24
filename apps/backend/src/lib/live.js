// The live connection: tells open browser tabs at once that something changed.
//
// It only carries news. Everything can also be read over the REST API, so a
// closed connection costs speed and never a notification.
//
// Who is listening is decided here, not by the browser:
//   1. a signed-in tab asks the REST API for a ticket (30 seconds, one use);
//   2. it connects and sends the ticket as its first message. Never in the
//      address, because addresses end up in logs;
//   3. the server reads the user from the ticket. There is nothing to subscribe
//      to: a connection gets its own user's messages and no others.
const { createHmac, randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const { WebSocketServer, WebSocket } = require("ws");

const env = require("../config/env");
const logger = require("./logger");
const prisma = require("./prisma");
const { getRedisClient, isRedisReady } = require("./redis");
const { isAllowedOrigin } = require("../middleware/csrf");

const PATH = "/api/notifications/live";
const CHANNEL = "eco:live";
const TICKET_SECONDS = 30;
const SIGN_IN_MS = 5000;
const HEARTBEAT_MS = 25_000;
// A connection is renewed now and then, so a session that ended without us
// noticing does not listen for ever.
const RENEW_MS = 30 * 60_000;
const MAX_PER_USER = 10;
const MAX_WAITING = 200;

const CLOSE = { RENEW: 4000, SIGN_IN: 4401, REPLACED: 4409, ENDED: 4403 };

// A key of its own, made from the access token's: a ticket can never pass for
// an access token, nor the other way round.
const ticketKey = createHmac("sha256", env.JWT_ACCESS_SECRET).update("eco-live-ticket").digest();

const instance = randomUUID();
const users = new Map(); // userId -> Set of sockets
const usedTickets = new Map(); // jti -> when it can be forgotten
let waiting = 0;
let wss = null;
let subscriber = null;
let heartbeat = null;

// --------------------------------- tickets ---------------------------------

function issueTicket(userId) {
  return {
    ticket: jwt.sign({ sub: userId, jti: randomUUID() }, ticketKey, { expiresIn: TICKET_SECONDS }),
    // The admin site is served by Netlify, which cannot pass on a WebSocket, so
    // the browser needs the API's own address. Null: next to the REST API.
    url: liveUrl(),
  };
}

function liveUrl() {
  const origin = process.env.RENDER_EXTERNAL_URL || (env.NODE_ENV === "production" ? env.PUBLIC_API_ORIGIN : null);
  return origin ? `${origin.replace(/^http/, "ws").replace(/\/$/, "")}${PATH}` : null;
}

async function redeemTicket(ticket) {
  const { sub, jti } = jwt.verify(ticket, ticketKey, { algorithms: ["HS256"] });
  const now = Date.now();
  for (const [id, until] of usedTickets) if (until < now) usedTickets.delete(id);
  if (usedTickets.has(jti)) throw new Error("ticket already used");
  usedTickets.set(jti, now + TICKET_SECONDS * 2000);
  if (redisInUse() && isRedisReady()) {
    const first = await getRedisClient().set(`${CHANNEL}:ticket:${jti}`, "1", "EX", TICKET_SECONDS * 2, "NX");
    if (!first) throw new Error("ticket already used");
  }
  const user = await prisma.user.findUnique({ where: { id: sub }, select: { isActive: true } });
  if (!user?.isActive) throw new Error("account is not active");
  return sub;
}

// ------------------------------- connections -------------------------------

const send = (socket, message) => {
  if (socket.readyState === WebSocket.OPEN) socket.send(typeof message === "string" ? message : JSON.stringify(message));
};

function join(userId, socket) {
  const sockets = users.get(userId) ?? new Set();
  users.set(userId, sockets);
  // More than anybody has open: the oldest makes room.
  if (sockets.size >= MAX_PER_USER) sockets.values().next().value.close(CLOSE.REPLACED, "Too many tabs");
  sockets.add(socket);
  socket.once("close", () => {
    sockets.delete(socket);
    if (!sockets.size && users.get(userId) === sockets) users.delete(userId);
  });
}

function onConnection(socket) {
  let userId = null;
  let signingIn = false;
  waiting += 1;
  const signedIn = () => {
    waiting -= 1;
    clearTimeout(tooLate);
  };
  const tooLate = setTimeout(() => socket.close(CLOSE.SIGN_IN, "Sign in first"), SIGN_IN_MS);
  let renew;

  socket.alive = true;
  socket.on("pong", () => {
    socket.alive = true;
  });
  socket.on("error", (err) => logger.debug({ err: err.message }, "[live] Connection error"));
  socket.on("close", () => {
    if (!userId) signedIn();
    clearTimeout(renew);
  });
  socket.on("message", async (data) => {
    // After signing in there is nothing a browser can ask for here.
    if (userId || signingIn) return;
    signingIn = true;
    try {
      const { type, ticket } = JSON.parse(data);
      if (type !== "auth" || typeof ticket !== "string") throw new Error("not a ticket");
      const id = await redeemTicket(ticket);
      if (socket.readyState !== WebSocket.OPEN) return;
      userId = id;
      signedIn();
      join(id, socket);
      // Not all at the same moment after a restart.
      renew = setTimeout(() => socket.close(CLOSE.RENEW, "Renew"), RENEW_MS * (0.8 + Math.random() * 0.4));
      renew.unref();
      send(socket, { type: "ready" });
    } catch (err) {
      logger.debug({ reason: err.message }, "[live] Sign-in refused");
      socket.close(CLOSE.SIGN_IN, "Sign in again");
    }
  });
}

function refuse(socket, status) {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function onUpgrade(req, socket, head) {
  socket.on("error", () => socket.destroy());
  if (req.url.split("?")[0] !== PATH) return refuse(socket, "404 Not Found");
  // Browsers always send Origin; apps and tools outside a browser do not.
  if (req.headers.origin && !isAllowedOrigin(req.headers.origin)) return refuse(socket, "403 Forbidden");
  if (waiting >= MAX_WAITING) return refuse(socket, "503 Service Unavailable");
  wss.handleUpgrade(req, socket, head, onConnection);
}

// ---------------------------- to one user's tabs ----------------------------

function deliver({ userId, message, end }) {
  const sockets = [...(users.get(userId) ?? [])];
  const text = JSON.stringify(message);
  for (const socket of sockets) {
    if (end) socket.close(CLOSE.ENDED, "Signed out");
    else send(socket, text);
  }
}

// Another server may hold the person's connection; Redis passes it on.
const redisInUse = () => Boolean(env.REDIS_URL) && (env.CACHE_ENABLED || env.RATE_LIMIT_ENABLED);

function spread(news) {
  deliver(news);
  if (!redisInUse() || !isRedisReady()) return;
  getRedisClient()
    .publish(CHANNEL, JSON.stringify({ ...news, from: instance }))
    .catch((err) => logger.warn({ err: err.message }, "[live] Could not tell the other servers"));
}

/** Sends a message to every open tab of one user. Never throws. */
const publish = (userId, message) => spread({ userId, message });
/** Ends a user's connections: signed out everywhere, switched off, deleted. */
const disconnectUser = (userId) => spread({ userId, end: true });

function listenToOthers() {
  if (!redisInUse()) return;
  subscriber = getRedisClient().duplicate({
    lazyConnect: false,
    enableOfflineQueue: true,
    commandTimeout: undefined,
    socketTimeout: undefined, // it may be quiet for hours
    maxRetriesPerRequest: null,
  });
  subscriber.on("error", (err) => logger.debug({ err: err.message }, "[live] Redis is away"));
  subscriber.on("message", (_channel, text) => {
    try {
      const news = JSON.parse(text);
      if (news.from !== instance) deliver(news);
    } catch {
      logger.warn("[live] Unreadable message from Redis");
    }
  });
  subscriber.subscribe(CHANNEL).catch(() => {});
}

// ------------------------------ start and stop ------------------------------

function start(server) {
  wss = new WebSocketServer({ noServer: true, clientTracking: true, maxPayload: 4096 });
  server.on("upgrade", onUpgrade);
  heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) {
        socket.terminate();
        continue;
      }
      socket.alive = false;
      socket.ping();
      // A browser does not show pings to the page, so it gets one it can see.
      send(socket, { type: "ping" });
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();
  listenToOthers();
  logger.info({ path: PATH }, "[live] Ready for connections");
}

/** Closes every connection, so the server can stop. The tabs connect again. */
function stop() {
  clearInterval(heartbeat);
  subscriber?.disconnect();
  subscriber = null;
  if (!wss) return;
  for (const socket of wss.clients) {
    socket.close(1012, "Restarting");
    setTimeout(() => socket.terminate(), 1000).unref();
  }
  wss.close();
  wss = null;
}

module.exports = { PATH, CLOSE, issueTicket, publish, disconnectUser, start, stop };
