const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");

const prisma = require("../lib/prisma");
const logger = require("../lib/logger");
const live = require("../lib/live");
const { deleteObject } = require("../lib/storage");
const ApiError = require("../utils/ApiError");
const { del, delPattern, cacheKeys } = require("../lib/cache");
const { hashPassword, verifyPassword } = require("../utils/password");
const { PRIVACY_NOTICE_VERSION, CONSENT_PURPOSE } = require("../config/privacy.constants");

// Orders still in checkout or on their way. Deleting the account mid-delivery
// would leave the shopper unable to track, cancel or return them, so deletion
// waits until every order is delivered or cancelled.
const OPEN_ORDER_STATUSES = ["PENDING", "CONFIRMED", "PACKED", "SHIPPED"];

const DELETED_NAME = "Deleted customer";
const deletedEmailFor = (userId) => `deleted-${userId}@deleted.invalid`;

// ------------------------------ settings ------------------------------

const SETTINGS_SELECT = {
  ageConfirmedAt: true,
  consents: {
    orderBy: { grantedAt: "desc" },
    select: { purpose: true, noticeVersion: true, grantedAt: true, withdrawnAt: true },
  },
  _count: { select: { oauthAccounts: true } },
};

function toSettings(user) {
  // Rows come newest first, so find() returns the current state per purpose.
  const account = user.consents.find(
    (c) => c.purpose === CONSENT_PURPOSE.ACCOUNT && !c.withdrawnAt,
  );
  const marketing = user.consents.find((c) => c.purpose === CONSENT_PURPOSE.MARKETING);

  return {
    noticeVersion: PRIVACY_NOTICE_VERSION,
    // null for accounts created before consent was recorded: the app should
    // show them the notice and ask once.
    account: account
      ? {
          agreedAt: account.grantedAt.toISOString(),
          noticeVersion: account.noticeVersion,
          isCurrent: account.noticeVersion === PRIVACY_NOTICE_VERSION,
        }
      : null,
    marketing: {
      granted: Boolean(marketing && !marketing.withdrawnAt),
      updatedAt: marketing
        ? (marketing.withdrawnAt || marketing.grantedAt).toISOString()
        : null,
    },
    ageConfirmedAt: user.ageConfirmedAt ? user.ageConfirmedAt.toISOString() : null,
    // Anyone who can sign in through Google, Facebook or X proves themselves by
    // typing DELETE; a password-only account must also enter its password.
    deletionNeedsPassword: user._count.oauthAccounts === 0,
  };
}

async function getPrivacySettings(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: SETTINGS_SELECT,
  });
  if (!user) throw ApiError.notFound("Account not found");
  return toSettings(user);
}

// Giving and withdrawing marketing consent must be equally easy (DPDP Act).
// Granting adds a row; withdrawing stamps the open row, keeping the history.
async function setMarketingConsent(userId, granted) {
  const now = new Date();
  if (granted) {
    const open = await prisma.consent.findFirst({
      where: { userId, purpose: CONSENT_PURPOSE.MARKETING, withdrawnAt: null },
      select: { id: true },
    });
    if (!open) {
      await prisma.consent.create({
        data: {
          userId,
          purpose: CONSENT_PURPOSE.MARKETING,
          noticeVersion: PRIVACY_NOTICE_VERSION,
          source: "settings",
          grantedAt: now,
        },
      });
    }
  } else {
    await prisma.consent.updateMany({
      where: { userId, purpose: CONSENT_PURPOSE.MARKETING, withdrawnAt: null },
      data: { withdrawnAt: now },
    });
  }
  return getPrivacySettings(userId);
}

// ------------------------------ export ------------------------------

