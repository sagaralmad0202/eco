const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { invalidateReviewCaches } = require("../review.service");

async function listReviews({ page, limit, q, rating }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  const base = contains
    ? {
        OR: [
          { title: contains },
          { comment: contains },
          { product: { name: contains } },
          { user: { fullName: contains } },
        ],
      }
    : {};
  const where = { ...base, ...(rating && { rating }) };
  const [total, reviews, groups] = await Promise.all([
    prisma.review.count({ where }),
    adminReads.review.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        rating: true,
        title: true,
        comment: true,
        createdAt: true,
        user: { select: { id: true, fullName: true } },
        product: {
          select: {
            id: true,
            name: true,
            image: true,
            images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
          },
        },
      },
    }),
    prisma.review.groupBy({ by: ["rating"], where: base, _count: { _all: true } }),
  ]);
  return {
    items: reviews.map(({ product: { images, ...product }, ...review }) => ({
      ...review,
      product: { ...product, image: publicMediaUrl(product.image ?? images[0]?.url ?? null) },
    })),
    counts: Object.fromEntries(groups.map((g) => [g.rating, g._count._all])),
    pagination: pagination(page, limit, total),
  };
}

async function deleteReview(adminId, id) {
  const review = await prisma.review.findUnique({
    where: { id },
    select: { productId: true, userId: true, rating: true },
  });
  if (!review) throw ApiError.notFound("Review not found");
  await prisma.review.delete({ where: { id } });
  invalidateReviewCaches(review.productId);
  logger.info({ audit: "review.delete", adminId, reviewId: id, before: review }, "Admin deleted a review");
}

module.exports = { listReviews, deleteReview };
