// Privacy settings shared by sign-up, OAuth and the privacy endpoints.
//
// Bump PRIVACY_NOTICE_VERSION whenever the privacy notice text changes. Every
// consent row records the version the customer saw, which is the proof India's
// DPDP Act asks a business to keep: who agreed, to what, and when.
const PRIVACY_NOTICE_VERSION = "2026-11-29";

const CONSENT_PURPOSE = Object.freeze({
  ACCOUNT: "ACCOUNT",
  MARKETING: "MARKETING",
});

// Consent rows written when an account is created. ACCOUNT is the accepted
// privacy notice; MARKETING only when the customer ticked the optional box.
function signupConsents({ marketing = false, source, at = new Date() }) {
  const rows = [
    {
      purpose: CONSENT_PURPOSE.ACCOUNT,
      noticeVersion: PRIVACY_NOTICE_VERSION,
      source,
      grantedAt: at,
    },
  ];
  if (marketing) {
    rows.push({
      purpose: CONSENT_PURPOSE.MARKETING,
      noticeVersion: PRIVACY_NOTICE_VERSION,
      source,
      grantedAt: at,
    });
  }
  return rows;
}

module.exports = { PRIVACY_NOTICE_VERSION, CONSENT_PURPOSE, signupConsents };
