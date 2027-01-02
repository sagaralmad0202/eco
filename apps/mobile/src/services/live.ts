// The live connection to the server (backend: src/lib/live.js). It only brings news; what is
// shown always comes from the REST API. The web shop and the admin have their own copy, for browsers.

const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 60_000;
// The server says something every 25 seconds. Quiet for longer means the connection is dead.
const QUIET_MS = 70_000;

type LiveOptions<Message> = {
  getTicket: () => Promise<{ ticket: string; url: string | null }>;
  /** Where to connect when the ticket names no address. */
  address: string;
  onMessage: (message: Message) => void;
  /** Connected, or not any more. */
  onChange: (live: boolean) => void;
};

/** Stays connected until the returned function is called: connects again after every loss, a little later each time. */
export function connectLive<Message extends { type: string }>({ getTicket, address, onMessage, onChange }: LiveOptions<Message>) {
  let socket: WebSocket | null = null;
  let stopped = false;
  let live = false;
  let losses = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;

  const setLive = (value: boolean) => {
    if (live === value) return;
    live = value;
    onChange(value);
  };

  const close = () => {
    clearTimeout(quiet);
    if (socket) {
      // Late events of the old connection must not count as a second loss.
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      socket.close();
      socket = null;
    }
  };

  const lost = () => {
    close();
    if (stopped) return;
    setLive(false);
    // Not everybody at the same moment after a restart of the server.
    const wait = Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** losses) * (0.5 + Math.random() / 2);
    losses += 1;
    clearTimeout(retry);
    retry = setTimeout(() => void connect(), wait);
  };

  const stillThere = () => {
    clearTimeout(quiet);
    quiet = setTimeout(lost, QUIET_MS);
  };

  async function connect() {
    let ticket: { ticket: string; url: string | null };
    try {
      ticket = await getTicket(); // a new one each time: it works once
    } catch {
      lost();
      return;
    }
    if (stopped) return;
    const current = new WebSocket(ticket.url ?? address);
    socket = current;
    stillThere();
    current.onopen = () => current.send(JSON.stringify({ type: 'auth', ticket: ticket.ticket }));
    current.onclose = lost;
    current.onerror = lost;
    current.onmessage = ({ data }) => {
      stillThere();
      let message: Message;
      try {
        message = JSON.parse(String(data));
      } catch {
        return;
      }
      if (message.type === 'ready') {
        losses = 0;
        setLive(true);
      } else if (message.type !== 'ping') onMessage(message);
    };
  }

  void connect();

  return () => {
    stopped = true;
    clearTimeout(retry);
    close();
  };
}
