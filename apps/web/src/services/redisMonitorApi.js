import api, { API_BASE_URL as BASE_URL, getAccessToken } from "./api";

/**
 * Read a Server-Sent Events stream and hand over the text of each message.
 * Named events (the greeting) and comments (the pings) are not messages.
 */
async function readMessages(body, onMessage) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const blocks = (text + value).split("\n\n");
    // The last block may continue in the next chunk.
    text = blocks.pop();
    for (const block of blocks) {
      const lines = block.split("\n");
      if (lines.some((line) => line.startsWith("event:"))) continue;
      const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart());
      if (data.length) onMessage(data.join("\n"));
    }
  }
}

export const redisMonitorApi = {
  /**
   * Fetch overview metrics (hits, misses, hit ratio, memory, server info)
   */
  async getOverview() {
    const response = await api.get("/admin/redis/overview");
    return response.data?.data || response.data;
  },

  /**
   * Fetch bounded recent event history
   */
  async getRecentEvents(options = {}) {
    const response = await api.get("/admin/redis/events/recent", { params: options });
    return response.data?.data || [];
  },

  /**
   * SCAN-based paginated key discovery
   */
  async getKeys(params = {}) {
    const response = await api.get("/admin/redis/keys", { params });
    return response.data;
  },

  /**
   * Deep key inspection
   */
  async inspectKey(key) {
    const encodedKey = encodeURIComponent(key);
    const response = await api.get(`/admin/redis/keys/${encodedKey}`);
    return response.data?.data || response.data;
  },

  /**
   * Get recorded lifecycle history for a key
   */
  async getKeyLifecycle(key) {
    const encodedKey = encodeURIComponent(key);
    const response = await api.get(`/admin/redis/lifecycle/${encodedKey}`);
    return response.data?.data || response.data;
  },

  /**
   * Get time-series historical performance metrics
   */
  async getAnalytics(range = "1h") {
    const response = await api.get("/admin/redis/analytics", { params: { range } });
    return response.data?.data || response.data;
  },

  /**
   * Delete an individual cache key
   */
  async deleteKey(key) {
    const response = await api.post("/admin/redis/keys/delete", { key });
    return response.data;
  },

  /**
   * Safely invalidate keys matching an approved pattern
   */
  async invalidatePattern(pattern) {
    const response = await api.post("/admin/redis/keys/invalidate", { pattern });
    return response.data;
  },

  /**
   * Open a Server-Sent Events (SSE) live activity stream
   *
   * @param {Function} onEvent - Called for every cache operation event
   * @param {Function} onStatusChange - Called with connection status ('connecting' | 'open' | 'closed' | 'error')
   * @returns {Function} cleanup - Function to disconnect the stream
   */
  subscribeToLiveEvents(onEvent, onStatusChange) {
    const stop = new AbortController();
    let retry = null;

    const connect = async () => {
      onStatusChange?.("connecting");
      try {
        // Not EventSource: it cannot send a header, and a token in the address
        // would end up in server logs.
        const token = getAccessToken();
        const response = await fetch(`${BASE_URL}/admin/redis/events`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          signal: stop.signal,
        });
        if (!response.ok) throw new Error(`The server answered ${response.status}`);
        onStatusChange?.("open");
        await readMessages(response.body, (data) => onEvent(JSON.parse(data)));
        throw new Error("The server closed the stream");
      } catch {
        if (stop.signal.aborted) return;
        onStatusChange?.("error");
        retry = setTimeout(connect, 3000);
      }
    };

    connect();

    return () => {
      stop.abort();
      clearTimeout(retry);
      onStatusChange?.("closed");
    };
  },
};

export default redisMonitorApi;
