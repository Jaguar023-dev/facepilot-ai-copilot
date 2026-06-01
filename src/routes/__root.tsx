import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { loadFacebookSdk } from "@/lib/facebook-sdk";
import { installGlobalErrorHandlers } from "@/lib/error-reporter";

import appCss from "../styles.css?url";


function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-gradient">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-gradient-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-glow-sm transition-all hover:shadow-glow"
          >
            Back home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "FACEPILOT AI — Intelligent Facebook Page Copilot" },
      { name: "description", content: "Production-grade AI Social Media Copilot for Facebook Pages. Safe automation, multilingual replies, audience intelligence, and human-in-the-loop approval — built on official Meta APIs." },
      { name: "author", content: "FACEPILOT AI" },
      { property: "og:title", content: "FACEPILOT AI — Intelligent Facebook Page Copilot" },
      { property: "og:description", content: "Production-grade AI Social Media Copilot for Facebook Pages. Safe automation, multilingual replies, audience intelligence, and human-in-the-loop approval — built on official Meta APIs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "FACEPILOT AI — Intelligent Facebook Page Copilot" },
      { name: "twitter:description", content: "Production-grade AI Social Media Copilot for Facebook Pages. Safe automation, multilingual replies, audience intelligence, and human-in-the-loop approval — built on official Meta APIs." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/329d5459-d406-4399-b124-359a4a34a180" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/329d5459-d406-4399-b124-359a4a34a180" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
  }));
  useEffect(() => {
    loadFacebookSdk().catch((e) => console.warn("FB SDK failed to load", e));
    installGlobalErrorHandlers();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster />
    </QueryClientProvider>
  );
}