// Everything eco holds about the customer, in a form they can read. Secrets
// (password hash, token hashes) and internal payment payloads stay out.
async function exportUserData(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      dateOfBirth: true,
      gender: true,
      address: true,
      aboutYou: true,
      avatarUrl: true,
      emailVerifiedAt: true,
      ageConfirmedAt: true,
      createdAt: true,
      updatedAt: true,
      oauthAccounts: {
        orderBy: { createdAt: "asc" },
        select: { provider: true, providerEmail: true, createdAt: true },
      },
      consents: {
        orderBy: { grantedAt: "asc" },
        select: {
          purpose: true,
          noticeVersion: true,
          source: true,
          grantedAt: true,
          withdrawnAt: true,
        },
      },
      addresses: {
        orderBy: { createdAt: "asc" },
        select: {
          type: true,
          fullName: true,
          phone: true,
          line1: true,
          line2: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
          isDefault: true,
          createdAt: true,
        },
      },
      orders: {
        orderBy: { placedAt: "desc" },
        select: {
          orderNumber: true,
          status: true,
          subtotal: true,
          discount: true,
          shippingFee: true,
          tax: true,
          total: true,
          currency: true,
          couponCode: true,
          shippingName: true,
          shippingPhone: true,
          shippingLine1: true,
          shippingLine2: true,
          shippingCity: true,
          shippingState: true,
          shippingPostalCode: true,
          shippingCountry: true,
          placedAt: true,
          items: {
            select: {
              productName: true,
              variantTitle: true,
              sku: true,
              unitPrice: true,
              quantity: true,
              lineTotal: true,
            },
          },
          payments: {
            orderBy: { createdAt: "asc" },
            select: {
              provider: true,
              providerPaymentId: true,
              amount: true,
              currency: true,
              status: true,
              createdAt: true,
            },
          },
        },
      },
      reviews: {
        orderBy: { createdAt: "desc" },
        select: {
          rating: true,
          title: true,
          comment: true,
          createdAt: true,
          product: { select: { name: true, slug: true } },
        },
      },
      wishlist: {
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, product: { select: { name: true, slug: true } } },
      },
      cart: {
        select: {
          items: {
            select: {
              quantity: true,
              variant: {
                select: { sku: true, title: true, product: { select: { name: true } } },
              },
            },
          },
        },
      },
      contactMessages: {
        orderBy: { createdAt: "desc" },
        select: { fullName: true, email: true, message: true, status: true, createdAt: true },
      },
      notifications: {
        orderBy: { createdAt: "desc" },
        select: { title: true, message: true, readAt: true, emailedAt: true, createdAt: true },
      },
      notificationPreferences: { select: { category: true, inApp: true, email: true } },
    },
  });

  if (!user) throw ApiError.notFound("Account not found");

  const {
    oauthAccounts,
    consents,
    addresses,
    orders,
    reviews,
    wishlist,
    cart,
    contactMessages,
    notifications,
    notificationPreferences,
    ...profile
  } = user;

  return {
    about:
      "This file contains the personal data eco holds about you. Card and UPI details are never stored by eco; Razorpay processes them.",
    exportedAt: new Date().toISOString(),
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    profile: {
      ...profile,
      dateOfBirth: profile.dateOfBirth ? profile.dateOfBirth.toISOString().slice(0, 10) : null,
    },
    signInMethods: oauthAccounts,
    consents,
    addresses,
    orders,
    reviews: reviews.map(({ product, ...review }) => ({ ...review, product })),
    wishlist: wishlist.map(({ product, createdAt }) => ({ product, addedAt: createdAt })),
    cart: cart
      ? cart.items.map((item) => ({
          product: item.variant.product.name,
          variant: item.variant.title,
          sku: item.variant.sku,
          quantity: item.quantity,
        }))
      : [],
    contactMessages,
    notifications,
    notificationPreferences,
  };
}

// ------------------------------ deletion ------------------------------

