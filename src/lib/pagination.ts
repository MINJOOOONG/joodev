export function getPagination(value: string | string[] | null | undefined, total: number, pageSize = 12) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const requested = typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : 1;
  const page = Math.min(requested, pageCount);
  return { page, pageCount, skip: (page - 1) * pageSize, take: pageSize };
}
