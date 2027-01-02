// What `require("supertest")` gives in the tests (moduleNameMapper in the Jest settings).
//
// Supertest opens the app on every address of the computer and then asks 127.0.0.1.
// macOS also gives out a port that another program already holds on 127.0.0.1, and then
// that program answers: now and then a test got a 404 or "socket hang up" from a stranger.
// On 127.0.0.1 itself a port belongs to one program only.
const http = require("node:http");
const request = require("supertest/index.js");

const { Test } = request;
const { end } = Test.prototype;

// Every request gets a server of its own, unless the test opened one. Supertest closes it.
Test.prototype.serverAddress = function serverAddress(server, path) {
  const opened = server.address();
  if (!opened) this._server = http.createServer(...server.listeners("request"));
  return `http://127.0.0.1${opened ? `:${opened.port}` : ""}${path}`;
};

// Opening one address takes a moment, so the port is only known here.
Test.prototype.end = function endOnLocalhost(done) {
  if (!this._server) return end.call(this, done);
  this._server.listen(0, "127.0.0.1", () => {
    this.url = this.url.replace("//127.0.0.1", `//127.0.0.1:${this._server.address().port}`);
    end.call(this, done);
  });
  return this;
};

module.exports = request;
