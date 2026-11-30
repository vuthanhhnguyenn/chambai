"use client";

import { Children } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** Các phần tử con trượt lên lần lượt; `hover` làm thẻ nảy nhẹ khi rê chuột. */
export function FadeUpList({
  children,
  className,
  itemClassName,
  hover = false,
  stagger = 0.08,
}: {
  children: React.ReactNode;
  className?: string;
  itemClassName?: string;
  hover?: boolean;
  stagger?: number;
}) {
  const reduce = useReducedMotion();
  if (reduce) {
    return (
      <div className={className}>
        {Children.map(children, (child) => (
          <div className={itemClassName}>{child}</div>
        ))}
      </div>
    );
  }
  return (
    <div className={className}>
      {Children.map(children, (child, i) => (
        <motion.div
          className={cn(itemClassName)}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: Math.min(i * stagger, 0.8), ease: "easeOut" }}
          whileHover={hover ? { y: -4 } : undefined}
        >
          {child}
        </motion.div>
      ))}
    </div>
  );
}
