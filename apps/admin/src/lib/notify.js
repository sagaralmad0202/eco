import { toast } from 'react-hot-toast'

// One id for all of them, so only one notification shows at a time (DESIGN.md 7.3).
const show = (tone, title, text, duration, news) => toast(title, { id: 'notification', duration, text, tone, news })

/**
 * Notifications in the corner. The title says what happened, `text` why or what
 * to do. Not for form errors: those belong next to their field.
 */
export const notify = {
  success: (title, text) => show('success', title, text, 4000),
  warning: (title, text) => show('warning', title, text, 7000),
  error: (title, text) => show('error', title, text, 7000),
  /** Something happened in the shop: `news` is the notification it links to. */
  news: (tone, title, text, news) => show(tone, title, text, 7000, news),
}
export const dismiss = () => toast.dismiss('notification')
