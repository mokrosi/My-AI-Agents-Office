import { useRef, useState } from 'react';
import type { OfficeConfig, Project } from '../../shared/types.ts';
import { del, post } from '../api.ts';
import ConfirmDialog from './ConfirmDialog.tsx';
import Icon from './Icon.tsx';
import { Alert, AlertDescription } from './reui/alert.tsx';
import { Badge } from './reui/badge.tsx';
import { Button } from './ui/button.tsx';
import { Input } from './ui/input.tsx';

interface Props {
  config: OfficeConfig;
}

export default function ProjectsPanel({ config }: Props) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'name' | 'path' | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Project | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const pathRef = useRef<HTMLInputElement>(null);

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
    setBusy(true);
    setError(null);
    setInvalidField(null);
    try {
      await post('/api/projects', {
        name: name.trim(),
        path: path.trim(),
        ...(defaultBranch.trim() ? { defaultBranch: defaultBranch.trim() } : {}),
      });
      setName('');
      setPath('');
      setDefaultBranch('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    setBusy(true);
    setError(null);
    setInvalidField(null);
    try {
      await del(`/api/projects/${encodeURIComponent(id)}`);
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
              value={defaultBranch}
              onChange={(e) => setDefaultBranch(e.target.value)}
              placeholder="main / master"
              maxLength={160}
              className="font-mono text-base md:text-xs"
            />
          </label>
          <Button type="submit" disabled={busy} className="h-9 gap-2 md:h-8">
            <Icon name="plus" size={14} />
            {busy ? 'Adding…' : 'Add project'}
          </Button>
        </div>
      </form>
      {config.projects.length === 0 && (
        <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No projects yet. Add the first git repository above.</div>
      )}
      <div className="flex flex-col gap-2.5">
        {config.projects.map((p) => (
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
            <Button variant="destructive" size="sm" disabled={busy} onClick={() => setConfirmRemove(p)} className="gap-1.5">
              <Icon name="trash" size={13} />
              Remove
            </Button>
          </div>
        ))}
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
