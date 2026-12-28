const KEY = "theme";

/** "dark", "light", or null when nothing was chosen or the browser blocks storage. */
export function savedTheme() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Shows the page in these colours and remembers them where the browser allows it. */
export function showTheme(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is switched off: the choice lasts for this visit.
  }
}
