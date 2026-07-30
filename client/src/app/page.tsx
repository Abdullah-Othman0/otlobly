"use client";

import Link from "next/link";
import { useTheme } from "@/components/theme-provider";

export default function HomePage() {
  const { theme, setTheme, resolvedTheme } = useTheme();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl space-y-8 text-center">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Otlobly</h1>
          <p className="text-muted-foreground mt-2">
            A full-stack application with Flutter, NestJS, and Next.js
          </p>
        </div>

        <div className="flex items-center justify-center gap-2">
          {(["light", "dark", "system"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                theme === t
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface text-muted-foreground hover:bg-border"
              }`}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <footer className="text-sm text-muted-foreground">
          <p>
            Built with{" "}
            <Link
              href="https://flutter.dev"
              target="_blank"
              className="underline"
            >
              Flutter
            </Link>
            ,{" "}
            <Link
              href="https://nestjs.com"
              target="_blank"
              className="underline"
            >
              NestJS
            </Link>
            , and{" "}
            <Link
              href="https://nextjs.org"
              target="_blank"
              className="underline"
            >
              Next.js
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
