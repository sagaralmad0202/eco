/**
 * Privacy settings shown in the app. Keep PRIVACY_NOTICE_VERSION in step with
 * the backend (src/config/privacy.constants.js): consent rows record
 * the version a customer agreed to.
 */
export const PRIVACY_NOTICE_VERSION = '2026-11-29';

/** Where customers send privacy requests and complaints. Set EXPO_PUBLIC_PRIVACY_EMAIL before launch. */
export const PRIVACY_CONTACT_EMAIL = process.env.EXPO_PUBLIC_PRIVACY_EMAIL || 'privacy@example.com';
