import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react";
import { Check, Copy, Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import type { EnvVar } from "../../../shared/types/api";
import { api, errorMessage } from "../../api/client";
import { useConfirm } from "../../context/ConfirmContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { useCopyToClipboard } from "../../utils/useCopyToClipboard";
import { Badge, Button, EmptyState, IconButton, Panel, SkeletonList, TextInput } from "../ui";
import "./EnvVarsTabView.scss";

interface EnvVarsTabViewProps {
  projectId: string;
}

const MAX_VALUE_ROWS = 5;

type EnvValueTextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "rows" | "className">;

/** Textarea that grows with its content and stops at five visible lines. */
function EnvValueTextarea({ value, ...rest }: EnvValueTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const textarea = ref.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    const style = window.getComputedStyle(textarea);
    const lineHeight = Number.parseFloat(style.lineHeight) || 19;
    const padding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom);
    const border = Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.borderBottomWidth);
    const maxHeight = Math.round(lineHeight * MAX_VALUE_ROWS + padding + border);
    const contentHeight = textarea.scrollHeight + border;

    textarea.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    textarea.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
  }, [value]);

  return <textarea ref={ref} className="env-value-textarea" rows={1} value={value} {...rest} />;
}

export function EnvVarsTabView({ projectId }: EnvVarsTabViewProps) {
  const { maskCredentials } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const copy = useCopyToClipboard();

  const [vars, setVars] = useState<EnvVar[]>([]);
  const [loading, setLoading] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());

  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKey, setEditKey] = useState("");
  const [editValue, setEditValue] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadVars = useCallback(async () => {
    setLoading(true);
    try {
      setVars(await api.env.list(projectId));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [projectId, toast]);

  useEffect(() => {
    void loadVars();
  }, [loadVars]);

  const toggleReveal = (id: string) => {
    setRevealedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    const key = newKey.trim();
    if (!key) return;

    setAdding(true);
    try {
      const created = await api.env.create(projectId, { key, value: newValue });
      setVars((current) => [...current, created].sort((a, b) => a.key.localeCompare(b.key)));
      setNewKey("");
      setNewValue("");
      toast.success(`Variable "${created.key}" added`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (item: EnvVar) => {
    setEditingId(item.id);
    setEditKey(item.key);
    setEditValue(item.value);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmedKey = editKey.trim();
    if (!trimmedKey || savingEdit) return;
    setSavingEdit(true);
    try {
      const updated = await api.env.update(projectId, id, { key: trimmedKey, value: editValue });
      setVars((current) => current.map((v) => (v.id === id ? updated : v)).sort((a, b) => a.key.localeCompare(b.key)));
      setEditingId(null);
      toast.success(`Updated "${updated.key}"`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleEditKeyDown = (event: KeyboardEvent<HTMLInputElement>, id: string) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setEditingId(null);
    } else if (event.key === "Enter") {
      event.preventDefault();
      void handleSaveEdit(id);
    }
  };

  const handleEditValueKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>, id: string) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setEditingId(null);
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void handleSaveEdit(id);
    }
  };

  const handleNewValueKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const handleDelete = async (item: EnvVar) => {
    const approved = await confirm({
      title: `Delete ${item.key}?`,
      message: (
        <>
          Variable <code>{item.key}</code> will be removed from this project.
        </>
      ),
      confirmLabel: "Delete variable",
      tone: "danger",
    });
    if (!approved) return;

    try {
      await api.env.remove(projectId, item.id);
      setVars((current) => current.filter((v) => v.id !== item.id));
      toast.success(`Deleted "${item.key}"`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="env-tab">
      <div className="env-tab__container">
        <Panel
          title={
            <>
              Environment Variables
              {!loading && <Badge mono>{vars.length}</Badge>}
            </>
          }
          description={
            <>
              Injected into <code>process.env</code> for every execution of this project.
              {maskCredentials ? " Values are masked by your preference." : ""}
            </>
          }
        >
          <form className="env-create" onSubmit={(event) => void handleAdd(event)}>
            <TextInput
              mono
              placeholder="Key"
              aria-label="Variable key"
              value={newKey}
              onChange={(event) => setNewKey(event.target.value)}
              required
            />
            <EnvValueTextarea
              placeholder="Value"
              aria-label="Variable value"
              value={newValue}
              onChange={(event) => setNewValue(event.target.value)}
              onKeyDown={handleNewValueKeyDown}
            />
            <Button
              type="submit"
              variant="primary"
              icon={<Plus size={14} />}
              loading={adding}
              disabled={!newKey.trim()}
            >
              {adding ? "Adding…" : "Add variable"}
            </Button>
          </form>

          <div className="env-list">
            {loading ? (
              <SkeletonList rows={4} />
            ) : vars.length === 0 ? (
              <EmptyState
                compact
                title="No environment variables"
                description="Add a key and value above to expose secrets or config via process.env."
              />
            ) : (
              vars.map((item) => {
                const isEditing = editingId === item.id;
                const isRevealed = !maskCredentials || revealedIds.has(item.id);

                if (isEditing) {
                  return (
                    <div key={item.id} className="env-row env-row--editing">
                      <TextInput
                        mono
                        value={editKey}
                        onChange={(event) => setEditKey(event.target.value)}
                        onKeyDown={(event) => handleEditKeyDown(event, item.id)}
                        placeholder="Key"
                        aria-label="Edit variable key"
                      />
                      <EnvValueTextarea
                        value={editValue}
                        onChange={(event) => setEditValue(event.target.value)}
                        onKeyDown={(event) => handleEditValueKeyDown(event, item.id)}
                        placeholder="Value"
                        aria-label="Edit variable value"
                        autoFocus
                      />
                      <div className="env-row__actions env-row__actions--visible">
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<Check size={13} />}
                          loading={savingEdit}
                          disabled={!editKey.trim()}
                          onClick={() => void handleSaveEdit(item.id)}
                        >
                          Save
                        </Button>
                        <IconButton
                          size="sm"
                          label="Cancel"
                          icon={<X size={14} />}
                          disabled={savingEdit}
                          onClick={() => setEditingId(null)}
                        />
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={item.id} className="env-row">
                    <div className="env-row__key">
                      <code title={item.key}>{item.key}</code>
                    </div>

                    <div className="env-row__value">
                      {item.value === "" ? (
                        <Badge tone="warning">Empty</Badge>
                      ) : (
                        <code className="env-row__secret" title={isRevealed ? item.value : undefined}>
                          {isRevealed ? item.value : "••••••••••••••••••••"}
                        </code>
                      )}
                    </div>

                    <div className="env-row__actions">
                      {item.value !== "" && (
                        <>
                          {maskCredentials && (
                            <IconButton
                              size="sm"
                              label={isRevealed ? "Hide value" : "Reveal value"}
                              icon={isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                              onClick={() => toggleReveal(item.id)}
                            />
                          )}
                          <IconButton
                            size="sm"
                            label="Copy value"
                            icon={<Copy size={14} />}
                            onClick={() => void copy(item.value, `Copied ${item.key}`)}
                          />
                        </>
                      )}
                      <IconButton
                        size="sm"
                        label="Edit variable"
                        icon={<Pencil size={14} />}
                        onClick={() => startEdit(item)}
                      />
                      <IconButton
                        size="sm"
                        tone="danger"
                        label="Delete variable"
                        icon={<Trash2 size={14} />}
                        onClick={() => void handleDelete(item)}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
