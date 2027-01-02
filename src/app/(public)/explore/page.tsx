import type { Metadata } from "next";
import { getPublicCategories, getPublicPostPage, type PostListParams } from "@/lib/public-posts";
import PostPagination from "@/components/ui/post-pagination";
import Link from "next/link";
import ExploreContent from "./explore-content";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Explore",
  description: "카테고리별 글을 둘러보세요.",
};

export default async function ExplorePage({ searchParams }: { searchParams: Promise<PostListParams> }) {
  const { category, page: requestedPage } = await searchParams;
  const categories = await getPublicCategories();
  categories.sort((a, b) => {
    if (a.name === "Daily") return -1;
    if (b.name === "Daily") return 1;
    return b.count - a.count;
  });
  const selected = categories.find(({ name }) => name === category) ?? categories[0];
  const { posts, page, pageCount } = await getPublicPostPage(selected?.name, selected?.count ?? 0, requestedPage);

  return (
    <section className="py-12 sm:py-16">
      {/* Header */}
      <div className="mb-10 sm:mb-12 text-center px-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tighter text-heading">
          Digging Log
        </h1>
        <p className="mt-2 text-[12px] text-content-faint max-w-xs mx-auto leading-relaxed tracking-widest uppercase font-mono">
          trials, errors &amp; breakthroughs
        </p>
      </div>

      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <ExploreContent posts={posts} categories={categories} activeCategory={selected?.name} page={page} />
        <PostPagination path="/explore" category={selected?.name} page={page} pageCount={pageCount} />
      </div>

      <div className="mt-14 sm:mt-20 text-center">
        <Link href="/blog" className="btn-secondary">전체 글 보기</Link>
      </div>
    </section>
  );
}
