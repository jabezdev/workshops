/** Minimal client-side routing (pathname-based; the CDN serves index.html for every path). */
import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";

/**
 * Where the app is mounted ("" at a domain root, "/workshops" on GitHub Pages). Paths inside the
 * app are always written without it ("/w/qiskit2026"); only the URL bar carries it.
 */
export const ROOT = import.meta.env.BASE_URL.replace(/\/$/, "");
export const href = (to: string) => (to.startsWith("/") ? ROOT + to : to);
const strip = (p: string) => (ROOT && p.startsWith(ROOT) ? p.slice(ROOT.length) || "/" : p);

const listeners = new Set<() => void>();
window.addEventListener("popstate", () => listeners.forEach((l) => l()));

export function navigate(to: string, replace = false) {
  if (href(to) === location.pathname + location.search + location.hash) return;
  history[replace ? "replaceState" : "pushState"](null, "", href(to));
  listeners.forEach((l) => l());
  if (!to.includes("#")) window.scrollTo(0, 0);
}

export const usePath = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => strip(location.pathname));

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={href(to)} onClick={click} {...rest} />;
}
