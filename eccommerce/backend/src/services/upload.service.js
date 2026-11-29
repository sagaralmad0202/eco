const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const env = require("../config/env");
const { uploadObject } = require("../lib/storage");
const prisma = require("../lib/prisma");
const publicMediaUrl = require("../utils/publicMediaUrl");

async function storeFile(file, userId, folder) {
  const extension = path.extname(file.originalname).toLowerCase() || ".jpg";
  const prefix = userId ? `${userId}-` : "";
  const filename = `${prefix}${Date.now()}-${crypto.randomBytes(4).toString("hex")}${extension}`;
  const key = `${folder}/${filename}`;

  if (env.STORAGE_ACCESS_KEY && env.STORAGE_SECRET_KEY) {
    const { url } = await uploadObject({
      key,
      body: file.buffer,
      contentType: file.mimetype,
      isPublic: true,
    });
    return { url, filename };
  }

  const directory = path.resolve(__dirname, "../../public", folder);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, filename), file.buffer);
  return { url: publicMediaUrl(`/media/${key}`), filename };
}

async function uploadFile(file, userId, isAvatar) {
  const { url, filename } = await storeFile(file, userId, "uploads");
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
    mimetype: file.mimetype,
    size: file.size,
  };
}

async function storeAvatar(file, userId) {
  const { url } = await storeFile(file, userId, "avatars");
  return url;
}

module.exports = { uploadFile, storeAvatar };
