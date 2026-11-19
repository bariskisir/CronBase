import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronDown, ChevronUp, Copy, ExternalLink, Terminal, WrapText } from "lucide-react";
import type { RunDetail } from "../../../shared/types/api";
import { cx } from "../../utils/cx";
import { formatDuration } from "../../utils/format";
import { useCopyToClipboard } from "../../utils/useCopyToClipboard";
import { Badge, Button, IconButton, Kbd, LogConsole, StatusDot, StatusPill, formatLogEntries } from "../ui";
import "./BottomLogsDrawer.scss";

interface BottomLogsDrawerProps {
  open: boolean;
  onToggle: () => void;
  latestRun: RunDetail | null;
  onOpenFullLogs: () => void;
}

const HEIGHT_STORAGE_KEY = "cronbase.consoleHeight";
const DEFAULT_HEIGHT = 240;
const MIN_HEIGHT = 120;

function readSavedHeight(): number {
  try {
    const raw = Number(localStorage.getItem(HEIGHT_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= MIN_HEIGHT) return raw;
  } catch {
    return DEFAULT_HEIGHT;
  }
  return DEFAULT_HEIGHT;
}

function clampHeight(height: number): number {
  const maxHeight = Math.max(MIN_HEIGHT + 80, Math.round(window.innerHeight * 0.6));
  return Math.min(maxHeight, Math.max(MIN_HEIGHT, Math.round(height)));
}

function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

export function BottomLogsDrawer({ open, onToggle, latestRun, onOpenFullLogs }: BottomLogsDrawerProps) {
  const copy = useCopyToClipboard();
  const [height, setHeight] = useState<number>(readSavedHeight);
  const [resizing, setResizing] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);
  const dragStateRef = useRef<{ startY: number; startHeight: number } | null>(null);
  const isMac = isApplePlatform();

  useEffect(() => {
    try {
      localStorage.setItem(HEIGHT_STORAGE_KEY, String(height));
    } catch {
      return;
    }
  }, [height]);

  useEffect(() => {
    const onResize = () => setHeight((current) => clampHeight(current));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handlePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragStateRef.current = { startY: event.clientY, startHeight: height };
      setResizing(true);
    },
    [height],
  );

  const handlePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state) return;
    const delta = state.startY - event.clientY;
    setHeight(clampHeight(state.startHeight + delta));
  }, []);

  const handlePointerUp = useCallback(() => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setResizing(false);
  }, []);

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHeight((current) => clampHeight(current + 24));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setHeight((current) => clampHeight(current - 24));
    } else if (event.key === "Home") {
      event.preventDefault();
      setHeight(DEFAULT_HEIGHT);
    }
  };

  const entries = latestRun?.logs ?? [];
  const handleCopyAll = () => {
    if (entries.length === 0) return;
    void copy(formatLogEntries(entries), `Copied ${entries.length} log line${entries.length === 1 ? "" : "s"}`);
  };

  return (
    <div className="bottom-drawer">
      {open && (
        <section
          className={cx("bottom-drawer__panel", resizing && "bottom-drawer__panel--resizing")}
          style={{ height }}
          aria-label="Latest execution output"
        >
          <div
            className="bottom-drawer__resizer"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize console panel"
            aria-valuenow={height}
            aria-valuemin={MIN_HEIGHT}
            tabIndex={0}
            title="Drag to resize · Double-click to reset"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={() => setHeight(DEFAULT_HEIGHT)}
            onKeyDown={handleResizeKeyDown}
          />

          <header className="bottom-drawer__header">
            <div className="bottom-drawer__meta">
              <span className="bottom-drawer__title">Console</span>
              {latestRun && (
                <>
                  <StatusPill status={latestRun.status} />
                  <span className="bottom-drawer__details">
                    v{latestRun.version} · {latestRun.trigger} · {formatDuration(latestRun.durationMs)}
                    {latestRun.logCount > latestRun.logs.length &&
                      ` · Last ${latestRun.logs.length} of ${latestRun.logCount} lines`}
                  </span>
                </>
              )}
            </div>
            <div className="bottom-drawer__actions">
              <IconButton
                size="xs"
                label={wrapLines ? "Disable line wrapping" : "Enable line wrapping"}
                icon={<WrapText size={13} />}
                active={wrapLines}
                onClick={() => setWrapLines((current) => !current)}
              />
              <IconButton
                size="xs"
                label="Copy console output"
                icon={<Copy size={13} />}
                disabled={entries.length === 0}
                onClick={handleCopyAll}
              />
              <Button variant="ghost" size="xs" trailingIcon={<ExternalLink size={11} />} onClick={onOpenFullLogs}>
                All runs
              </Button>
              <IconButton size="xs" label="Collapse console" icon={<ChevronDown size={14} />} onClick={onToggle} />
            </div>
          </header>

          <LogConsole
            entries={entries}
            wrapLines={wrapLines}
            emptyText={
              !latestRun
                ? "No executions yet. Press Run to see console output here."
                : latestRun.status === "running"
                  ? "Running script…"
                  : "Script finished with no console output."
            }
          />
        </section>
      )}

      <footer className="status-bar">
        <button type="button" className="status-bar__console-btn" onClick={onToggle} aria-expanded={open}>
          <Terminal size={12} aria-hidden="true" />
          <span>Console</span>
          {latestRun && <StatusDot status={latestRun.status} title={`Last run: ${latestRun.status}`} />}
          {latestRun && latestRun.logCount > 0 && <Badge mono>{latestRun.logCount}</Badge>}
          {open ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronUp size={12} aria-hidden="true" />}
        </button>

        <div className="status-bar__right">
          <span className="status-bar__shortcut">
            <Kbd>{isMac ? "⌘S" : "Ctrl+S"}</Kbd> Save
          </span>
          <span className="status-bar__shortcut">
            <Kbd>{isMac ? "⌘↵" : "Ctrl+Enter"}</Kbd> Run
          </span>
          <span className="status-bar__runtime">TypeScript · Node.js</span>
        </div>
      </footer>
    </div>
  );
}
