import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { Database, Download, Play, RefreshCw, Table2, Terminal, Trash2 } from "lucide-react";
import type { SqliteQueryResult, SqliteTableInfo, SqliteTableRows } from "../../../shared/types/api";
import { api, errorMessage } from "../../api/client";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";
import { cx } from "../../utils/cx";
import {
  Badge,
  Button,
  DataGrid,
  EmptyState,
  IconButton,
  Kbd,
  PaginationBar,
  SegmentedControl,
  SkeletonList,
  SplitPane,
  type SegmentedOption,
} from "../ui";
import "./SqliteTabView.scss";

interface SqliteTabViewProps {
  projectId: string;
  projectName: string;
}

type SqliteMode = "browse" | "query";

const PAGE_SIZE = 50;
const MODE_OPTIONS: readonly SegmentedOption<SqliteMode>[] = [
  { value: "browse", label: "Browse Table" },
  { value: "query", label: "SQL Runner" },
];

const SQL_EDITOR_HEIGHT_STORAGE_KEY = "cronbase.sqlEditorHeight";
const DEFAULT_SQL_EDITOR_HEIGHT = 228;
const MIN_SQL_EDITOR_HEIGHT = 92;
const KEYBOARD_RESIZE_STEP = 16;
const KEYBOARD_RESIZE_STEP_LARGE = 48;

function maxSqlEditorHeight(): number {
  if (typeof window === "undefined") return 640;
  return Math.max(MIN_SQL_EDITOR_HEIGHT + 80, Math.round(window.innerHeight * 0.6));
}

function clampSqlEditorHeight(height: number): number {
  return Math.min(maxSqlEditorHeight(), Math.max(MIN_SQL_EDITOR_HEIGHT, Math.round(height)));
}

