import type { ReactNode } from "react";
import { Link } from "../router";
import { Icon } from "./Icon";

/** Sticky bar on every inner page: a back arrow to the lab home, the page name, and anything on the right. */
export function TopBar({ title, children, back = "/w/qiskit2026" }: { title: ReactNode; children?: ReactNode; back?: string }) {
  return (
    <nav className="topbar">
      <Link to={back} className="icon-btn back" aria-label="Back to the lab"><Icon name="arrow-left" size={22} /></Link>
      <span className="tb-title">{title}</span>
      <span className="tb-end">{children}</span>
    </nav>
  );
}
