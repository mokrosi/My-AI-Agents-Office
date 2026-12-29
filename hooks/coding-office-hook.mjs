#!/usr/bin/env node
// Coding Agents Office — Claude Code hook relay.
// Reads one Claude Code hook payload on stdin and POSTs it to the office server.
// Always exits 0 silently so the office being down never blocks Claude Code.
import process from 'node:process';

if (process.env.CO_OFFICE_RUN === '1') process.exit(0);

const url = process.env.CODING_OFFICE_URL || 'http://127.0.0.1:4520/api/hooks/event';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  raw += chunk;
  if (raw.length > 20_000_000) raw = raw.slice(0, 20_000_000);
});
process.stdin.on('end', async () => {
  try {
    const payload = JSON.parse(raw || '{}');
    if (payload && typeof payload === 'object') {
      // The office never shows tool output, and large values would be rejected by the server.
      delete payload.tool_response;
      if (JSON.stringify(payload.tool_input ?? '').length > 20_000) delete payload.tool_input;
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(800),
      }).catch(() => {});
    }
  } catch {
    /* ignore malformed payloads */
  }
  process.exit(0);
});
setTimeout(() => process.exit(0), 1500).unref();
