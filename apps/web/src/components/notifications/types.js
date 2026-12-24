import {
  BellIcon,
  CheckCircleIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  QuestionMarkCircleIcon,
  ShieldCheckIcon,
  UserIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";

const GREEN = "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
const AMBER = "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200";
const RED = "bg-red-50 text-danger dark:bg-red-500/15";
const BLUE = "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200";
const PLAIN = "bg-surface-muted text-fg-secondary";

// [icon, colours]. The names of the server's catalogue (backend:
// services/notifications/catalogue.js).
const TYPES = {
  INFO: [InformationCircleIcon, BLUE],
  SUCCESS: [CheckCircleIcon, GREEN],
  WARNING: [ExclamationTriangleIcon, AMBER],
  ERROR: [XCircleIcon, RED],
  SYSTEM: [ShieldCheckIcon, PLAIN],
  TASK: [ClipboardDocumentCheckIcon, GREEN],
  USER: [UserIcon, BLUE],
  APPROVAL: [QuestionMarkCircleIcon, AMBER],
  REMINDER: [ClockIcon, BLUE],
};

/** A type this page does not know yet still gets a bell. */
export const typeOf = (type) => TYPES[type] ?? [BellIcon, PLAIN];

/** Where it leads in the shop. An admin's link to their password is a page of the admin. */
export const linkOf = (item) => {
  if (item.app === "admin") return null;
  return item.event === "account.password_changed" ? "/account-password" : item.actionUrl;
};

/** The open bell. There only while it is open. */
export const PANEL_ID = "notification-panel";
