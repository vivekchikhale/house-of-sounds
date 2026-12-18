import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

// The interface is the Svelte app in src/hos; these are its style sheets.
import fontsCss from "../hos/styles/fonts.css?url";
import tokensCss from "../hos/styles/tokens.css?url";
import globalCss from "../hos/styles/global.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <main className="hos-plain">
      <h1>This room doesn't exist.</h1>
      <p>The page you're looking for isn't here, or it has moved.</p>
      <div className="hos-plain-actions">
        <Link to="/" className="primary">
          Back to the front door
        </Link>
      </div>
    </main>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <main className="hos-plain">
      <h1>This page didn't load.</h1>
      <p>Something went wrong on our side. Try again, or go back to the front door.</p>
      <div className="hos-plain-actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Try again
        </button>
        <a href="/">Back to the front door</a>
      </div>
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "House of Sounds" },
      {
        name: "description",
        content: "Music discovery, a listening diary and the people who share your taste.",
      },
      { name: "theme-color", content: "#0E1720" },
      { property: "og:title", content: "House of Sounds" },
      {
        property: "og:description",
        content: "Music discovery, a listening diary and the people who share your taste.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: fontsCss },
      { rel: "stylesheet", href: tokensCss },
      { rel: "stylesheet", href: globalCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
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
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