// Best effort: an uploaded profile photo is personal data too. Photos from a
// sign-in provider live on that provider and are simply forgotten.
async function removeAvatarFile(avatarUrl) {
  if (!avatarUrl) return;
  const match = /\/avatars\/([^/?#]+)$/.exec(avatarUrl);
  if (!match) return;
  const filename = match[1];
  try {
    if (avatarUrl.includes("/media/avatars/")) {
      await fs.unlink(path.resolve(__dirname, "../../public/avatars", filename));
    } else {
      await deleteObject(`avatars/${filename}`);
    }
  } catch (err) {
    if (err.code !== "ENOENT") logger.warn({ err }, "Could not remove a deleted account's avatar");
  }
}

async function invalidateCaches(userId, reviewedProducts) {
  const tasks = [del(cacheKeys.userProfile(userId))];
  if (reviewedProducts.length > 0) {
    tasks.push(delPattern(cacheKeys.allProductListsPattern()));
    for (const { productId, product } of reviewedProducts) {
      tasks.push(del(cacheKeys.reviewSummary(productId)), del(cacheKeys.productById(productId)));
      if (product?.slug) tasks.push(del(cacheKeys.productBySlug(product.slug)));
    }
  }
  await Promise.allSettled(tasks);
}

/**
 * Erases a customer's account at their request (DPDP Act right to erasure).
 *
 * Removed: profile details, sign-in links, sessions, addresses, cart,
 * wishlist, reviews, contact messages, notifications, profile photo.
 * Kept, detached from any identity: past orders and payments, because tax and
 * payment-dispute records must be kept. The phone number on those orders is
 * cleared; name and delivery address stay as the invoice record.
 * The user row stays as an anonymised, inactive stub so those orders still
 * belong to something, and the email address is freed for a new sign-up.
 */
/** Asked for by the customer, who confirms with a password, or done by an admin (adminId). */
async function deleteAccount(userId, { password, adminId } = {}) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      role: true,
      passwordHash: true,
      avatarUrl: true,
      isActive: true,
      deletedAt: true,
      _count: { select: { oauthAccounts: true } },
    },
  });
  // An admin may also delete an account that is switched off.
  if (!user || user.deletedAt || (!user.isActive && !adminId)) {
    throw ApiError.notFound("Account not found");
  }
  if (adminId && user.role === "ADMIN") throw ApiError.conflict("An admin account cannot be deleted here");

  if (!adminId && user._count.oauthAccounts === 0) {
    if (!password) {
      throw ApiError.badRequest("Enter your password to delete your account");
    }
    // 403, not 401: a wrong password here is not an expired session, and a
    // 401 would send the web app into its refresh-and-retry loop.
    const matches = await verifyPassword(password, user.passwordHash);
    if (!matches) throw ApiError.forbidden("Your password is incorrect");
  }

  const openOrders = await prisma.order.count({
    where: { userId, status: { in: OPEN_ORDER_STATUSES } },
  });
  if (openOrders > 0) {
    throw ApiError.conflict(
      adminId
        ? "This customer has an order in progress. You can delete the account once it is delivered or cancelled."
        : "You have an order in progress. You can delete your account once it is delivered or cancelled.",
    );
  }

  const reviewedProducts = await prisma.review.findMany({
    where: { userId },
    select: { productId: true, product: { select: { slug: true } } },
  });

  const now = new Date();
  // A random hash nobody knows: the stub can never be signed in to again.
  const unusableHash = await hashPassword(crypto.randomBytes(32).toString("hex"));

  // One batch transaction: either every trace goes, or nothing changes.
  await prisma.$transaction([
    prisma.refreshToken.deleteMany({ where: { userId } }),
    prisma.passwordResetToken.deleteMany({ where: { userId } }),
    prisma.emailVerificationToken.deleteMany({ where: { userId } }),
    prisma.oAuthExchangeCode.deleteMany({ where: { userId } }),
    prisma.oAuthAccount.deleteMany({ where: { userId } }),
    prisma.address.deleteMany({ where: { userId } }),
    prisma.cart.deleteMany({ where: { userId } }),
    prisma.wishlist.deleteMany({ where: { userId } }),
    prisma.review.deleteMany({ where: { userId } }),
    prisma.contactMessage.deleteMany({
      where: { OR: [{ userId }, { email: user.email }] },
    }),
    prisma.idempotencyKey.deleteMany({ where: { userId } }),
    prisma.notification.deleteMany({ where: { userId } }),
    prisma.notificationPreference.deleteMany({ where: { userId } }),
    prisma.consent.updateMany({
      where: { userId, withdrawnAt: null },
      data: { withdrawnAt: now },
    }),
    prisma.order.updateMany({ where: { userId }, data: { shippingPhone: "" } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        email: deletedEmailFor(userId),
        fullName: DELETED_NAME,
        phone: null,
        dateOfBirth: null,
        gender: null,
        aboutYou: null,
        avatarUrl: null,
        address: null,
        passwordHash: unusableHash,
        emailVerifiedAt: null,
        ageConfirmedAt: null,
        isActive: false,
        deletedAt: now,
      },
    }),
  ]);

  live.disconnectUser(userId);
  await Promise.allSettled([
    removeAvatarFile(user.avatarUrl),
    invalidateCaches(userId, reviewedProducts),
  ]);

  if (adminId) logger.info({ audit: "customer.delete", adminId, customerId: userId }, "Admin deleted a customer's account");
  else logger.info({ userId }, "Account deleted at the customer's request");
  return { deletedAt: now.toISOString() };
}

module.exports = {
  OPEN_ORDER_STATUSES,
  getPrivacySettings,
  setMarketingConsent,
  exportUserData,
  deleteAccount,
};
