import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { LogOut, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Sun, X } from "lucide-react";
import type { ProjectSummary } from "../../../shared/types/api";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { cx } from "../../utils/cx";
import { BrandMark, Button, IconButton, SkeletonList, StatusDot, TextInput, type DotStatus } from "../ui";
import "./Sidebar.scss";

interface SidebarProps {
  projects: ProjectSummary[];
  loading: boolean;
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  onOpenCreate: () => void;
  onOpenSettings: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** Narrow screens: the sidebar becomes an off-canvas drawer. */
  drawerMode: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function projectStatus(project: ProjectSummary): DotStatus {
  if (project.lastRunStatus === "running") return "running";
  if (project.lastRunStatus === "error") return "error";
  return project.enabled ? "success" : "paused";
}

const STATUS_LABEL: Record<DotStatus, string> = {
  running: "Running",
  error: "Last run failed",
  success: "Healthy",
  paused: "Paused",
  idle: "Idle",
};

const WIDTH_STORAGE_KEY = "cronbase.sidebarWidth";
const DEFAULT_SIDEBAR_WIDTH = 248;
const MIN_SIDEBAR_WIDTH = 180;
const MAX_SIDEBAR_WIDTH = 480;
const KEYBOARD_RESIZE_STEP = 16;
const KEYBOARD_RESIZE_STEP_LARGE = 48;

function maxSidebarWidth(): number {
  if (typeof window === "undefined") return MAX_SIDEBAR_WIDTH;
  return Math.min(MAX_SIDEBAR_WIDTH, Math.round(window.innerWidth * 0.5));
}

function clampSidebarWidth(width: number): number {
  return Math.min(maxSidebarWidth(), Math.max(MIN_SIDEBAR_WIDTH, Math.round(width)));
}

function readSavedSidebarWidth(): number | null {
  try {
    const raw = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
    if (Number.isFinite(raw) && raw > 0) return clampSidebarWidth(raw);
  } catch {
    return null;
  }
  return null;
}

export function Sidebar({
  projects,
  loading,
  selectedProjectId,
  onSelectProject,
  onOpenCreate,
  onOpenSettings,
  collapsed: collapsedPreference,
  onToggleCollapse,
  drawerMode,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [filter, setFilter] = useState("");
  const collapsed = collapsedPreference && !drawerMode;

  const sidebarRef = useRef<HTMLElement>(null);
  const [customWidth, setCustomWidth] = useState<number | null>(readSavedSidebarWidth);
  const [resizing, setResizing] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    try {
      if (customWidth === null) localStorage.removeItem(WIDTH_STORAGE_KEY);
      else localStorage.setItem(WIDTH_STORAGE_KEY, String(customWidth));
    } catch {
      return;
    }
  }, [customWidth]);

  useEffect(() => {
    const onResize = () => setCustomWidth((current) => (current === null ? current : clampSidebarWidth(current)));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleResizePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startX: event.clientX,
      startWidth: sidebarRef.current?.getBoundingClientRect().width ?? DEFAULT_SIDEBAR_WIDTH,
    };
    setResizing(true);
  };

