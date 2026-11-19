import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Clock, Copy, Play, RefreshCw, ScrollText, Trash2, WrapText } from "lucide-react";
import { LOG_LEVELS, type LogLevel, type RunLogsPage, type RunSummary } from "../../../shared/types/api";
import { api, errorMessage } from "../../api/client";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";
import { cx } from "../../utils/cx";
import { formatDateTime, formatDuration, formatRelativeTime } from "../../utils/format";
import { useCopyToClipboard } from "../../utils/useCopyToClipboard";
import {
  Badge,
  EmptyState,
  IconButton,
  LogConsole,
  PaginationBar,
  SegmentedControl,
  SkeletonList,
  SplitPane,
  StatusPill,
  formatLogEntries,
  type SegmentedOption,
} from "../ui";
import "./LogsTabView.scss";

interface LogsTabViewProps {
  projectId: string;
  activeRunId: string | null;
}

type FilterLevel = LogLevel | "all";

const RUNS_PAGE_SIZE = 25;
const LOGS_PAGE_SIZE = 100;

export function LogsTabView({ projectId, activeRunId }: LogsTabViewProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const copy = useCopyToClipboard();

  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runsTotal, setRunsTotal] = useState(0);
  const [runsOffset, setRunsOffset] = useState(0);
  const [loadingRuns, setLoadingRuns] = useState(true);

  const [selectedRunId, setSelectedRunId] = useState<string | null>(activeRunId);
  const [selectedRun, setSelectedRun] = useState<RunSummary | null>(null);
  const [logsPage, setLogsPage] = useState<RunLogsPage | null>(null);
  const [logsOffset, setLogsOffset] = useState(0);
  const [levelFilter, setLevelFilter] = useState<FilterLevel>("all");
  const [wrapLines, setWrapLines] = useState(true);

  useEffect(() => {
    setRunsOffset(0);
    setLogsOffset(0);
    setSelectedRunId(activeRunId);
    setSelectedRun(null);
    setLogsPage(null);
  }, [projectId, activeRunId]);

  const loadRuns = useCallback(async () => {
    try {
      const page = await api.runs.list(projectId, { limit: RUNS_PAGE_SIZE, offset: runsOffset });
      setRuns(page.items);
      setRunsTotal(page.total);
      setSelectedRunId((current) => {
        if (current) return current;
        return page.items[0]?.id ?? null;
      });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoadingRuns(false);
    }
  }, [projectId, runsOffset, toast]);

  useEffect(() => {
    setLoadingRuns(true);
    void loadRuns();
  }, [loadRuns]);

  useEffect(() => {
    if (activeRunId) {
      setSelectedRunId(activeRunId);
      setRunsOffset(0);
      setLogsOffset(0);
    }
  }, [activeRunId]);

  const fetchRunAndLogs = useCallback(async () => {
    if (!selectedRunId) {
      setSelectedRun(null);
      setLogsPage(null);
      return;
    }

    try {
      const [detail, logs] = await Promise.all([
        api.runs.get(selectedRunId),
        api.runs.logs(selectedRunId, {
          limit: LOGS_PAGE_SIZE,
          offset: logsOffset,
          level: levelFilter === "all" ? undefined : levelFilter,
        }),
      ]);
      setSelectedRun(detail);
      setLogsPage(logs);
    } catch {
      return;
    }
  }, [selectedRunId, logsOffset, levelFilter]);

  useEffect(() => {
    void fetchRunAndLogs();
  }, [fetchRunAndLogs]);

  useEffect(() => {
    const isSelectedRunning =
      selectedRun?.status === "running" || (activeRunId !== null && activeRunId === selectedRunId);
    const interval = window.setInterval(() => {
      void loadRuns();
      if (isSelectedRunning) {
        void fetchRunAndLogs();
      }
    }, 2000);

    return () => window.clearInterval(interval);
  }, [loadRuns, fetchRunAndLogs, selectedRun?.status, activeRunId, selectedRunId]);

  const handleClearLogs = async () => {
    const approved = await confirm({
      title: "Clear execution history?",
      message: "All finished run records and console logs for this project will be permanently deleted.",
      confirmLabel: "Clear history",
      tone: "danger",
    });
    if (!approved) return;

    try {
      await api.runs.clear(projectId);
      toast.success("Execution history cleared");
      setRunsOffset(0);
      setLogsOffset(0);
      setSelectedRunId(null);
      setSelectedRun(null);
      setLogsPage(null);
      await loadRuns();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleSelectRun = (run: RunSummary) => {
    if (run.id === selectedRunId) return;
    setSelectedRunId(run.id);
    setSelectedRun(run);
    setLogsOffset(0);
  };

  const handleLevelChange = (nextLevel: FilterLevel) => {
    setLevelFilter(nextLevel);
    setLogsOffset(0);
  };

  const filterOptions: readonly SegmentedOption<FilterLevel>[] = [
    { value: "all", label: `All (${logsPage?.totalAll ?? selectedRun?.logCount ?? 0})` },
    ...LOG_LEVELS.map((level) => ({ value: level, label: level.toUpperCase() })),
  ];

  const entries = logsPage?.items ?? [];
  const totalLogs = logsPage?.total ?? 0;

  return (
    <SplitPane
      className="logs-tab"
      mainClassName="logs-tab__detail"
      sideWidth={300}
      stackedSideHeight={220}
      sideLabel="Executions"
      sideTitle={
        <>
          Executions <span>{runsTotal}</span>
        </>
      }
      sideActions={
        <>
          <IconButton
            size="xs"
            label="Refresh runs"
            icon={<RefreshCw size={13} />}
            onClick={() => {
              void loadRuns();
              void fetchRunAndLogs();
            }}
          />
          <IconButton
            size="xs"
            tone="danger"
            label="Clear history"
            icon={<Trash2 size={13} />}
            disabled={runsTotal === 0}
            onClick={() => void handleClearLogs()}
          />
        </>
      }
      side={
        loadingRuns ? (
          <SkeletonList rows={6} twoLine />
        ) : runs.length === 0 ? (
          <EmptyState compact description="No executions yet" />
        ) : (
          runs.map((run) => {
            const selected = run.id === selectedRunId;
            return (
              <button
                key={run.id}
                type="button"
                className={cx("run-item", selected && "run-item--active")}
                onClick={() => handleSelectRun(run)}
                aria-current={selected ? "true" : undefined}
              >
                <div className="run-item__top">
                  <StatusPill status={run.status} />
                  <span className="run-item__trigger">
                    {run.trigger === "manual" ? <Play size={10} /> : <Clock size={10} />}
                    {run.trigger}
                  </span>
                  <Badge mono tone="neutral">
                    v{run.version}
                  </Badge>
                  <span className="run-item__duration">{formatDuration(run.durationMs)}</span>
                </div>
                <div className="run-item__bottom">
                  <span>{formatDateTime(run.startedAt)}</span>
                  <span>
                    {run.logCount} {run.logCount === 1 ? "line" : "lines"}
                  </span>
                </div>
              </button>
            );
          })
        )
      }
      sideFooter={
        runsTotal > RUNS_PAGE_SIZE ? (
          <PaginationBar
            offset={runsOffset}
            count={runs.length}
            total={runsTotal}
            pageSize={RUNS_PAGE_SIZE}
            onOffsetChange={setRunsOffset}
          />
        ) : undefined
      }
    >
      {selectedRun ? (
        <>
          <header className="logs-tab__toolbar">
            <div className="logs-tab__run-summary">
              <StatusPill status={selectedRun.status} />
              <code className="logs-tab__run-id">{selectedRun.id.slice(0, 8)}</code>
              <span className="logs-tab__run-meta">
                v{selectedRun.version} · {selectedRun.trigger} · {formatRelativeTime(selectedRun.startedAt)} ·{" "}
                {formatDuration(selectedRun.durationMs)}
              </span>
            </div>

            <div className="logs-tab__toolbar-controls">
              <SegmentedControl
                size="sm"
                value={levelFilter}
                options={filterOptions}
                onChange={handleLevelChange}
                ariaLabel="Filter log level"
              />
              <IconButton
                size="sm"
                label={wrapLines ? "Disable line wrapping" : "Enable line wrapping"}
                icon={<WrapText size={14} />}
                active={wrapLines}
                onClick={() => setWrapLines((current) => !current)}
              />
              <IconButton
                size="sm"
                label="Copy visible logs"
                icon={<Copy size={14} />}
                disabled={entries.length === 0}
                onClick={() =>
                  void copy(
                    formatLogEntries(entries),
                    `Copied ${entries.length} log line${entries.length === 1 ? "" : "s"}`,
                  )
                }
              />
            </div>
          </header>

          {selectedRun.errorMessage && (
            <div className="logs-tab__error-banner" role="alert">
              <AlertCircle size={14} />
              <span>{selectedRun.errorMessage}</span>
            </div>
          )}

          <LogConsole
            entries={entries}
            wrapLines={wrapLines}
            emptyText={
              selectedRun.status === "running"
                ? "Waiting for console output…"
                : levelFilter === "all"
                  ? "This execution produced no console output."
                  : `No ${levelFilter.toUpperCase()} log entries in this run.`
            }
          />

          {totalLogs > LOGS_PAGE_SIZE && (
            <PaginationBar
              offset={logsOffset}
              count={entries.length}
              total={totalLogs}
              pageSize={LOGS_PAGE_SIZE}
              unit="lines"
              onOffsetChange={setLogsOffset}
            />
          )}
        </>
      ) : (
        <EmptyState
          icon={<ScrollText size={18} />}
          title="No run selected"
          description={
            runsTotal === 0
              ? "Press Run in the header to execute main.ts and record its logs here."
              : "Choose an execution from the list to inspect its console output."
          }
        />
      )}
    </SplitPane>
  );
}
