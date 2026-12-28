const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const env = require("../config/env");
const { uploadObject } = require("../lib/storage");
const prisma = require("../lib/prisma");
const { toWebp } = require("../utils/images");
const publicMediaUrl = require("../utils/publicMediaUrl");

const CONTENT_TYPE = "image/webp";
// Sharp on every screen, without keeping what a camera produces.
const PICTURE_SIDE = 2000;
const AVATAR_SIDE = 512;

async function storeFile(file, userId, folder, maxSide) {
  const body = await toWebp(file.buffer, { maxSide });
  const prefix = userId ? `${userId}-` : "";
  const filename = `${prefix}${Date.now()}-${crypto.randomBytes(4).toString("hex")}.webp`;
  const key = `${folder}/${filename}`;

  if (env.STORAGE_ACCESS_KEY && env.STORAGE_SECRET_KEY) {
    const { url } = await uploadObject({
      key,
      body,
      contentType: CONTENT_TYPE,
      isPublic: true,
    });
    return { url, filename, size: body.length };
  }

  const directory = path.resolve(__dirname, "../../public", folder);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, filename), body);
  return { url: publicMediaUrl(`/media/${key}`), filename, size: body.length };
}

async function uploadFile(file, userId, isAvatar) {
  const { url, filename, size } = await storeFile(file, userId, "uploads", isAvatar ? AVATAR_SIDE : PICTURE_SIDE);
  if (userId && isAvatar) {
    await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: url },
    });
  }

  return {
    url,
    publicUrl: url,
    filename,
    originalName: file.originalname,
    mimetype: CONTENT_TYPE,
    size,
  };
}

async function storeAvatar(file, userId) {
  const { url } = await storeFile(file, userId, "avatars", AVATAR_SIDE);
  return url;
}

module.exports = { uploadFile, storeAvatar };
