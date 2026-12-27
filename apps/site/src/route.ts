import { startTransition, useEffect, useState } from "react";

export const REPO = "https://github.com/kitze/moodbots";
/** The project this one is based on. */
export const ORIGINAL = "https://github.com/DominikScholz/open-bot-avatar";
export const SPONSOR = "https://www.kitze.io/sponsors";

export type Route = "studio" | "docs" | "contributors";

const ROUTES: Record<string, Route> = { "": "studio", "#/": "studio", "#/docs": "docs", "#/contributors": "contributors" };

/** Hash routes, so every page works from GitHub Pages without server rewrites. */
export function useRoute(): Route {
  const read = () => ROUTES[window.location.hash] ?? "studio";
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const onChange = () => {
      startTransition(() => setRoute(read()));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export const href: Record<Route, string> = { studio: "#/", docs: "#/docs", contributors: "#/contributors" };
