import { useEffect, useMemo, useState } from "react";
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

  const filteredProjects = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return projects;
    return projects.filter((project) => project.name.toLowerCase().includes(query));
  }, [projects, filter]);

  useEffect(() => {
    if (!drawerMode || !mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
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
        className={cx(
          "sidebar",
          collapsed && "sidebar--collapsed",
          drawerMode && "sidebar--drawer",
          drawerMode && mobileOpen && "sidebar--drawer-open",
        )}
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
      </aside>
    </>
  );
}
