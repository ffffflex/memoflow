"use client";

import { useEffect, useRef } from "react";
import { createPainting, drawStroke, visibleDetail, type Painting } from "@/lib/painting";

/** A picture that gains brushwork as progress (0 to 1) rises. Decorative: label it from outside. */
export default function DayPainting({ seed, progress = 1, className = "" }: {
  seed: string;
  progress?: number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(progress);
  const paint = useRef<(() => void) | null>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let picture: Painting | null = null;
    let drawn = 0, frame = 0, width = 0, height = 0;

    const reset = () => {
      if (!picture) return;
      context.fillStyle = picture.ground;
      context.fillRect(0, 0, width, height);
      for (const stroke of picture.under) drawStroke(context, stroke);
      drawn = 0;
    };

    const advance = () => {
      cancelAnimationFrame(frame);
      if (!picture) return;
      const goal = visibleDetail(picture, target.current);
      if (goal < drawn) {
        reset();
        for (; drawn < goal; drawn++) drawStroke(context, picture.detail[drawn]);
        return;
      }
      const batch = reduced.matches ? Infinity : Math.max(3, Math.ceil((goal - drawn) / 48));
      const step = () => {
        if (!picture) return;
        const limit = Math.min(goal, drawn + batch);
        for (; drawn < limit; drawn++) drawStroke(context, picture.detail[drawn]);
        if (drawn < goal) frame = requestAnimationFrame(step);
      };
      step();
    };

    const resize = new ResizeObserver(([entry]) => {
      const nextWidth = Math.round(entry.contentRect.width), nextHeight = Math.round(entry.contentRect.height);
      if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
      const first = !picture;
      width = nextWidth;
      height = nextHeight;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      element.width = width * ratio;
      element.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      picture = createPainting(seed, width, height);
      cancelAnimationFrame(frame);
      reset();
      if (first) return advance();
      const goal = visibleDetail(picture, target.current);
      for (; drawn < goal; drawn++) drawStroke(context, picture.detail[drawn]);
    });
    resize.observe(element);
    paint.current = advance;
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      paint.current = null;
    };
  }, [seed]);

  useEffect(() => {
    target.current = progress;
    paint.current?.();
  }, [progress]);

  return <canvas ref={canvas} aria-hidden="true" className={`block h-full w-full ${className}`} />;
}
