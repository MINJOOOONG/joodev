import { clsx, type ClassValue } from "clsx";
import slugify from "slugify";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function generateSlug(title: string): string {
  const slug = slugify(title, { lower: true, strict: true, locale: "ko" });
  // slugify strips CJK characters — fallback to timestamp-based slug
  if (!slug) {
    return `post-${Date.now().toString(36)}`;
  }
  return slug;
}

export function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDateRange(start?: Date | string | null, end?: Date | string | null): string {
  // Activity dates are stored at UTC midnight and should display as entered.
  const day = (date: Date | string) => new Date(date).toISOString().slice(0, 10).replaceAll("-", ".");
  if (!start) return end ? `${day(end)}까지` : "";
  if (!end) return `${day(start)}부터`;
  const first = day(start);
  const last = day(end);
  if (last < first) return ""; // Legacy posts can contain reversed dates.
  return first === last ? first : `${first} ~ ${last}`;
}

export function truncate(str: string, length: number): string {
  if (str.length <= length) return str;
  return str.slice(0, length) + "...";
}
