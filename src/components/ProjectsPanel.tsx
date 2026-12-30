import { useEffect, useRef, useState } from 'react';
import type { OfficeConfig, Project } from '../../shared/types.ts';
import { normalizeDefaultBranch } from '../../shared/project.ts';
import { del, patch, post } from '../api.ts';
import ConfirmDialog from './ConfirmDialog.tsx';
import Icon from './Icon.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';

interface Props {
  config: OfficeConfig;
}

type Field = 'name' | 'path' | 'defaultBranch';

function fieldFromServerError(message: string): Field | null {
  const lower = message.toLowerCase();
  if (lower.includes('default branch')) return 'defaultBranch';
  if (lower.includes('folder') || lower.includes('repository') || lower.includes('path')) return 'path';
  if (lower.includes('project name') || lower.includes('project id')) return 'name';
  return null;
}

export default function ProjectsPanel({ config }: Props) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<Field | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Project | null>(null);

  const [editing, setEditing] = useState<Project | null>(null);
  const [editName, setEditName] = useState('');
  const [editPath, setEditPath] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editInvalid, setEditInvalid] = useState<Field | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const pathRef = useRef<HTMLInputElement>(null);
  const branchRef = useRef<HTMLInputElement>(null);
  const editNameRef = useRef<HTMLInputElement>(null);
  const editPathRef = useRef<HTMLInputElement>(null);
  const editBranchRef = useRef<HTMLInputElement>(null);

  const focusField = (field: Field, edit: boolean): void => {
    const ref = edit
      ? field === 'name'
        ? editNameRef
        : field === 'path'
          ? editPathRef
          : editBranchRef
      : field === 'name'
        ? nameRef
        : field === 'path'
          ? pathRef
          : branchRef;
    ref.current?.focus();
  };

  useEffect(() => {
    if (editing) editNameRef.current?.focus({ preventScroll: true });
    // Focus once when an edit starts, not every time the project list updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  useEffect(() => {
    if (editing && !config.projects.some((p) => p.id === editing.id)) setEditing(null);
  }, [config.projects, editing]);

  const startEdit = (project: Project): void => {
    setError(null);
    setInvalidField(null);
    setEditing(project);
    setEditName(project.name);
    setEditPath(project.path);
    setEditBranch(project.defaultBranch ?? '');
    setEditError(null);
    setEditInvalid(null);
  };

  const cancelEdit = (): void => {
    setEditing(null);
    setEditError(null);
    setEditInvalid(null);
  };

  const add = async (): Promise<void> => {
    if (busy) return;
    if (!name.trim()) {
      setError('Enter a short project name.');
      setInvalidField('name');
      nameRef.current?.focus();
      return;
    }
    if (!path.trim()) {
      setError('Enter an absolute or office-relative git repository path.');
      setInvalidField('path');
      pathRef.current?.focus();
      return;
    }
    const branch = normalizeDefaultBranch(defaultBranch);
    if (!branch.ok) {
      setError(branch.error);
      setInvalidField('defaultBranch');
      branchRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    setInvalidField(null);
    try {
      await post('/api/projects', {
        name: name.trim(),
        path: path.trim(),
        ...(branch.value ? { defaultBranch: branch.value } : {}),
      });
      setName('');
      setPath('');
      setDefaultBranch('');
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      const field = fieldFromServerError(message);
      setInvalidField(field);
      if (field) focusField(field, false);
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (): Promise<void> => {
    if (!editing || editBusy) return;
    if (!editName.trim()) {
      setEditError('Enter a short project name.');
      setEditInvalid('name');
      editNameRef.current?.focus();
      return;
    }
    if (!editPath.trim()) {
      setEditError('Enter an absolute or office-relative git repository path.');
      setEditInvalid('path');
      editPathRef.current?.focus();
      return;
    }
    const branch = normalizeDefaultBranch(editBranch);
    if (!branch.ok) {
      setEditError(branch.error);
      setEditInvalid('defaultBranch');
      editBranchRef.current?.focus();
      return;
    }
    setEditBusy(true);
    setEditError(null);
    setEditInvalid(null);
    try {
      await patch(`/api/projects/${encodeURIComponent(editing.id)}`, {
        name: editName.trim(),
        path: editPath.trim(),
        defaultBranch: branch.value ?? '',
      });
      setEditing(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setEditError(message);
      const field = fieldFromServerError(message);
      setEditInvalid(field);
      if (field) focusField(field, true);
    } finally {
      setEditBusy(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    setBusy(true);
    setError(null);
    setInvalidField(null);
    try {
      await del(`/api/projects/${encodeURIComponent(id)}`);
      if (editing?.id === id) cancelEdit();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <Alert variant="destructive" id="projects-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
        noValidate
        className="rounded-xl border border-border bg-card p-3.5"
      >
        <div className="grid gap-2.5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_auto] md:items-end">
          <label className="flex flex-col gap-1">
            <span className="field-label">Name</span>
            <Input
              ref={nameRef}
              placeholder="my-app"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (invalidField === 'name' && e.target.value.trim()) {
                  setInvalidField(null);
                  setError(null);
                }
              }}
              aria-invalid={invalidField === 'name'}
              aria-describedby={invalidField === 'name' && error ? 'projects-error' : undefined}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="field-label">Repository path</span>
            <Input
              ref={pathRef}
              placeholder="/path/to/repo"
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                if (invalidField === 'path' && e.target.value.trim()) {
                  setInvalidField(null);
                  setError(null);
                }
              }}
              aria-invalid={invalidField === 'path'}
              aria-describedby={invalidField === 'path' && error ? 'projects-error' : undefined}
              className="font-mono text-base md:text-xs"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="field-label">Default branch (optional)</span>
            <Input
              ref={branchRef}
              value={defaultBranch}
              onChange={(e) => {
                setDefaultBranch(e.target.value);
                if (invalidField === 'defaultBranch') {
                  setInvalidField(null);
                  setError(null);
                }
              }}
              placeholder="main / master"
              maxLength={160}
              aria-invalid={invalidField === 'defaultBranch'}
              aria-describedby={invalidField === 'defaultBranch' && error ? 'projects-error' : undefined}
              className="font-mono text-base md:text-xs"
            />
          </label>
          <Button type="submit" disabled={busy || editBusy} className="h-9 gap-2 md:h-8">
            <Icon name="plus" size={14} />
            {busy ? 'Adding…' : 'Add project'}
          </Button>
        </div>
      </form>
      {config.projects.length === 0 && (
        <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No projects yet. Add the first git repository above.</div>
      )}
      <div className="flex flex-col gap-2.5">
        {config.projects.map((p) =>
          editing?.id === p.id ? (
            <form
              key={p.id}
              onSubmit={(e) => {
                e.preventDefault();
                void saveEdit();
              }}
              noValidate
              aria-label={`Edit ${p.name}`}
              className="rounded-xl border border-primary/40 bg-card p-3.5"
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[0.88rem] font-semibold text-foreground">Edit project</h2>
                <span className="chip">id: {p.id}</span>
              </div>
              {editError && (
                <Alert variant="destructive" id="project-edit-error" className="mb-2.5">
                  <AlertDescription>{editError}</AlertDescription>
                </Alert>
              )}
              <div className="grid gap-2.5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_auto] md:items-end">
                <label className="flex flex-col gap-1">
                  <span className="field-label">Name</span>
                  <Input
                    ref={editNameRef}
                    value={editName}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      if (editInvalid === 'name' && e.target.value.trim()) {
                        setEditInvalid(null);
                        setEditError(null);
                      }
                    }}
                    maxLength={80}
                    aria-invalid={editInvalid === 'name'}
                    aria-describedby={editInvalid === 'name' && editError ? 'project-edit-error' : undefined}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="field-label">Repository path</span>
                  <Input
                    ref={editPathRef}
                    value={editPath}
                    onChange={(e) => {
                      setEditPath(e.target.value);
                      if (editInvalid === 'path' && e.target.value.trim()) {
                        setEditInvalid(null);
                        setEditError(null);
                      }
                    }}
                    aria-invalid={editInvalid === 'path'}
                    aria-describedby={editInvalid === 'path' && editError ? 'project-edit-error' : undefined}
                    className="font-mono text-base md:text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="field-label">Default branch (optional)</span>
                  <Input
                    ref={editBranchRef}
                    value={editBranch}
                    onChange={(e) => {
                      setEditBranch(e.target.value);
                      if (editInvalid === 'defaultBranch') {
                        setEditInvalid(null);
                        setEditError(null);
                      }
                    }}
                    placeholder="main / master"
                    maxLength={160}
                    aria-invalid={editInvalid === 'defaultBranch'}
                    aria-describedby={editInvalid === 'defaultBranch' && editError ? 'project-edit-error' : undefined}
                    className="font-mono text-base md:text-xs"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button type="submit" disabled={editBusy} className="h-9 gap-1.5 md:h-8">
                    <Icon name="check" size={13} />
                    {editBusy ? 'Saving…' : 'Save changes'}
                  </Button>
                  <Button type="button" variant="outline" disabled={editBusy} onClick={cancelEdit} className="h-9 md:h-8">
                    Cancel
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Changes keep the project id so tasks and routines keep pointing at it.</p>
            </form>
          ) : (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 grid size-9 flex-none place-items-center rounded-lg border border-border bg-background text-muted-foreground">
                  <Icon name="folder" size={16} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[0.85rem] font-medium text-foreground">{p.name}</strong>
                    <span className="chip">id: {p.id}</span>
                    {p.defaultBranch && (
                      <span className="chip" title="Tasks treat this branch as the repository default">
                        default branch: {p.defaultBranch}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-mono text-xs break-all text-muted-foreground">{p.path}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || editBusy || editing !== null}
                  onClick={() => startEdit(p)}
                  className="gap-1.5"
                  aria-label={`Edit ${p.name}`}
                >
                  <Icon name="edit" size={13} />
                  Edit
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busy || editBusy || editing !== null}
                  onClick={() => setConfirmRemove(p)}
                  className="gap-1.5"
                >
                  <Icon name="trash" size={13} />
                  Remove
                </Button>
              </div>
            </div>
          ),
        )}
      </div>

      <ConfirmDialog
        open={confirmRemove !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmRemove(null);
        }}
        title={confirmRemove ? `Remove “${confirmRemove.name}”?` : ''}
        description={
          confirmRemove
            ? `Tasks will no longer be able to run in ${confirmRemove.path}. This updates office.config.local.json and cannot be undone.`
            : ''
        }
        confirmLabel="Remove project"
        cancelLabel="Keep project"
        destructive
        busy={busy}
        onConfirm={() => {
          if (!confirmRemove) return;
          const project = confirmRemove;
          setConfirmRemove(null);
          void remove(project.id);
        }}
      />
      <div className="rounded-xl border border-dashed border-border px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
        Agents run with <code className="rounded bg-muted px-1 py-0.5 text-xs">cwd</code> set to the chosen project using each seat’s local CLI (Claude Code allowlist, Codex workspace-write sandbox, or print-mode edits without push/PR/merge permissions). Push and pull requests happen only after you approve them.
      </div>
    </div>
  );
}
