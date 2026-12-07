import { useEffect, useState } from "react";

export const SLIDE_W = 1920;
export const SLIDE_H = 1080;

/** Scale factor that fits the 1920×1080 canvas inside the window. */
export function useScaleToFit() {
  const calc = () => Math.min(window.innerWidth / SLIDE_W, window.innerHeight / SLIDE_H);
  const [scale, setScale] = useState(calc);

  useEffect(() => {
    const onResize = () => setScale(calc());
    window.addEventListener("resize", onResize);
    // Library previews live in iframes, whose size can change without a resize event reaching them.
    const observer = new ResizeObserver(onResize);
    observer.observe(document.documentElement);
    onResize();
    return () => {
      window.removeEventListener("resize", onResize);
      observer.disconnect();
    };
  }, []);

  return scale;
}
