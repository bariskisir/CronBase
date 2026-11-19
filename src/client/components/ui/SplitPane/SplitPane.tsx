import type { CSSProperties, ReactNode } from "react";
import { cx } from "../../../utils/cx";
import "./SplitPane.scss";

interface SplitPaneProps {
  /** Width of the side list on wide screens, in px. */
  sideWidth?: number;
  /** Height of the side list once the layout stacks on narrow screens, in px. */
  stackedSideHeight?: number;
  sideTitle?: ReactNode;
  sideActions?: ReactNode;
  sideFooter?: ReactNode;
  side: ReactNode;
  sideLabel?: string;
  children: ReactNode;
  mainClassName?: string;
  className?: string;
}

/** Master/detail layout: a list on the left, the selected item on the right. */
export function SplitPane({
  sideWidth = 280,
  stackedSideHeight = 220,
  sideTitle,
  sideActions,
  sideFooter,
  side,
  sideLabel,
  children,
  mainClassName,
  className,
}: SplitPaneProps) {
  const style = {
    "--split-side-width": `${sideWidth}px`,
    "--split-side-stacked-height": `${stackedSideHeight}px`,
  } as CSSProperties;

  return (
    <div className={cx("split-pane", className)} style={style}>
      <aside className="split-pane__side" aria-label={sideLabel}>
        {(sideTitle || sideActions) && (
          <header className="split-pane__side-head">
            {sideTitle && <span className="split-pane__side-title">{sideTitle}</span>}
            {sideActions && <div className="split-pane__side-actions">{sideActions}</div>}
          </header>
        )}
        <div className="split-pane__list">{side}</div>
        {sideFooter}
      </aside>
      <section className={cx("split-pane__main", mainClassName)}>{children}</section>
    </div>
  );
}
