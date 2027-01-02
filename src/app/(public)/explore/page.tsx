import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PixelCat } from "@/components/ui/cat-icon";
import PostPagination, { postListHref } from "@/components/ui/post-pagination";
import { getPublicCategories, getPublicPostPage, type PostListParams, type PublicPostSummary } from "@/lib/public-posts";
import { categoryLabel } from "@/lib/site";
import { cn, formatShortDate } from "@/lib/utils";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Explore",
  description: "월별, 카테고리별로 글을 둘러보세요.",
};

/** Posts arrive newest first, so each month is one consecutive run. */
function groupByMonth(posts: PublicPostSummary[]) {
  const months: { label: string; posts: { post: PublicPostSummary; day: number }[] }[] = [];
  for (const post of posts) {
    const [year, month, day] = formatShortDate(post.publishedAt ?? post.createdAt).split(".").map(Number);
    const label = `${year}년 ${month}월`;
    if (months.at(-1)?.label !== label) months.push({ label, posts: [] });
    months.at(-1)!.posts.push({ post, day });
  }
  return months;
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<PostListParams> }) {
  const { category, page: requestedPage } = await searchParams;
  const categories = (await getPublicCategories()).sort((a, b) => b.count - a.count);
  const allCount = categories.reduce((sum, { count }) => sum + count, 0);
  const selected = categories.find(({ name }) => name && name === category);
  const { posts, page, pageCount } = await getPublicPostPage(selected?.name, selected?.count ?? allCount, requestedPage);
  const filters = [
    { name: null, label: "전체", count: allCount },
    ...categories.filter(({ name }) => name).map(({ name, count }) => ({ name, label: categoryLabel(name), count })),
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-9 sm:px-6 sm:py-14 md:grid md:grid-cols-[230px_minmax(0,1fr)] md:gap-10 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-14">
      <aside className="mb-10 md:sticky md:top-[7.5rem] md:mb-0 md:self-start">
        <h1
          className="text-[33px] leading-tight text-heading lg:text-[44px]"
          style={{ fontFamily: "var(--font-galmuri), system-ui, sans-serif", letterSpacing: "0.07em", fontWeight: 400 }}
        >
          Digging <br className="hidden md:inline" />Log
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-content-3 md:mt-4 md:max-w-[210px]">
          배우고, 막히고, 다시 해 본 기록 {allCount}개
        </p>
        <nav aria-label="카테고리" className="mt-4 flex flex-wrap gap-x-5 gap-y-1 md:mt-6 md:max-w-[190px] md:flex-col">
          {filters.map(({ name, label, count }) => {
            const isActive = name === (selected?.name ?? null);
            return (
              <Link
                key={name ?? "all"}
                href={postListHref("/explore", name)}
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "flex items-baseline justify-between gap-1.5 py-1.5 text-base transition-colors",
                  isActive ? "text-accent-purple" : "text-content-muted hover:text-heading"
                )}
              >
                {label}
                <span className="text-[13px] tabular-nums">{count}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-10 hidden md:block" aria-hidden="true">
          <PixelCat size={112} />
        </div>
      </aside>

      <div>
        {posts.length === 0 && <p className="text-content-muted">아직 게시된 글이 없습니다.</p>}
        {groupByMonth(posts).map((month) => (
          <section key={month.label} className="mb-12 last:mb-0">
            <h2 className="border-b-[3px] border-accent-purple pb-3 text-lg font-normal text-accent-purple">{month.label}</h2>
            <ul>
              {month.posts.map(({ post, day }) => (
                <li key={post.id} className="border-b border-surface-border/70">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="group grid grid-cols-[40px_minmax(0,1fr)] gap-x-2 gap-y-3 py-5 sm:grid-cols-[56px_minmax(0,1fr)_auto] sm:gap-x-3"
                  >
                    <time dateTime={post.publishedAt ?? post.createdAt} className="pt-0.5 text-sm text-content-muted">
                      {day}일
                    </time>
                    <div className="min-w-0">
                      <h3 className="text-base font-normal leading-normal text-heading transition-colors group-hover:text-accent-purple sm:text-lg sm:leading-normal">
                        {post.title}
                      </h3>
                      {post.excerpt && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-content-3">{post.excerpt}</p>}
                      <p className="mt-1.5 text-[13px] text-content-faint">{categoryLabel(post.category)}</p>
                    </div>
                    {post.coverUrl && (
                      <div className="relative col-start-2 h-40 overflow-hidden bg-surface-raised sm:col-start-3 sm:h-[92px] sm:w-[148px]">
                        <Image src={post.coverUrl} alt="" fill className="object-cover" sizes="(max-width: 640px) 100vw, 148px" />
                      </div>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <PostPagination path="/explore" category={selected?.name} page={page} pageCount={pageCount} />
      </div>
    </div>
  );
}
