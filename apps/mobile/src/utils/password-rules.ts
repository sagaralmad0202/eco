/** What is wrong with a new password, if anything. The server applies the same rules. */
export function newPasswordError(password: string): string | undefined {
  if (!password) return 'Enter a password.';
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password.length > 128) return 'Use 128 characters or fewer.';
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return 'Use at least one letter and one number.';
  return undefined;
}
