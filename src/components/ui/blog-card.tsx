"use client";

import { memo, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/utils";
import { useAuth } from "./auth-provider";
import { useToast } from "./toast";

interface BlogCardProps {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverUrl?: string | null;
  category?: string;
  publishedAt: Date | string;
  tags: { name: string }[];
  variant?: "card" | "list";
}

const BlogCard = memo(function BlogCard({
  id,
  slug,
  title,
  excerpt,
  coverUrl,
  category,
  publishedAt,
  tags,
  variant = "card",
}: BlogCardProps) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const handleDelete = useCallback(async () => {
    if (!confirm("정말 삭제하시겠습니까?")) return;

    const res = await fetch(`/api/posts/${id}`, { method: "DELETE" });
    if (res.ok) {
      router.refresh();
    } else {
      toast("삭제에 실패했습니다.", "error");
    }
  }, [id, router, toast]);

  if (variant === "list") {
    return (
      <article className="group relative flex items-start gap-4 border-b border-surface-border/60 px-5 py-5 last:border-b-0 hover:bg-accent-purple/[0.04] transition-colors duration-200">
        {/* Left accent bar */}
        <div className="absolute inset-y-0 left-0 w-[2px] bg-transparent group-hover:bg-accent-purple/40 transition-colors duration-200" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {(category && category !== "Uncategorized") && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-purple/70">
                {category}
              </span>
            )}
            <time
              className="text-xs text-content-faint"
              dateTime={new Date(publishedAt).toISOString()}
            >
              {formatDate(publishedAt)}
            </time>
          </div>

          {/* The link covers the whole row; admin buttons sit above it. */}
          <Link href={`/blog/${slug}`} className="after:absolute after:inset-0">
            <h2 className="text-base font-bold leading-snug text-heading group-hover:text-accent-purple transition-colors duration-200 line-clamp-2 sm:line-clamp-1">
              {title}
            </h2>
          </Link>

          {excerpt && (
            <p className="mt-1 text-sm leading-relaxed text-content-muted line-clamp-2 sm:line-clamp-1">
              {excerpt}
            </p>
          )}

          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span key={tag.name} className="tag">{tag.name}</span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 self-center shrink-0">
          {isAuthenticated && (
            <div className="relative z-10 flex items-center gap-2">
              <Link
                href={`/admin/posts/${id}/edit`}
                className="text-xs font-medium text-content-muted hover:text-accent-purple transition-colors duration-200"
              >
                수정
              </Link>
              <button
                onClick={handleDelete}
                className="text-xs font-medium text-content-muted hover:text-red-400 transition-colors duration-200"
              >
                삭제
              </button>
              </div>
          )}
          <svg aria-hidden="true" className="h-4 w-4 text-content-faint transition duration-200 group-hover:translate-x-0.5 group-hover:text-accent-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </div>
      </article>
    );
  }

  return (
    <article className="group card overflow-hidden hover:border-accent-purple/25 hover:shadow-card-hover hover:-translate-y-1 transition-[border-color,box-shadow,transform] duration-300">
      {coverUrl ? (
        <Link href={`/blog/${slug}`} className="block overflow-hidden">
          <Image
            src={coverUrl}
            alt={title}
            width={600}
            height={340}
            className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </Link>
      ) : (
        <Link
          href={`/blog/${slug}`}
          className="flex h-36 items-center justify-center bg-gradient-to-br from-accent-purple/[0.06] via-surface to-accent-pink/[0.04] relative overflow-hidden"
        >
          {/* Decorative code lines */}
          <div className="absolute inset-0 flex flex-col justify-center px-8 gap-2 opacity-[0.07]">
            <div className="flex gap-2"><div className="h-1.5 w-[20%] rounded-full bg-accent-purple" /><div className="h-1.5 w-[30%] rounded-full bg-accent-mint" /></div>
            <div className="flex gap-2 pl-4"><div className="h-1.5 w-[25%] rounded-full bg-accent-orange" /><div className="h-1.5 w-[15%] rounded-full bg-accent-blue" /></div>
            <div className="flex gap-2 pl-4"><div className="h-1.5 w-[18%] rounded-full bg-accent-pink" /><div className="h-1.5 w-[22%] rounded-full bg-accent-purple" /></div>
            <div className="flex gap-2"><div className="h-1.5 w-[12%] rounded-full bg-accent-blue" /></div>
          </div>
          <div className="relative font-mono text-sm text-accent-purple/20 tracking-wider">
            &lt;/&gt;
          </div>
        </Link>
      )}
      <div className="flex flex-1 flex-col p-5">
        {(category && category !== "Uncategorized") && (
          <span className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-accent-purple/70">
            {category}
          </span>
        )}
        {tags.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span key={tag.name} className="tag">{tag.name}</span>
            ))}
          </div>
        )}

        <Link href={`/blog/${slug}`}>
          <h2 className="mb-2 text-[15px] font-bold leading-snug text-heading group-hover:text-accent-purple transition-colors duration-200 line-clamp-2">
            {title}
          </h2>
        </Link>

        <p className="mb-4 flex-1 text-sm leading-relaxed text-content-muted line-clamp-2">
          {excerpt}
        </p>

        <div className="flex items-center justify-between pt-3">
          <time
            className="text-xs text-content-faint"
            dateTime={new Date(publishedAt).toISOString()}
          >
            {formatDate(publishedAt)}
          </time>
          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <>
                <Link
                  href={`/admin/posts/${id}/edit`}
                  className="text-xs font-medium text-content-muted hover:text-accent-purple transition-colors duration-200"
                >
                  수정
                </Link>
                <button
                  onClick={handleDelete}
                  className="text-xs font-medium text-content-muted hover:text-red-400 transition-colors duration-200"
                >
                  삭제
                </button>
                <span className="h-3 w-px bg-surface-border/40" />
              </>
            )}
            <Link
              href={`/blog/${slug}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent-purple/60 group-hover:text-accent-purple transition-colors duration-200"
            >
              Read
              <svg className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
});

export default BlogCard;
