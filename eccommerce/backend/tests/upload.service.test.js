const fs = require("node:fs/promises");
const path = require("node:path");
const env = require("../src/config/env");
const prisma = require("../src/lib/prisma");
const { uploadObject } = require("../src/lib/storage");
const { storeAvatar, uploadFile } = require("../src/services/upload.service");

jest.mock("../src/config/env", () => ({
  PUBLIC_API_ORIGIN: "http://localhost:5000",
}));
jest.mock("../src/lib/prisma", () => ({ user: { update: jest.fn() } }));
jest.mock("../src/lib/storage", () => ({ uploadObject: jest.fn() }));

const file = {
  originalname: "profile.PNG",
  mimetype: "image/png",
  buffer: Buffer.from("test"),
  size: 4,
};

test.each(["avatars", "uploads"])(
  "local files resolve under public/%s",
  async (folder) => {
    const mkdir = jest.spyOn(fs, "mkdir").mockResolvedValue();
    const writeFile = jest.spyOn(fs, "writeFile").mockResolvedValue();
    try {
      const url =
        folder === "avatars"
          ? await storeAvatar(file, "user1")
          : (await uploadFile(file, "user1", false)).url;
      const directory = path.resolve(__dirname, "../public", folder);
      const filename = path.basename(new URL(url).pathname);

      expect(filename).toMatch(/^user1-\d+-[a-f0-9]{8}\.png$/);
      expect(url).toBe(`http://localhost:5000/media/${folder}/${filename}`);
      expect(mkdir).toHaveBeenCalledWith(directory, { recursive: true });
      expect(writeFile).toHaveBeenCalledWith(
        path.join(directory, filename),
        file.buffer,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    } finally {
      jest.restoreAllMocks();
    }
  },
);

test("an avatar submitted through the upload endpoint saves the bucket URL", async () => {
  env.STORAGE_ACCESS_KEY = "test";
  env.STORAGE_SECRET_KEY = "test";
  const url = "https://storage.example/profile.png";
  uploadObject.mockResolvedValue({ url });

  const data = await uploadFile(file, "user1", true);
  expect(uploadObject).toHaveBeenCalledWith({
    key: `uploads/${data.filename}`,
    body: file.buffer,
    contentType: "image/png",
    isPublic: true,
  });
  expect(data).toEqual({
    url,
    publicUrl: url,
    filename: expect.any(String),
    originalName: "profile.PNG",
    mimetype: "image/png",
    size: 4,
  });
  expect(prisma.user.update).toHaveBeenCalledWith({
    where: { id: "user1" },
    data: { avatarUrl: url },
  });
});
