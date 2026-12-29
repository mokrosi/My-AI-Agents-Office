import { describe, expect, it } from 'vitest';
import { LiveTracker, mapHookEvent } from '../server/live.ts';

describe('mapHookEvent', () => {
  it('ignores payloads without an event or session id', () => {
    expect(mapHookEvent({})).toBeNull();
    expect(mapHookEvent({ hook_event_name: 'Stop' })).toBeNull();
    expect(mapHookEvent({ session_id: 's1' })).toBeNull();
  });

  it('maps the lifecycle events', () => {
    const base = { session_id: 's1', cwd: '/work/my-app' };
    expect(mapHookEvent({ ...base, hook_event_name: 'SessionStart', model: 'opus' })).toMatchObject({ status: 'idle', project: 'my-app', model: 'opus', provider: 'claude', started: true });
    expect(mapHookEvent({ ...base, hook_event_name: 'UserPromptSubmit', prompt: 'fix the test' })).toMatchObject({ status: 'working', lastPrompt: 'fix the test' });
    expect(mapHookEvent({ ...base, hook_event_name: 'PreToolUse', tool_name: 'Edit' })).toMatchObject({ status: 'working', currentTool: 'Edit' });
    expect(mapHookEvent({ ...base, hook_event_name: 'PostToolUse', tool_name: 'Edit' })).toMatchObject({ status: 'working', toolUse: { name: 'Edit', ok: true } });
    expect(mapHookEvent({ ...base, hook_event_name: 'PostToolUseFailure', tool_name: 'Bash' })).toMatchObject({ toolUse: { name: 'Bash', ok: false } });
    expect(mapHookEvent({ ...base, hook_event_name: 'Stop' })).toMatchObject({ status: 'idle' });
    expect(mapHookEvent({ ...base, hook_event_name: 'Notification', message: 'needs permission' })).toMatchObject({ status: 'waiting' });
    expect(mapHookEvent({ ...base, hook_event_name: 'SessionEnd' })).toMatchObject({ status: 'ended' });
    expect(mapHookEvent({ ...base, hook_event_name: 'SomeUnknownEvent' })).toBeNull();
  });
});

describe('LiveTracker', () => {
  it('tracks a session from start to tool use to stop', () => {
    let t = 1000;
    const live = new LiveTracker(() => t);
    t = 1000;
    live.apply({ hook_event_name: 'SessionStart', session_id: 's1', cwd: '/repo/app' });
    live.apply({ hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: '/repo/app', prompt: 'add tests' });
    live.apply({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Write' });
    let [s] = live.list();
    expect(s!.status).toBe('working');
    expect(s!.currentTool).toBe('Write');
    expect(s!.lastPrompt).toBe('add tests');

    t = 2000;
    live.apply({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Write' });
    live.apply({ hook_event_name: 'Stop', session_id: 's1' });
    [s] = live.list();
    expect(s!.status).toBe('idle');
    expect(s!.currentTool).toBeUndefined();
    expect(s!.toolsUsed).toEqual([{ name: 'Write', ok: true, at: 2000 }]);
  });

  it('keeps the original start time and moves an office session to ended', () => {
    let t = 100;
    const live = new LiveTracker(() => t);
    live.trackOfficeSession('o1', 'app', '/repo/app', 'sonnet');
    t = 200;
    live.apply({ hook_event_name: 'PreToolUse', session_id: 'o1', tool_name: 'Read' });
    let s = live.list().find((x) => x.sessionId === 'o1')!;
    expect(s.startedAt).toBe(100);
    expect(s.updatedAt).toBe(200);
    expect(s.source).toBe('office');
    live.finishOfficeSession('o1');
    s = live.list().find((x) => x.sessionId === 'o1')!;
    expect(s.status).toBe('ended');
  });

  it('records the provider and model of office-launched runs', () => {
    const live = new LiveTracker(() => 100);
    live.trackOfficeSession('o2', 'app', '/repo/app', 'gpt-5.3-codex', 'codex');
    const s = live.list().find((x) => x.sessionId === 'o2')!;
    expect(s).toMatchObject({ source: 'office', provider: 'codex', model: 'gpt-5.3-codex', status: 'working' });
  });

  it('ignores events for a session that already ended', () => {
    const live = new LiveTracker(() => 1000);
    live.apply({ hook_event_name: 'SessionStart', session_id: 's1', cwd: '/repo/app' });
    live.apply({ hook_event_name: 'SessionEnd', session_id: 's1' });
    expect(live.apply({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Read' })).toBe(false);
    expect(live.list()[0]!.status).toBe('ended');
  });

  it('caps the tool history', () => {
    const live = new LiveTracker(() => 1000);
    live.apply({ hook_event_name: 'SessionStart', session_id: 's1', cwd: '/r' });
    for (let i = 0; i < 60; i++) live.apply({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: `T${i}` });
    const s = live.list()[0]!;
    expect(s.toolsUsed).toHaveLength(40);
    expect(s.toolsUsed.at(-1)!.name).toBe('T59');
  });
});
