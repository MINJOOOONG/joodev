import { getEmbedUrlFromYoutubeUrl } from "@tiptap/extension-youtube";
import type { JSONContent } from "@tiptap/core";

function hasVisibleNode(node: JSONContent): boolean {
  if (!node || typeof node.type !== "string") return false;
  if (node.type === "text") {
    return typeof node.text === "string" && /[^\s\u200B]/u.test(node.text);
  }
  if (node.type === "image" || node.type === "youtube") {
    const src = node.attrs?.src;
    if (typeof src !== "string" || !src.trim()) return false;
    return node.type === "image" || !!getEmbedUrlFromYoutubeUrl({ url: src });
  }
  return Array.isArray(node.content) && node.content.some(hasVisibleNode);
}

export function hasPostContent(content: unknown): boolean {
  const doc = content as JSONContent | null;
  return doc?.type === "doc" && hasVisibleNode(doc);
}

// Activity dates are calendar days. Accept the editor's date and the API's UTC representation.
function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T00:00:00\.000Z)?$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && !value.startsWith("0000");
}

export function getDateRangeError(start: string | null, end: string | null): string | null {
  for (const date of [start, end]) {
    if (date !== null && date !== "" && !isCalendarDate(date)) return "올바른 활동 날짜를 입력해주세요.";
  }
  if (start && end && start.slice(0, 10) > end.slice(0, 10)) {
    return "종료일은 시작일보다 빠를 수 없습니다.";
  }
  return null;
}

export function getPostError(title: unknown, status: unknown, content: unknown): string | null {
  if (typeof title !== "string" || !title.trim()) return "제목을 입력해주세요.";
  if (status !== "DRAFT" && status !== "PUBLISHED") return "올바른 발행 상태를 선택해주세요.";
  if (status === "PUBLISHED" && !hasPostContent(content)) return "본문 내용을 입력해주세요.";
  return null;
}
