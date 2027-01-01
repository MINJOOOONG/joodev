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
    <section className="py-14 sm:py-20">
      {/* Header */}
      <div className="mb-14 sm:mb-16 text-center px-4">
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

      {/* Footer link */}
      <p className="mt-16 sm:mt-24 text-center text-xs text-content-faint tracking-wide">
        &mdash; or browse{" "}
        <Link
          href="/blog"
          className="text-content-muted hover:text-content-3 transition-colors underline underline-offset-2 decoration-content-faint/30 hover:decoration-content-muted/50"
        >
          all posts
        </Link>
      </p>
    </section>
  );
}
