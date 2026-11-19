import { Code2, Database, KeyRound, ScrollText, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../../utils/cx";
import { handleRovingKeyDown } from "../../utils/roving";
import "./ProjectTabs.scss";

export type WorkspaceTab = "code" | "env" | "sqlite" | "logs" | "settings";

export const WORKSPACE_PANEL_ID = "workspace-panel";
export const workspaceTabId = (tab: WorkspaceTab) => `workspace-tab-${tab}`;

const TABS: readonly { id: WorkspaceTab; label: string; icon: ReactNode }[] = [
  { id: "code", label: "Code", icon: <Code2 size={14} /> },
  { id: "env", label: "Environment", icon: <KeyRound size={14} /> },
  { id: "sqlite", label: "SQLite", icon: <Database size={14} /> },
  { id: "logs", label: "Logs", icon: <ScrollText size={14} /> },
  { id: "settings", label: "Settings", icon: <Settings2 size={14} /> },
];

const TAB_IDS = TABS.map((tab) => tab.id);

interface ProjectTabsProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  hasUnsavedCode: boolean;
  /** Rendered at the right end of the tab row (the schedule control). */
  rightSlot?: ReactNode;
}

export function ProjectTabs({ activeTab, onSelectTab, hasUnsavedCode, rightSlot }: ProjectTabsProps) {
  return (
    <div className="project-tabs">
      <div
        className="project-tabs__list"
        role="tablist"
        aria-label="Project sections"
        onKeyDown={(event) => handleRovingKeyDown(event, TAB_IDS, activeTab, onSelectTab)}
      >
        {TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              id={workspaceTabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={WORKSPACE_PANEL_ID}
              tabIndex={active ? 0 : -1}
              data-roving-item
              className={cx("project-tabs__tab", active && "project-tabs__tab--active")}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.icon}
              <span className="project-tabs__label">{tab.label}</span>
              {tab.id === "code" && hasUnsavedCode && (
                <span className="project-tabs__dirty" title="Unsaved changes">
                  <span className="visually-hidden">(unsaved changes)</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="project-tabs__slot">{rightSlot}</div>}
    </div>
  );
}
