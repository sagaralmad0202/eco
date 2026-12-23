const prisma = require("../../lib/prisma");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");

const select = {
  id: true,
  userId: true,
  fullName: true,
  email: true,
  message: true,
  status: true,
  createdAt: true,
};

async function listMessages({ page, limit, q, status }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  const base = contains ? { OR: [{ fullName: contains }, { email: contains }, { message: contains }] } : {};
  const where = { ...base, ...(status && { status }) };
  const [total, items, groups] = await Promise.all([
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      select,
    }),
    prisma.contactMessage.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
  ]);
  return {
    items,
    counts: Object.fromEntries(groups.map((g) => [g.status, g._count._all])),
    pagination: pagination(page, limit, total),
  };
}

async function setMessageStatus(adminId, id, status) {
  const { count } = await prisma.contactMessage.updateMany({ where: { id }, data: { status } });
  if (!count) throw ApiError.notFound("Message not found");
  logger.info({ audit: "message.status", adminId, messageId: id, after: status }, "Admin changed a message");
  return prisma.contactMessage.findUnique({ where: { id }, select });
}

async function deleteMessage(adminId, id) {
  const { count } = await prisma.contactMessage.deleteMany({ where: { id } });
  if (!count) throw ApiError.notFound("Message not found");
  logger.info({ audit: "message.delete", adminId, messageId: id }, "Admin deleted a message");
}

module.exports = { listMessages, setMessageStatus, deleteMessage };
