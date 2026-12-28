// What the server takes in: one picture per request, up to a size, a few at the
// same time. Storing them is in upload.service.test.js.
const express = require("express");
const request = require("supertest");
const sharp = require("sharp");

const avatarUpload = require("../src/middleware/avatarUpload");
const fileUpload = require("../src/middleware/fileUpload");
const { errorHandler } = require("../src/middleware/errorHandler");
const { toWebp } = require("../src/utils/images");

const MB = 1024 * 1024;
const PNG = { filename: "a.png", contentType: "image/png" };
let answer;
const app = express();
app.post("/photo", fileUpload, (req, res) => answer(req, res));
app.post("/avatar", avatarUpload, (req, res) => answer(req, res));
app.use(errorHandler);

beforeEach(() => {
  answer = (_req, res) => res.sendStatus(201);
});

test.each([
  ["/photo", "image", 10],
  ["/avatar", "avatar", 5],
])("%s says how large a picture may be", async (path, field, limit) => {
  const send = (bytes) => request(app).post(path).attach(field, Buffer.alloc(bytes), PNG);
  expect((await send(limit * MB)).status).toBe(201);
  const { status, body } = await send(limit * MB + 1);
  expect([status, body.error.code]).toEqual([413, "PAYLOAD_TOO_LARGE"]);
  expect(body.error.message).toContain(`${limit} MB`);
});

test("takes one picture per request", async () => {
  const two = await request(app)
    .post("/photo")
    .attach("image", Buffer.alloc(9), PNG)
    .attach("file", Buffer.alloc(9), PNG);
  expect([two.status, two.body.error.message]).toEqual([400, "Please send one picture at a time."]);
});

test("takes five at the same time and asks the next to wait", async () => {
  const waiting = [];
  answer = (_req, res) => waiting.push(res);
  const send = () =>
    request(app)
      .post("/photo")
      .attach("image", Buffer.alloc(9), PNG)
      .then((res) => res);
  const five = Array.from({ length: 5 }, send);
  while (waiting.length < 5) await new Promise((done) => setTimeout(done, 5));

  const sixth = await send();
  expect(sixth.status).toBe(503);
  expect(Number(sixth.headers["retry-after"])).toBeGreaterThan(0);

  waiting.forEach((res) => res.sendStatus(201));
  expect((await Promise.all(five)).map((res) => res.status)).toEqual([201, 201, 201, 201, 201]);
  answer = (_req, res) => res.sendStatus(201);
  expect((await send()).status).toBe(201);
});

test("prepares one picture after the other, also after one that cannot be read", async () => {
  const photo = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#2f6f4e" } })
    .png()
    .toBuffer();
  let most = 0;
  const look = setInterval(() => {
    // Not "queue": there, reading the beginning of a file counts too, and that needs no memory.
    most = Math.max(most, sharp.counters().process);
  }, 1);
  const results = await Promise.allSettled(
    [photo, photo, photo.subarray(0, photo.length / 2), photo, photo].map((file) => toWebp(file, { maxSide: 800 })),
  );
  clearInterval(look);
  expect(results.map((result) => result.status)).toEqual([
    "fulfilled",
    "fulfilled",
    "rejected",
    "fulfilled",
    "fulfilled",
  ]);
  expect(most).toBe(1);
});
