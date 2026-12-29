## Context

The scene is procedural Three.js.

## Decisions

- The video wall is a canvas texture redrawn only when a number changes.
- Pod positions are unchanged, so picking and labels behave as before.

## Risks / Trade-offs

- Video wall text is small at phone widths; the same numbers are in the page chrome.
