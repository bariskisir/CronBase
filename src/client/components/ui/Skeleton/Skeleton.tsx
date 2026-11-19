import type { CSSProperties } from "react";
import { cx } from "../../../utils/cx";
import "./Skeleton.scss";

interface SkeletonLineProps {
  width?: string | number;
  height?: number;
  className?: string;
}

export function SkeletonLine({ width = "100%", height = 10, className }: SkeletonLineProps) {
  const style: CSSProperties = { width, height };
  return <span className={cx("skeleton", className)} style={style} aria-hidden="true" />;
}

interface SkeletonListProps {
  rows?: number;
  /** Two-line rows (title + meta) instead of single-line rows. */
  twoLine?: boolean;
  className?: string;
}

const WIDTHS = ["72%", "58%", "84%", "64%", "76%", "52%"];

/** Calm placeholder rows shown while a list loads. */
export function SkeletonList({ rows = 5, twoLine = false, className }: SkeletonListProps) {
  return (
    <div className={cx("skeleton-list", className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cx("skeleton-list__row", twoLine && "skeleton-list__row--two")}>
          <SkeletonLine width={WIDTHS[index % WIDTHS.length]} height={10} />
          {twoLine && <SkeletonLine width="40%" height={8} />}
        </div>
      ))}
    </div>
  );
}
