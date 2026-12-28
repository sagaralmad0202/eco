// Addresses for the log. They can carry what must not end up there: the code of
// a sign-in, the token of a reset link, or the customer an admin searched for.
const PRIVATE = /token|code|state|ticket|email|phone|signature|secret|password|key/i;
const ADMIN_SEARCH = /^(q|search)$/i;

function safeUrl(address = "") {
  const [path, query] = address.split("?", 2);
  if (!query) return path;
  const isAdmin = path.startsWith("/api/admin");
  const parts = query.split("&").map((part) => {
    const [name] = part.split("=", 1);
    return PRIVATE.test(name) || (isAdmin && ADMIN_SEARCH.test(name)) ? `${name}=[Redacted]` : part;
  });
  return `${path}?${parts.join("&")}`;
}

module.exports = { safeUrl };
