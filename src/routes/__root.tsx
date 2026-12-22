import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  retainSearchParams,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { AuthProvider } from "@/hooks/use-auth";
import { OrganizationProvider } from "@/contexts/OrganizationContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { isPresentationMode, presentationSearch } from "@/lib/presentation-mode";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  validateSearch: presentationSearch,
  search: { middlewares: [retainSearchParams(["apresentationmode"])] },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" },
      { title: "Nebula Members — Área exclusiva" },
      { name: "description", content: "Aprenda, evolua e acompanhe seu progresso na Nebula Members." },
      { name: "author", content: "Nebula Members" },
      { property: "og:title", content: "Nebula Members — Área exclusiva" },
      { property: "og:description", content: "Aprenda, evolua e acompanhe seu progresso na Nebula Members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#131313" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Sora:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/pwa-icon-180.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  const presentation = useRouterState({ select: (s) => isPresentationMode(s.location.searchStr) });
  return (
    <html lang="pt-BR" data-presentation-mode={presentation ? "true" : undefined} suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: `
          (function() {
            var t = localStorage.getItem('app_theme') || 'dark';
            var resolved = t === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
            document.documentElement.classList.add(resolved);
          })();
        `}} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).sendNebulaNotification = (title: string, body: string) => {
        try {
          const savedPrefs = localStorage.getItem("member_prefs_v1");
          let enabled = true; // default enabled
          if (savedPrefs) {
            const parsed = JSON.parse(savedPrefs);
            if (parsed.pushAll !== undefined) {
              enabled = !!parsed.pushAll;
            }
          }
          if (enabled && "Notification" in window && Notification.permission === "granted") {
            const options = { body, icon: "/pwa-icon-192.png" };
            if ("serviceWorker" in navigator) {
              void navigator.serviceWorker.getRegistration().then((registration) => {
                if (registration) return registration.showNotification(title, options);
                new Notification(title, options);
              }).catch(() => {});
            } else new Notification(title, options);
          }
        } catch (_) {}
      };

      if (import.meta.env.PROD && "serviceWorker" in navigator) {
        const register = () => { navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch((error) => console.error("Falha ao registrar PWA:", error)); };
        if (document.readyState === "complete") register();
        else window.addEventListener("load", register, { once: true });
        return () => window.removeEventListener("load", register);
      }
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <OrganizationProvider>
          <TooltipProvider>
            <PresentationPrivacy />
            <Outlet />
            <Toaster />
          </TooltipProvider>
        </OrganizationProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

/** Native title tooltips cannot be blurred with CSS; suppress only sensitive titles. */
function PresentationPrivacy() {
  const enabled = useRouterState({ select: (s) => isPresentationMode(s.location.searchStr) });
  useEffect(() => {
    if (!enabled) return;
    const saved = new Map<Element, string>();
    const protect = (root: Element) => {
      const titles = [...root.querySelectorAll("[title]"), ...(root.hasAttribute("title") ? [root] : [])];
      for (const el of titles) {
        if (!el.closest("[data-sensitive], .tabular-nums, .cmd-revenue, .cmd-delta")) continue;
        const title = el.getAttribute("title");
        if (title !== null) {
          saved.set(el, title);
          el.removeAttribute("title");
        }
      }
    };
    protect(document.body);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes" && record.target instanceof Element) protect(record.target);
        for (const node of record.addedNodes) if (node instanceof Element) protect(node);
      }
      for (const el of saved.keys()) if (!el.isConnected) saved.delete(el);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["title"] });
    return () => {
      observer.disconnect();
      for (const [el, title] of saved) if (el.isConnected && !el.hasAttribute("title")) el.setAttribute("title", title);
    };
  }, [enabled]);
  return null;
}
