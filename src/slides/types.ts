import type { ComponentType } from "react";

/** A slide: any component. `notes` show only in the presenter view (P); `secs` is its time budget. */
export type SlideComponent = ComponentType & {
  notes?: string; secs?: number;
  /** Interactive slide: clicking or swiping on it doesn't change slides; use the arrow buttons or keys. */
  nav?: boolean;
};

/** Previous/next controls handed to the chrome on interactive slides. */
export type ChromeNav = { prev: () => void; next: () => void; atStart: boolean; atEnd: boolean };

export type Presentation = {
  slides: SlideComponent[];
  /** Drawn over every slide, outside the slide's enter animation. */
  chrome?: ComponentType<{ index: number; count: number; nav?: ChromeNav; onPick?: () => void }>;
};
