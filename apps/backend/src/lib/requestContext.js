// Which request (or job) the code is working for right now, without handing it
// from function to function. lib/logger.js writes it into every line, so all
// lines of one request can be found by its id.
const { AsyncLocalStorage } = require("node:async_hooks");

const storage = new AsyncLocalStorage();

/** Adds up how long something took. What runs at the same time counts once. */
function stopwatch() {
  let running = 0;
  let since = 0;
  let done = 0;
  return {
    async time(work) {
      if (!running) since = performance.now();
      running += 1;
      try {
        return await work();
      } finally {
        running -= 1;
        if (!running) done += performance.now() - since;
      }
    },
    total: () => done + (running ? performance.now() - since : 0),
  };
}

/** Runs `work`, and everything it starts, within this context. */
const run = (details, work) => storage.run({ details: { ...details }, outside: stopwatch() }, work);

const current = () => storage.getStore()?.details;

/** Adds what is only known later, such as who is signed in. */
function add(details) {
  const context = storage.getStore();
  if (context) Object.assign(context.details, details);
}

/** How long this request has waited for other companies: outside().total(). */
const outside = () => storage.getStore()?.outside ?? stopwatch();

module.exports = { run, current, add, outside };
