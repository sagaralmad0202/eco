const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");

jest.mock("../src/lib/prisma", () => ({ user: { update: jest.fn() } }));
jest.mock("../src/lib/storage", () => ({ uploadObject: jest.fn() }));

const env = require("../src/config/env");
const prisma = require("../src/lib/prisma");
const { uploadObject } = require("../src/lib/storage");
const { storeAvatar, uploadFile } = require("../src/services/upload.service");

const picture = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: "#2f6f4e" } });
const asFile = (buffer, name = "profile.PNG", mimetype = "image/png") => ({
  originalname: name,
  mimetype,
  buffer,
  size: buffer.length,
});

let mkdir;
let writeFile;
const storage = { key: env.STORAGE_ACCESS_KEY, secret: env.STORAGE_SECRET_KEY };
beforeEach(() => {
  jest.clearAllMocks();
  mkdir = jest.spyOn(fs, "mkdir").mockResolvedValue();
  writeFile = jest.spyOn(fs, "writeFile").mockResolvedValue();
});
afterEach(() => {
  jest.restoreAllMocks();
  env.STORAGE_ACCESS_KEY = storage.key;
  env.STORAGE_SECRET_KEY = storage.secret;
});

test.each(["avatars", "uploads"])("local files resolve under public/%s, as WebP", async (folder) => {
  const file = asFile(await picture(40, 30).png().toBuffer());
  const url =
    folder === "avatars" ? await storeAvatar(file, "user1") : (await uploadFile(file, "user1", false)).url;
  const directory = path.resolve(__dirname, "../public", folder);
  const filename = path.basename(new URL(url).pathname);

  expect(filename).toMatch(/^user1-\d+-[a-f0-9]{8}\.webp$/);
  expect(url).toBe(`http://localhost:5000/media/${folder}/${filename}`);
  expect(mkdir).toHaveBeenCalledWith(directory, { recursive: true });
  expect(writeFile.mock.calls[0][0]).toBe(path.join(directory, filename));
  expect(await sharp(writeFile.mock.calls[0][1]).metadata()).toMatchObject({ format: "webp", width: 40, height: 30 });
  expect(prisma.user.update).not.toHaveBeenCalled();
});

test("an avatar submitted through the upload endpoint saves the bucket URL", async () => {
  env.STORAGE_ACCESS_KEY = "test";
  env.STORAGE_SECRET_KEY = "test";
  const url = "https://storage.example/profile.webp";
  uploadObject.mockResolvedValue({ url });

  const data = await uploadFile(asFile(await picture(1000, 500).jpeg().toBuffer(), "me.jpg", "image/jpeg"), "user1", true);

  const sent = uploadObject.mock.calls[0][0];
  expect(sent).toMatchObject({ key: `uploads/${data.filename}`, contentType: "image/webp", isPublic: true });
  // Small enough for a profile picture, in the same shape.
  expect(await sharp(sent.body).metadata()).toMatchObject({ format: "webp", width: 512, height: 256 });
  expect(data).toEqual({
    url,
    publicUrl: url,
    filename: expect.stringMatching(/\.webp$/),
    originalName: "me.jpg",
    mimetype: "image/webp",
    size: sent.body.length,
  });
  expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "user1" }, data: { avatarUrl: url } });
});

describe("what a file really is decides, not its name or type", () => {
  const refused = async (buffer, name, type) => {
    await expect(uploadFile(asFile(Buffer.from(buffer), name, type), "user1", false)).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(writeFile).not.toHaveBeenCalled();
  };

  test("a web page called .png", () => refused("<html><script>alert(1)</script></html>", "a.png", "image/png"));
  test("an SVG called .png", () =>
    refused('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>', "a.png", "image/png"));
  test("an empty file", () => refused("", "a.png", "image/png"));
  test("a picture that was cut off", async () => {
    const whole = await picture(300, 300).png().toBuffer();
    await refused(whole.subarray(0, whole.length / 2), "a.png", "image/png");
  });
  test("a small file that unpacks to a huge picture", async () => {
    const huge = await sharp({
      create: { width: 9000, height: 9000, channels: 3, background: "#000" },
      limitInputPixels: false,
    })
      .png()
      .toBuffer();
    expect(huge.length).toBeLessThan(1024 * 1024);
    await refused(huge, "a.png", "image/png");
  }, 20_000);
});

test("camera details are removed and the picture is turned the right way up", async () => {
  // Orientation 6: the camera was held upright, the stored picture lies on its side.
  const photo = await picture(60, 40)
    .jpeg()
    .withExif({ IFD0: { Copyright: "somebody", Orientation: "6" } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  expect((await sharp(photo).metadata()).exif).toBeDefined();

  await uploadFile(asFile(photo, "photo.jpg", "image/jpeg"), "user1", false);
  const stored = await sharp(writeFile.mock.calls[0][1]).metadata();
  expect(stored).toMatchObject({ width: 40, height: 60 });
  expect(stored.exif).toBeUndefined();
});
