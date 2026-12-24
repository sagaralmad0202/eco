// The live connection to the server (backend: src/lib/live.js). It only brings
// news; what is shown always comes from the REST API. The same file is used by
// the admin (apps/admin/src/lib/live.js): change both.

const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 60_000;
// The server says something every 25 seconds. Quiet for longer means the
// connection is dead, even if the browser has not noticed.
const QUIET_MS = 70_000;

/**
 * Stays connected until stop() is called: connects again after every loss, a
 * little later each time, and at once when the network or the tab comes back.
 *
 * @param {object} options
 * @param {() => Promise<{ ticket: string, url: string | null }>} options.getTicket
 * @param {string} options.address - where to connect when the ticket names no address
 * @param {(message: object) => void} options.onMessage
 * @param {(live: boolean) => void} options.onChange - connected, or not any more
 * @returns {() => void} stop
 */
export function connectLive({ getTicket, address, onMessage, onChange }) {
  let socket = null;
  let stopped = false;
  let connecting = false;
  let live = false;
  let losses = 0;
  let retry;
  let quiet;

  const setLive = (value) => {
    if (live === value) return;
    live = value;
    onChange(value);
  };

  const lost = () => {
    clearTimeout(quiet);
    if (socket) {
      // Late events of the old connection must not count as a second loss.
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      socket.close();
      socket = null;
    }
    setLive(false);
    if (stopped) return;
    // Not everybody at the same moment after a restart of the server.
    const wait = Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** losses) * (0.5 + Math.random() / 2);
    losses += 1;
    clearTimeout(retry);
    retry = setTimeout(connect, wait);
  };

  const stillThere = () => {
    clearTimeout(quiet);
    quiet = setTimeout(lost, QUIET_MS);
  };

  async function connect() {
    clearTimeout(retry);
    if (stopped || connecting || socket) return;
    connecting = true;
    let ticket;
    try {
      ticket = await getTicket(); // a new one each time: it works once
    } catch {
      connecting = false;
      lost();
      return;
    }
    connecting = false;
    if (stopped) return;
    const current = new WebSocket(ticket.url ?? address);
    socket = current;
    stillThere();
    current.onopen = () => current.send(JSON.stringify({ type: "auth", ticket: ticket.ticket }));
    current.onclose = lost;
    current.onerror = lost;
    current.onmessage = ({ data }) => {
      stillThere();
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (message.type === "ready") {
        losses = 0;
        setLive(true);
      } else if (message.type !== "ping") onMessage(message);
    };
  }

  const back = () => {
    if (socket || document.visibilityState === "hidden") return;
    losses = 0;
    connect();
  };
  window.addEventListener("online", back);
  document.addEventListener("visibilitychange", back);
  connect();

  return function stop() {
    stopped = true;
    clearTimeout(retry);
    window.removeEventListener("online", back);
    document.removeEventListener("visibilitychange", back);
    lost();
  };
}
