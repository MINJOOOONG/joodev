import { getPublicCategories, getPublicPostPage, type PostListParams } from "@/lib/public-posts";
import BlogList from "./blog-list-client";

export const revalidate = 60;

export const metadata = {
  title: "Blog",
  description: "모든 블로그 게시글 목록",
};

export default async function BlogListPage({ searchParams }: { searchParams: Promise<PostListParams> }) {
  const { category, page } = await searchParams;
  const categories = await getPublicCategories();
  const selected = categories.find(({ name }) => name && name === category);
  const total = selected?.count ?? categories.reduce((sum, group) => sum + group.count, 0);
  const results = await getPublicPostPage(selected?.name, total, page);

  return (
    <BlogList
      {...results}
      categories={categories.map(({ name }) => name).filter(Boolean)}
      activeCategory={selected?.name ?? null}
    />
  );
}
