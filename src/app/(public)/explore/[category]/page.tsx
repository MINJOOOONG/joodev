import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPublicPostPage, type PostListParams } from "@/lib/public-posts";
import CategoryShelf from "./category-shelf";

export const revalidate = 3600;

const VALID_CATEGORIES: Record<string, string> = {
  backend: "Backend",
  frontend: "Frontend",
  qa: "QA",
  devops: "DevOps",
  review: "Review",
  experiences: "Experiences",
  daily: "Daily",
  uncategorized: "Uncategorized",
};

interface Props {
  params: Promise<{ category: string }>;
  searchParams: Promise<PostListParams>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const label = VALID_CATEGORIES[category];
  return {
    title: label ? `${label} | Explore` : "Not Found",
    description: label ? `${label} 카테고리의 글 모음` : undefined,
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { category } = await params;
  const label = VALID_CATEGORIES[category];
  if (!label) notFound();

  const { page } = await searchParams;
  const total = await prisma.post.count({ where: { status: "PUBLISHED", category: label } });
  if (!total) notFound();
  const results = await getPublicPostPage(label, total, page);

  return <CategoryShelf category={label} {...results} />;
}
