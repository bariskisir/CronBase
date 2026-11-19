import type { RunDetail } from "../../../shared/types/api";
import { BottomLogsDrawer } from "../editor/BottomLogsDrawer";
import { CodeEditor } from "../editor/CodeEditor";
import "./CodeTabView.scss";

interface CodeTabViewProps {
  draftCode: string;
  onDraftChange: (code: string) => void;
  onSave: () => void;
  onRun: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  latestRun: RunDetail | null;
  onOpenFullLogs: () => void;
}

export function CodeTabView({
  draftCode,
  onDraftChange,
  onSave,
  onRun,
  drawerOpen,
  onToggleDrawer,
  latestRun,
  onOpenFullLogs,
}: CodeTabViewProps) {
  return (
    <div className="code-tab">
      <div className="code-tab__editor">
        <CodeEditor value={draftCode} onChange={onDraftChange} onSave={onSave} onRun={onRun} />
      </div>

      <BottomLogsDrawer
        open={drawerOpen}
        onToggle={onToggleDrawer}
        latestRun={latestRun}
        onOpenFullLogs={onOpenFullLogs}
      />
    </div>
  );
}
