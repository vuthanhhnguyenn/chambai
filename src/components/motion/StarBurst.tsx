"use client";

import { motion, useReducedMotion } from "motion/react";
import { StarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7];

/**
 * `count` sao, `filled` sao vàng. Khi `celebrate`, sao bật lên lần lượt rồi có một chùm tia ngắn.
 * Tổng thời gian <= 1,5 s: bật sao <= 1,0 s, chùm tia 0,45 s bắt đầu từ 0,9 s (tối đa 1,35 s).
 */
export function StarBurst({
  count,
  filled,
  celebrate,
  className,
}: {
  count: number;
  filled: number;
  celebrate: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const animate = celebrate && !reduce;
  const step = count > 0 ? Math.min(0.15, 0.55 / count) : 0;

  return (
    <div
      className={cn("relative inline-flex flex-wrap items-center gap-1", className)}
      role="img"
      aria-label={`${filled}/${count} sao`}
    >
      {Array.from({ length: count }, (_, i) => {
        const on = i < filled;
        const star = (
          <StarIcon
            className={cn("size-7", on ? "fill-star text-star" : "fill-transparent text-muted-foreground/40")}
          />
        );
        if (!animate || !on) return <span key={i}>{star}</span>;
        return (
          <motion.span
            key={i}
            initial={{ scale: 0, rotate: -40, opacity: 0 }}
            animate={{ scale: [0, 1.4, 1], rotate: 0, opacity: 1 }}
            transition={{ duration: 0.45, delay: i * step, ease: "easeOut" }}
          >
            {star}
          </motion.span>
        );
      })}
      {animate ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          {SPARKS.map((s) => (
            <motion.span
              key={s}
              className="absolute size-2 rounded-full bg-star"
              initial={{ x: 0, y: 0, opacity: 0, scale: 0.6 }}
              animate={{
                x: Math.cos((s / SPARKS.length) * Math.PI * 2) * 48,
                y: Math.sin((s / SPARKS.length) * Math.PI * 2) * 28,
                opacity: [0, 1, 0],
                scale: [0.6, 1, 0.4],
              }}
              transition={{ duration: 0.45, delay: 0.9, ease: "easeOut" }}
            />
          ))}
        </span>
      ) : null}
    </div>
  );
}
