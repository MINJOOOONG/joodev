import Link from "next/link";

export function postListHref(path: string, category?: string | null, page = 1) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));
  return params.size ? `${path}?${params}` : path;
}

interface PaginationProps {
  path: string;
  category?: string | null;
  page: number;
  pageCount: number;
}

export default function PostPagination({ path, category, page, pageCount }: PaginationProps) {
  if (pageCount <= 1) return null;

  return (
    <nav aria-label="게시글 페이지" className="mt-10 grid grid-cols-3 items-center gap-3 text-sm">
      {page > 1 && (
        <Link href={postListHref(path, category, page - 1)} rel="prev" className="btn-secondary justify-self-end">
          이전
        </Link>
      )}
      <span className="col-start-2 text-center font-mono text-content-muted" aria-current="page">
        {page} / {pageCount}
      </span>
      {page < pageCount && (
        <Link href={postListHref(path, category, page + 1)} rel="next" className="btn-secondary justify-self-start">
          다음
        </Link>
      )}
    </nav>
  );
}