function readSqlEditorHeight(): number {
  try {
    const raw = Number(localStorage.getItem(SQL_EDITOR_HEIGHT_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= MIN_SQL_EDITOR_HEIGHT) return clampSqlEditorHeight(raw);
  } catch {
    return DEFAULT_SQL_EDITOR_HEIGHT;
  }
  return DEFAULT_SQL_EDITOR_HEIGHT;
}

function databaseFileName(projectName: string): string {
  const base = projectName
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  return `${base || "project"}.sqlite`;
}

export function SqliteTabView({ projectId, projectName }: SqliteTabViewProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [tables, setTables] = useState<SqliteTableInfo[]>([]);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [tableRows, setTableRows] = useState<SqliteTableRows | null>(null);
  const [offset, setOffset] = useState(0);
  const [loadingTables, setLoadingTables] = useState(true);

  const [sqlInput, setSqlInput] = useState("SELECT name, type FROM sqlite_master WHERE type = 'table';");
  const sqlInputRef = useRef<HTMLTextAreaElement>(null);
  const [selectedSql, setSelectedSql] = useState("");
  const [queryResult, setQueryResult] = useState<SqliteQueryResult | null>(null);
  const [queryOffset, setQueryOffset] = useState(0);
  const [runningQuery, setRunningQuery] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [mode, setMode] = useState<SqliteMode>("browse");

  const [editorHeight, setEditorHeight] = useState<number>(readSqlEditorHeight);
  const [resizingEditor, setResizingEditor] = useState(false);
  const editorDragRef = useRef<{ startY: number; startHeight: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SQL_EDITOR_HEIGHT_STORAGE_KEY, String(editorHeight));
    } catch {
      return;
    }
  }, [editorHeight]);

  useEffect(() => {
    const onResize = () => setEditorHeight((current) => clampSqlEditorHeight(current));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleEditorResizePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      editorDragRef.current = { startY: event.clientY, startHeight: editorHeight };
      setResizingEditor(true);
    },
    [editorHeight],
  );

  const handleEditorResizePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const drag = editorDragRef.current;
    if (!drag) return;
    setEditorHeight(clampSqlEditorHeight(drag.startHeight + event.clientY - drag.startY));
  }, []);

  const handleEditorResizePointerUp = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (!editorDragRef.current) return;
    editorDragRef.current = null;
    setResizingEditor(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const handleEditorResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? KEYBOARD_RESIZE_STEP_LARGE : KEYBOARD_RESIZE_STEP;
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setEditorHeight((current) => clampSqlEditorHeight(current - step));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setEditorHeight((current) => clampSqlEditorHeight(current + step));
    } else if (event.key === "Home") {
      event.preventDefault();
      setEditorHeight(DEFAULT_SQL_EDITOR_HEIGHT);
    }
  };

  useEffect(() => {
    setOffset(0);
    setQueryOffset(0);
    setQueryResult(null);
  }, [projectId]);

  const loadTables = useCallback(async () => {
    setLoadingTables(true);
    try {
      const list = await api.sqlite.tables(projectId);
      setTables(list);
      setSelectedTable((current) => {
        if (current && list.some((t) => t.name === current)) return current;
        return list[0]?.name ?? null;
      });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoadingTables(false);
    }
  }, [projectId, toast]);

  useEffect(() => {
    void loadTables();
  }, [loadTables]);

  const loadTableData = useCallback(
    async (tableName: string, nextOffset: number) => {
      try {
        const rows = await api.sqlite.rows(projectId, tableName, PAGE_SIZE, nextOffset);
        setTableRows(rows);
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
    [projectId, toast],
  );

  useEffect(() => {
    if (!selectedTable) {
      setTableRows(null);
      return;
    }
    void loadTableData(selectedTable, offset);
  }, [selectedTable, offset, loadTableData]);

  const updateSelection = (target: HTMLTextAreaElement) => {
    setSelectedSql(target.value.slice(target.selectionStart, target.selectionEnd));
  };

  const readActiveSql = () => {
    const textarea = sqlInputRef.current;
    if (textarea && textarea.selectionStart !== textarea.selectionEnd) {
      return textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
    }
    return sqlInput;
  };

  const handleRunQuery = async (event?: FormEvent) => {
    event?.preventDefault();
    const trimmed = readActiveSql().trim();
    if (!trimmed || runningQuery) return;

    setRunningQuery(true);
    try {
      const result = await api.sqlite.query(projectId, trimmed);
      setQueryResult(result);
      setQueryOffset(0);
      void loadTables();
      if (selectedTable && result.kind === "changes") {
        void loadTableData(selectedTable, offset);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunningQuery(false);
    }
  };

  const handleSqlKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void handleRunQuery();
    }
  };

  const handleDropAllTables = async () => {
    const approved = await confirm({
      title: "Drop all tables?",
      message:
        "All tables and their data in this project's SQLite database will be permanently deleted. This cannot be undone.",
      confirmLabel: "Drop all tables",
      tone: "danger",
    });
    if (!approved) return;

    try {
      const { dropped } = await api.sqlite.dropAllTables(projectId);
      toast.success(dropped === 0 ? "No tables to drop" : `Dropped ${dropped} ${dropped === 1 ? "table" : "tables"}`);
      setSelectedTable(null);
      setTableRows(null);
      setOffset(0);
      setQueryResult(null);
      setQueryOffset(0);
      await loadTables();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await api.sqlite.download(projectId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = databaseFileName(projectName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(false);
    }
  };

  const activeTableInfo = tables.find((t) => t.name === selectedTable) ?? null;
  const activeSql = selectedSql.length > 0 ? selectedSql : sqlInput;

  return (
    <SplitPane
      className="sqlite-tab"
      sideWidth={240}
      stackedSideHeight={180}
      sideLabel="SQLite tables"
      sideTitle={
        <>
          Tables <span>{tables.length}</span>
        </>
      }
      sideActions={
        <>
          <IconButton
            size="xs"
            label="Refresh tables"
            icon={<RefreshCw size={13} />}
            onClick={() => void loadTables()}
          />
          <IconButton
            size="xs"
            tone="danger"
            label="Drop all tables"
            icon={<Trash2 size={13} />}
            disabled={tables.length === 0}
            onClick={() => void handleDropAllTables()}
          />
        </>
      }
      side={
        loadingTables ? (
          <SkeletonList rows={5} />
        ) : tables.length === 0 ? (
          <EmptyState compact description="No tables yet" />
        ) : (
          tables.map((table) => {
            const active = selectedTable === table.name && mode === "browse";
            return (
              <button
                key={table.name}
                type="button"
                className={cx("table-row", active && "table-row--active")}
                onClick={() => {
                  setSelectedTable(table.name);
                  setOffset(0);
                  setMode("browse");
                }}
                aria-current={active ? "true" : undefined}
              >
                <Table2 size={14} className="table-row__icon" aria-hidden="true" />
                <span className="table-row__name">{table.name}</span>
                <span className="table-row__count">{table.rowCount.toLocaleString()}</span>
              </button>
            );
          })
        )
      }
    >
      <header className="sqlite-tab__toolbar">
        <SegmentedControl
          size="sm"
          value={mode}
          options={MODE_OPTIONS}
          onChange={setMode}
          ariaLabel="SQLite view mode"
        />

        {mode === "browse" && activeTableInfo && (
          <div className="sqlite-tab__columns" aria-label="Table schema">
            {activeTableInfo.columns.map((col) => (
              <span key={col.name} className="col-chip" title={col.type || "ANY"}>
                <strong>{col.name}</strong>
                {col.type && <small>{col.type}</small>}
                {col.primaryKey && <Badge tone="accent">PK</Badge>}
              </span>
            ))}
          </div>
        )}

        <Button
          className="sqlite-tab__download"
          variant="secondary"
          size="sm"
          icon={<Download size={13} />}
          loading={downloading}
          onClick={() => void handleDownload()}
        >
          Download
        </Button>
      </header>

      {mode === "browse" ? (
        <div className="sqlite-tab__browser">
          {!tableRows ? (
            <EmptyState
              icon={<Database size={18} />}
              title={tables.length === 0 ? "Empty SQLite database" : "No table selected"}
              description={
                tables.length === 0
                  ? "Create tables from your script or run a CREATE TABLE statement in the SQL Runner."
                  : "Pick a table from the list on the left to inspect its rows."
              }
              action={
                tables.length === 0 ? (
                  <Button variant="secondary" size="sm" icon={<Terminal size={13} />} onClick={() => setMode("query")}>
                    Open SQL Runner
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <DataGrid
                columns={tableRows.columns}
                rows={tableRows.rows}
                rowOffset={offset}
                emptyText={`Table "${tableRows.table}" has 0 rows`}
              />

              <PaginationBar
                offset={offset}
                count={tableRows.rows.length}
                total={tableRows.total}
                pageSize={PAGE_SIZE}
                unit="rows"
                onOffsetChange={setOffset}
              />
            </>
          )}
        </div>
      ) : (
        <div className="sqlite-tab__runner">
          <form className="sql-box" style={{ height: editorHeight }} onSubmit={(event) => void handleRunQuery(event)}>
            <textarea
              ref={sqlInputRef}
              className="sql-box__textarea"
              rows={8}
              value={sqlInput}
              onChange={(event) => {
                setSqlInput(event.target.value);
                updateSelection(event.target);
              }}
              onSelect={(event) => updateSelection(event.currentTarget)}
              onKeyUp={(event) => updateSelection(event.currentTarget)}
              onMouseUp={(event) => updateSelection(event.currentTarget)}
              onKeyDown={handleSqlKeyDown}
              placeholder="SELECT * FROM ..."
              aria-label="SQL query"
              spellCheck={false}
            />
            <div className="sql-box__bar">
              <span className="sql-box__hint">
                <Kbd>Ctrl+Enter</Kbd> to execute
              </span>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={<Play size={12} fill="currentColor" />}
                loading={runningQuery}
                disabled={!activeSql.trim()}
              >
                {runningQuery ? "Executing…" : selectedSql.length > 0 ? "Execute selection" : "Execute"}
              </Button>
            </div>
          </form>

          <div
            className={cx("sqlite-tab__editor-resizer", resizingEditor && "sqlite-tab__editor-resizer--active")}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize SQL editor"
            aria-valuenow={editorHeight}
            aria-valuemin={MIN_SQL_EDITOR_HEIGHT}
            aria-valuemax={maxSqlEditorHeight()}
            tabIndex={0}
            title="Drag to resize · Double-click to reset"
            onPointerDown={handleEditorResizePointerDown}
            onPointerMove={handleEditorResizePointerMove}
            onPointerUp={handleEditorResizePointerUp}
            onPointerCancel={handleEditorResizePointerUp}
            onDoubleClick={() => setEditorHeight(DEFAULT_SQL_EDITOR_HEIGHT)}
            onKeyDown={handleEditorResizeKeyDown}
          />

          {queryResult ? (
            <div className="sql-result">
              {queryResult.kind === "changes" ? (
                <div className="sql-result__changes">
                  <strong>{queryResult.statementCount}</strong>{" "}
                  {queryResult.statementCount === 1 ? "statement" : "statements"} executed in{" "}
                  <strong>{queryResult.durationMs} ms</strong> · Rows affected: <strong>{queryResult.changes}</strong>
                  {queryResult.lastInsertRowid !== null && (
                    <>
                      {" "}
                      · Last insert rowid: <strong>{queryResult.lastInsertRowid}</strong>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="sql-result__header">
                    <span>
                      {queryResult.statementCount > 1
                        ? `${queryResult.statementCount.toLocaleString()} statements · `
                        : ""}
                      {queryResult.rows.length.toLocaleString()} {queryResult.rows.length === 1 ? "row" : "rows"} in{" "}
                      {queryResult.durationMs} ms
                      {queryResult.truncated ? " (truncated to 1,000 rows)" : ""}
                    </span>
                  </div>
                  <DataGrid
                    columns={queryResult.columns}
                    rows={queryResult.rows.slice(queryOffset, queryOffset + PAGE_SIZE)}
                    rowOffset={queryOffset}
                    emptyText="Query returned 0 rows"
                  />
                  {queryResult.rows.length > PAGE_SIZE && (
                    <PaginationBar
                      offset={queryOffset}
                      count={Math.min(PAGE_SIZE, queryResult.rows.length - queryOffset)}
                      total={queryResult.rows.length}
                      pageSize={PAGE_SIZE}
                      unit="rows"
                      onOffsetChange={setQueryOffset}
                    />
                  )}
                </>
              )}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<Terminal size={16} />}
              description="Run a SQL statement above to inspect results or modify this project's SQLite database."
            />
          )}
        </div>
      )}
    </SplitPane>
  );
}
