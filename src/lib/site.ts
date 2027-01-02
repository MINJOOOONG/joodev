export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://joodev-sandy.vercel.app"
).replace(/\/+$/, "");

// Holds only an explicit choice. The former "theme" key was also written for
// visitors who never used the toggle, so it cannot be trusted as a preference.
export const THEME_STORAGE_KEY = "joodev-theme";

/** Stored category names stay unchanged; only the visible label is friendlier. */
export function categoryLabel(category: string) {
  return category === "Uncategorized" ? "기타" : category;
}
