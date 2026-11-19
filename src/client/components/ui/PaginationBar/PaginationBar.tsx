import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "../../../utils/cx";
import { Button } from "../Button/Button";
import "./PaginationBar.scss";

interface PaginationBarProps {
  offset: number;
  /** Number of items rendered on the current page. */
  count: number;
  total: number;
  pageSize: number;
  onOffsetChange: (offset: number) => void;
  unit?: string;
  prevLabel?: string;
  nextLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function PaginationBar({
  offset,
  count,
  total,
  pageSize,
  onOffsetChange,
  unit,
  prevLabel = "Prev",
  nextLabel = "Next",
  disabled = false,
  className,
}: PaginationBarProps) {
  const start = count === 0 ? 0 : offset + 1;
  const end = offset + count;

  return (
    <footer className={cx("pagination-bar", className)}>
      <span className="pagination-bar__range">
        {start.toLocaleString()}–{end.toLocaleString()} of {total.toLocaleString()}
        {unit ? ` ${unit}` : ""}
      </span>
      <div className="pagination-bar__controls">
        <Button
          variant="secondary"
          size="xs"
          icon={<ChevronLeft size={13} />}
          disabled={disabled || offset === 0}
          onClick={() => onOffsetChange(Math.max(0, offset - pageSize))}
        >
          {prevLabel}
        </Button>
        <Button
          variant="secondary"
          size="xs"
          trailingIcon={<ChevronRight size={13} />}
          disabled={disabled || offset + pageSize >= total}
          onClick={() => onOffsetChange(offset + pageSize)}
        >
          {nextLabel}
        </Button>
      </div>
    </footer>
  );
}
