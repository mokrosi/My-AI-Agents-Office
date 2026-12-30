import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard } from '../src/copy.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('copyToClipboard', () => {
  it('uses the async clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyToClipboard('feat/x')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('feat/x');
  });

  it('reports failure when the clipboard API throws and no DOM exists', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyToClipboard('feat/x')).resolves.toBe(false);
  });

  it('falls back to a temporary textarea when the async clipboard is unavailable', async () => {
    const remove = vi.fn();
    const area = { value: '', style: { position: '', opacity: '' }, setAttribute: vi.fn(), select: vi.fn(), remove };
    const appendChild = vi.fn();
    const execCommand = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', {
      createElement: vi.fn().mockReturnValue(area),
      body: { appendChild },
      execCommand,
    });
    await expect(copyToClipboard('feat/x')).resolves.toBe(true);
    expect(appendChild).toHaveBeenCalledWith(area);
    expect(area.select).toHaveBeenCalled();
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(remove).toHaveBeenCalled();
    expect(area.value).toBe('feat/x');
  });
});
