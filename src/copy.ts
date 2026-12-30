interface ClipboardLike {
  writeText?: (text: string) => Promise<void>;
}

interface TextareaLike {
  value: string;
  style: { position: string; opacity: string };
  setAttribute(name: string, value: string): void;
  select(): void;
  remove(): void;
}

interface DocumentLike {
  createElement(tag: string): TextareaLike;
  body: { appendChild(el: TextareaLike): void };
  execCommand?: (command: string) => boolean;
}

interface CopyGlobals {
  navigator?: { clipboard?: ClipboardLike };
  document?: DocumentLike;
}

/** Copies text to the clipboard, falling back to a temporary textarea when the async API is unavailable. */
export async function copyToClipboard(text: string): Promise<boolean> {
  const g = globalThis as unknown as CopyGlobals;
  try {
    if (g.navigator?.clipboard?.writeText) {
      await g.navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  const doc = g.document;
  if (!doc) return false;
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  doc.body.appendChild(area);
  area.select();
  try {
    return typeof doc.execCommand === 'function' && doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
