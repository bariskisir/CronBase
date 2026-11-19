import { useCallback, useEffect, useState } from "react";
import { History, RotateCcw, Trash2 } from "lucide-react";
import type { ProjectDetail, ProjectVersionDetail, ProjectVersionSummary } from "../../../shared/types/api";
import { api, errorMessage } from "../../api/client";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";
import { cx } from "../../utils/cx";
import { formatBytes, formatDateTime, formatRelativeTime } from "../../utils/format";
import { Badge, Button, EmptyState, IconButton, Modal, PaginationBar, SkeletonList, SplitPane } from "../ui";
import { CodeEditor } from "./CodeEditor";
import "./VersionHistoryModal.scss";

interface VersionHistoryModalProps {
  projectId: string;
  currentVersion: number;
  open: boolean;
  onClose: () => void;
  onRestored: (version: number, code: string) => void;
  onProjectUpdated: (updated: ProjectDetail) => void;
}

const VERSIONS_PAGE_SIZE = 30;

export function VersionHistoryModal({
  projectId,
  currentVersion,
  open,
  onClose,
  onRestored,
  onProjectUpdated,
}: VersionHistoryModalProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [versions, setVersions] = useState<ProjectVersionSummary[]>([]);
  const [versionsTotal, setVersionsTotal] = useState(0);
  const [versionsOffset, setVersionsOffset] = useState(0);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [detail, setDetail] = useState<ProjectVersionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const [deletingVersion, setDeletingVersion] = useState<number | null>(null);

  const loadVersions = useCallback(
    async (offset: number) => {
      setLoading(true);
      try {
        const page = await api.projects.listVersions(projectId, { limit: VERSIONS_PAGE_SIZE, offset });
        setVersions(page.items);
        setVersionsTotal(page.total);
        setSelectedVersion((current) => {
          if (current !== null && page.items.some((v) => v.version === current)) return current;
          return page.items[0]?.version ?? null;
        });
      } catch (error) {
        toast.error(errorMessage(error));
      } finally {
        setLoading(false);
      }
    },
    [projectId, toast],
  );

  useEffect(() => {
    if (!open) return;
    setVersionsOffset(0);
    setSelectedVersion(null);
  }, [open, projectId]);

  useEffect(() => {
    if (!open) return;
    void loadVersions(versionsOffset);
  }, [open, versionsOffset, loadVersions]);

  useEffect(() => {
    if (!open || selectedVersion === null) {
      setDetail(null);
      return;
    }
    api.projects
      .getVersion(projectId, selectedVersion)
      .then(setDetail)
      .catch((error) => toast.error(errorMessage(error)));
  }, [open, projectId, selectedVersion, toast]);

  const handleRestore = async () => {
    if (!detail) return;
    setRestoring(true);
    try {
      const result = await api.projects.restoreVersion(projectId, detail.version);
      toast.success(
        result.created
          ? `Restored v${detail.version} as v${result.version}`
          : `v${detail.version} is already identical to current code`,
      );
      onRestored(result.version, detail.code);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRestoring(false);
    }
  };

  const handleDeleteVersion = async (version: number) => {
    if (versionsTotal <= 1) return;
    const approved = await confirm({
      title: `Delete v${version}?`,
      message: (
        <>
          Snapshot <code>v{version}</code> will be permanently removed from version history.
        </>
      ),
      confirmLabel: `Delete v${version}`,
      tone: "danger",
    });
    if (!approved) return;

    setDeletingVersion(version);
    try {
      const updatedProject = await api.projects.deleteVersion(projectId, version);
      if (updatedProject.currentVersion !== currentVersion) {
        onRestored(updatedProject.currentVersion, updatedProject.code);
      }
      onProjectUpdated(updatedProject);
      toast.success(`Deleted v${version}`);
      const nextOffset =
        versions.length === 1 && versionsOffset > 0 ? Math.max(0, versionsOffset - VERSIONS_PAGE_SIZE) : versionsOffset;
      if (nextOffset !== versionsOffset) {
        setVersionsOffset(nextOffset);
      } else {
        await loadVersions(versionsOffset);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeletingVersion(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="xl" flush title="Version History" icon={<History size={15} />}>
      <SplitPane
        className="version-history"
        sideWidth={280}
        stackedSideHeight={200}
        sideLabel="Saved versions"
        sideTitle={
          <>
            Versions <span>{versionsTotal}</span>
          </>
        }
        side={
          loading ? (
            <SkeletonList rows={6} twoLine />
          ) : versions.length === 0 ? (
            <EmptyState compact description="No versions saved yet" />
          ) : (
            versions.map((item) => {
              const isCurrent = item.version === currentVersion;
              const isSelected = item.version === selectedVersion;
              return (
                <div key={item.version} className={cx("version-row", isSelected && "version-row--active")}>
                  <button
                    type="button"
                    className="version-row__select"
                    onClick={() => setSelectedVersion(item.version)}
                    aria-current={isSelected ? "true" : undefined}
                  >
                    <span className="version-row__head">
                      <span className="version-row__tag">v{item.version}</span>
                      {isCurrent && <Badge tone="accent">Current</Badge>}
                      <span className="version-row__size">{formatBytes(item.size)}</span>
                    </span>
                    <span className="version-row__time" title={formatDateTime(item.createdAt)}>
                      {formatRelativeTime(item.createdAt)} · {formatDateTime(item.createdAt)}
                    </span>
                  </button>

                  {versionsTotal > 1 && (
                    <IconButton
                      size="xs"
                      tone="danger"
                      className="version-row__delete"
                      label={`Delete v${item.version}`}
                      icon={<Trash2 size={13} />}
                      disabled={deletingVersion === item.version}
                      onClick={() => void handleDeleteVersion(item.version)}
                    />
                  )}
                </div>
              );
            })
          )
        }
        sideFooter={
          versionsTotal > VERSIONS_PAGE_SIZE ? (
            <PaginationBar
              offset={versionsOffset}
              count={versions.length}
              total={versionsTotal}
              pageSize={VERSIONS_PAGE_SIZE}
              disabled={loading}
              onOffsetChange={setVersionsOffset}
            />
          ) : undefined
        }
      >
        {detail ? (
          <>
            <header className="version-history__toolbar">
              <div className="version-history__toolbar-meta">
                <strong>v{detail.version}</strong>
                <span>Saved {formatDateTime(detail.createdAt)}</span>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<RotateCcw size={13} />}
                loading={restoring}
                disabled={detail.version === currentVersion}
                onClick={() => void handleRestore()}
              >
                {restoring ? "Restoring…" : `Restore v${detail.version}`}
              </Button>
            </header>
            <div className="version-history__editor">
              <CodeEditor value={detail.code} onChange={() => undefined} readOnly />
            </div>
          </>
        ) : (
          <EmptyState compact description="Select a version to preview its source code" />
        )}
      </SplitPane>
    </Modal>
  );
}
