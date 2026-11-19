import { Copy } from "lucide-react";
import type { RunLogEntry } from "../../../../shared/types/api";
import { cx } from "../../../utils/cx";
import { formatTimeOnly } from "../../../utils/format";
import { useCopyToClipboard } from "../../../utils/useCopyToClipboard";
import { EmptyState } from "../EmptyState/EmptyState";
import "./LogConsole.scss";

interface LogConsoleProps {
  entries: readonly RunLogEntry[];
  emptyText: string;
  /** Wrap long lines (default) or keep each entry on one line with horizontal scroll. */
  wrapLines?: boolean;
}

export function formatLogEntries(entries: readonly RunLogEntry[]): string {
  return entries
    .map((entry) => `${formatTimeOnly(entry.createdAt)} ${entry.level.toUpperCase().padEnd(5)} ${entry.message}`)
    .join("\n");
}

export function LogConsole({ entries, emptyText, wrapLines = true }: LogConsoleProps) {
  const copy = useCopyToClipboard();

  if (entries.length === 0) {
    return (
      <div className="log-console log-console--empty">
        <EmptyState compact description={emptyText} />
      </div>
    );
  }

  return (
    <div className={cx("log-console", !wrapLines && "log-console--nowrap")} role="log">
      {entries.map((entry) => (
        <div key={entry.id} className={`log-console__line log-console__line--${entry.level}`}>
          <span className="log-console__time">{formatTimeOnly(entry.createdAt)}</span>
          <span className={`log-console__level log-console__level--${entry.level}`}>{entry.level}</span>
          <pre className="log-console__msg">{entry.message}</pre>
          <button
            type="button"
            className="log-console__copy"
            aria-label="Copy line"
            title="Copy line"
            onClick={() => void copy(entry.message, "Log line copied")}
          >
            <Copy size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
