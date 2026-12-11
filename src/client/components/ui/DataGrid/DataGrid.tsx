import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { SqlValue } from "../../../../shared/types/api";
import { cx } from "../../../utils/cx";
import { useCopyToClipboard } from "../../../utils/useCopyToClipboard";
import "./DataGrid.scss";

const INDEX_COLUMN_WIDTH = 48;
const MIN_COLUMN_WIDTH = 64;
const MAX_COLUMN_WIDTH = 1600;
const KEYBOARD_RESIZE_STEP = 8;
const KEYBOARD_RESIZE_STEP_LARGE = 40;

interface ColumnWidthState {
  signature: string;
  widths: number[];
}

interface ResizeState {
  signature: string;
  columnIndex: number;
  pointerId: number;
  startX: number;
  startWidth: number;
}

interface DataGridProps {
  columns: readonly string[];
  rows: readonly Record<string, SqlValue>[];
  emptyText: string;
  rowOffset?: number;
}

function renderCell(value: SqlValue | undefined): string {
  if (value === null || value === undefined) return "NULL";
  return String(value);
}

function clampWidth(width: number): number {
  return Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width));
}

export function DataGrid({ columns, rows, emptyText, rowOffset = 0 }: DataGridProps) {
  const copy = useCopyToClipboard();
  const tableRef = useRef<HTMLTableElement>(null);
  const resizeRef = useRef<ResizeState | null>(null);
  const [columnWidthState, setColumnWidthState] = useState<ColumnWidthState | null>(null);

  const signature = columns.join("\u0000");
  const widths = columnWidthState?.signature === signature ? columnWidthState.widths : null;

  // Measure the natural column widths once, then switch to a fixed layout so
  // the headers can be dragged narrower or wider than their content.
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;

    const headerCells = table.querySelectorAll<HTMLTableCellElement>("thead th");
    const measured = columns.map((_, index) => {
      const cell = headerCells[index + 1];
      return clampWidth(Math.round(cell?.getBoundingClientRect().width ?? 160));
    });

    setColumnWidthState({ signature, widths: measured });
  }, [signature]);

  const startResize = (event: PointerEvent<HTMLSpanElement>, columnIndex: number) => {
    const startWidth = widths?.[columnIndex];
    if (startWidth === undefined) return;

    event.preventDefault();
    event.stopPropagation();
    resizeRef.current = {
      signature,
      columnIndex,
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveResize = (event: PointerEvent<HTMLSpanElement>) => {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;

    const nextWidth = clampWidth(resize.startWidth + event.clientX - resize.startX);
    setColumnWidthState((current) => {
      if (!current || current.signature !== resize.signature) return current;
      const next = current.widths.slice();
      next[resize.columnIndex] = nextWidth;
      return { ...current, widths: next };
    });
  };

  const endResize = (event: PointerEvent<HTMLSpanElement>) => {
    const resize = resizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;

    resizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const resizeWithKeyboard = (event: KeyboardEvent<HTMLSpanElement>, columnIndex: number) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();
    const step = event.shiftKey ? KEYBOARD_RESIZE_STEP_LARGE : KEYBOARD_RESIZE_STEP;
    const delta = event.key === "ArrowRight" ? step : -step;

    setColumnWidthState((current) => {
      if (!current || current.signature !== signature) return current;
      const currentWidth = current.widths[columnIndex];
      if (currentWidth === undefined) return current;
      const next = current.widths.slice();
      next[columnIndex] = clampWidth(currentWidth + delta);
      return { ...current, widths: next };
    });
  };

  const tableWidth = widths ? INDEX_COLUMN_WIDTH + widths.reduce((total, width) => total + width, 0) : undefined;

  return (
    <div className="data-grid">
      <table
        ref={tableRef}
        className={cx("data-grid__table", widths && "data-grid__table--resizable")}
        style={tableWidth === undefined ? undefined : { width: tableWidth }}
      >
        {widths && (
          <colgroup>
            <col style={{ width: INDEX_COLUMN_WIDTH }} />
            {widths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
        )}
        <thead>
          <tr>
            <th className="data-grid__index" scope="col">
              #
            </th>
            {columns.map((column, columnIndex) => (
              <th key={`${column}-${columnIndex}`} scope="col">
                <span className="data-grid__column-label">{column}</span>
                {widths && (
                  <span
                    className="data-grid__resizer"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`Resize ${column} column`}
                    aria-valuemin={MIN_COLUMN_WIDTH}
                    aria-valuemax={MAX_COLUMN_WIDTH}
                    aria-valuenow={widths[columnIndex]}
                    tabIndex={0}
                    onPointerDown={(event) => startResize(event, columnIndex)}
                    onPointerMove={moveResize}
                    onPointerUp={endResize}
                    onPointerCancel={endResize}
                    onKeyDown={(event) => resizeWithKeyboard(event, columnIndex)}
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + 1} className="data-grid__empty">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td className="data-grid__index">{rowOffset + rowIndex + 1}</td>
                {columns.map((column, columnIndex) => {
                  const value = row[column];
                  const isNull = value === null || value === undefined;
                  return (
                    <td
                      key={`${column}-${columnIndex}`}
                      className={cx(isNull && "data-grid__null", typeof value === "number" && "data-grid__num")}
                      title={isNull ? undefined : `${String(value)}\n\nDouble-click to copy`}
                      onDoubleClick={isNull ? undefined : () => void copy(String(value), `Copied ${column} value`)}
                    >
                      {renderCell(value)}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
