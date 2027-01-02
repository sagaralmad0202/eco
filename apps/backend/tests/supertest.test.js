const request = require("supertest");

// Answers with the address it was opened on.
const app = (req, res) => {
  if (req.url === "/cookie") res.setHeader("Set-Cookie", "seen=yes; Path=/");
  res.end(`${req.socket.server.address()?.address} ${req.headers.cookie ?? ""}`.trim());
};

// On all addresses, another program on this computer could answer instead (helpers/supertest.js).
test("the app under test is opened on 127.0.0.1 only", async () => {
  expect((await request(app).get("/?a=1").query({ b: 2 })).text).toBe("127.0.0.1");
});

test("an agent keeps its cookies and can ask twice at the same moment", async () => {
  const agent = request.agent(app);
  await agent.get("/cookie");
  const answers = await Promise.all([agent.get("/"), agent.get("/")]);
  expect(answers.map(({ text }) => text)).toEqual(Array(2).fill("127.0.0.1 seen=yes"));
});
