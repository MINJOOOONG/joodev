"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { PixelCat } from "./cat-icon";
import { useTheme } from "./theme-provider";
import MusicButton from "./music-button";

export default function Header() {
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-surface-border/50 bg-[rgb(var(--color-bg)/0.85)] backdrop-blur-xl">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between">
            <Link href="/home" className="group flex items-center gap-2" aria-label="JooDev 홈">
              <span className="transition-transform duration-300 group-hover:scale-110" aria-hidden="true">
                <PixelCat size={32} />
              </span>
              <span className="text-base font-extrabold tracking-tight text-heading max-[359px]:hidden sm:text-lg">
                Joo<span className="text-accent-purple">Dev</span>
              </span>
            </Link>
            <nav aria-label="주요 메뉴" className="ml-2 mr-auto flex items-center gap-0.5 sm:ml-6 sm:gap-1">
              {[
                { href: "/blog", label: "Blog" },
                { href: "/explore", label: "Explore" },
              ].map(({ href, label }) => {
                const isActive = pathname === href || pathname.startsWith(href + "/");
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      "rounded-lg px-2 py-1.5 text-sm font-medium transition-colors duration-200 sm:px-3",
                      isActive
                        ? "text-accent-purple bg-accent-purple/[0.08]"
                        : "text-content-3 hover:text-heading hover:bg-surface-raised/80"
                    )}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-0.5 sm:gap-1">
              <MusicButton />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "라이트 모드" : "다크 모드"}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-content-3 hover:bg-surface-raised/80 hover:text-heading transition-colors duration-200"
                title={theme === "dark" ? "라이트 모드" : "다크 모드"}
              >
                {theme === "dark" ? (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                ) : (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
              </button>
              <a
                href="https://github.com/MINJOOOONG"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-content-3 hover:bg-surface-raised/80 hover:text-heading transition-colors duration-200"
                title="GitHub"
                aria-label="GitHub"
              >
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </header>

    </>
  );
}