  const handleResizePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setCustomWidth(clampSidebarWidth(drag.startWidth + event.clientX - drag.startX));
  };

  const handleResizePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? KEYBOARD_RESIZE_STEP_LARGE : KEYBOARD_RESIZE_STEP;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const currentWidth = sidebarRef.current?.getBoundingClientRect().width ?? DEFAULT_SIDEBAR_WIDTH;
      const delta = event.key === "ArrowRight" ? step : -step;
      setCustomWidth(clampSidebarWidth(currentWidth + delta));
    } else if (event.key === "Home") {
      event.preventDefault();
      setCustomWidth(null);
    }
  };

  const filteredProjects = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return projects;
    return projects.filter((project) => project.name.toLowerCase().includes(query));
  }, [projects, filter]);

  useEffect(() => {
    if (!drawerMode || !mobileOpen) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerMode, mobileOpen, onCloseMobile]);

  const showEmpty = !loading && filteredProjects.length === 0 && !collapsed;

  return (
    <>
      {drawerMode && mobileOpen && <div className="sidebar-scrim" onClick={onCloseMobile} aria-hidden="true" />}

      <aside
        ref={sidebarRef}
        className={cx(
          "sidebar",
          collapsed && "sidebar--collapsed",
          drawerMode && "sidebar--drawer",
          drawerMode && mobileOpen && "sidebar--drawer-open",
          resizing && "sidebar--resizing",
        )}
        style={!collapsed && !drawerMode && customWidth !== null ? { width: customWidth } : undefined}
        aria-label="Projects sidebar"
        aria-hidden={drawerMode && !mobileOpen ? true : undefined}
        inert={drawerMode && !mobileOpen ? true : undefined}
      >
        <div className="sidebar__header">
          <div className="sidebar__brand">
            <BrandMark size={24} />
            {!collapsed && <span className="sidebar__brand-name">CronBase</span>}
          </div>
          {!collapsed && (
            <div className="sidebar__header-actions">
              <Button
                variant="secondary"
                size="xs"
                icon={<Plus size={13} />}
                onClick={onOpenCreate}
                title="New project"
              >
                New
              </Button>
              {drawerMode && (
                <IconButton size="sm" label="Close sidebar" icon={<X size={16} />} onClick={onCloseMobile} />
              )}
            </div>
          )}
        </div>

        {collapsed ? (
          <div className="sidebar__collapsed-actions">
            <IconButton label="New project" icon={<Plus size={16} />} onClick={onOpenCreate} />
          </div>
        ) : (
          <div className="sidebar__search">
            <TextInput
              inputSize="sm"
              placeholder="Filter projects"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && filter) {
                  event.stopPropagation();
                  setFilter("");
                }
              }}
              leadingIcon={<Search size={13} />}
              trailing={
                filter ? (
                  <IconButton size="xs" label="Clear filter" icon={<X size={13} />} onClick={() => setFilter("")} />
                ) : undefined
              }
              aria-label="Filter projects"
            />
          </div>
        )}

        <nav className="sidebar__list" aria-label="Projects">
          {loading && projects.length === 0 && !collapsed && <SkeletonList rows={4} twoLine />}

          {showEmpty && (
            <p className="sidebar__empty">
              {projects.length === 0
                ? "No projects yet. Create one to start scheduling scripts."
                : "No projects match this filter."}
            </p>
          )}

          {filteredProjects.map((project) => {
            const active = project.id === selectedProjectId;
            const status = projectStatus(project);
            const initial = project.name.trim().charAt(0).toUpperCase() || "?";
            return (
              <button
                key={project.id}
                type="button"
                className={cx("sidebar__item", active && "sidebar__item--active")}
                onClick={() => onSelectProject(project.id)}
                title={collapsed ? `${project.name} · ${project.scheduleDescription}` : undefined}
                aria-current={active ? "page" : undefined}
              >
                {collapsed ? (
                  <span className="sidebar__initial" aria-hidden="true">
                    {initial}
                    <StatusDot status={status} className="sidebar__initial-status" />
                  </span>
                ) : (
                  <>
                    <StatusDot status={status} className="sidebar__item-status" title={STATUS_LABEL[status]} />
                    <span className="sidebar__item-text">
                      <span className="sidebar__item-name">{project.name}</span>
                      <span className="sidebar__item-meta">{project.scheduleDescription}</span>
                    </span>
                  </>
                )}
                {collapsed && <span className="visually-hidden">{project.name}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          {!drawerMode && (
            <IconButton
              size="sm"
              label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              icon={collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
              onClick={onToggleCollapse}
            />
          )}
          <IconButton
            size="sm"
            label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            icon={theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            onClick={toggleTheme}
          />
          <IconButton size="sm" label="Settings" icon={<Settings size={15} />} onClick={onOpenSettings} />
          <IconButton
            size="sm"
            tone="danger"
            label="Sign out"
            icon={<LogOut size={15} />}
            className="sidebar__logout"
            onClick={() => void logout()}
          />
        </div>

        {!collapsed && !drawerMode && (
          <div
            className={cx("sidebar__resizer", resizing && "sidebar__resizer--active")}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            aria-valuenow={customWidth ?? DEFAULT_SIDEBAR_WIDTH}
            aria-valuemin={MIN_SIDEBAR_WIDTH}
            aria-valuemax={maxSidebarWidth()}
            tabIndex={0}
            title="Drag to resize · Double-click to reset"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onPointerCancel={handleResizePointerUp}
            onDoubleClick={() => setCustomWidth(null)}
            onKeyDown={handleResizeKeyDown}
          />
        )}
      </aside>
    </>
  );
}
