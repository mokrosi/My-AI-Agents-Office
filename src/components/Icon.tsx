import type { ReactNode } from 'react';

export type IconName =
  | 'office'
  | 'tasks'
  | 'team'
  | 'providers'
  | 'live'
  | 'routines'
  | 'skills'
  | 'brain'
  | 'projects'
  | 'crown'
  | 'close'
  | 'reset'
  | 'alert'
  | 'check'
  | 'plus'
  | 'play'
  | 'pause'
  | 'trash'
  | 'edit'
  | 'external'
  | 'copy'
  | 'send'
  | 'chevronDown'
  | 'chevronRight'
  | 'folder';

const PATHS: Record<IconName, ReactNode> = {
  office: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </>
  ),
  tasks: (
    <>
      <path d="M4 6.5l1.6 1.6L8.3 5.4" />
      <path d="M11 7h9" />
      <path d="M4 12.5l1.6 1.6 2.7-2.7" />
      <path d="M11 13h9" />
      <path d="M4 18.5l1.6 1.6 2.7-2.7" />
      <path d="M11 19h9" />
    </>
  ),
  team: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.2 19.2a5.8 5.8 0 0 1 11.6 0" />
      <path d="M16 5.2a3 3 0 0 1 0 5.6" />
      <path d="M17.4 13.6a5 5 0 0 1 3.4 4.6" />
    </>
  ),
  providers: (
    <>
      <rect x="3.5" y="7" width="17" height="12" rx="2.4" />
      <path d="M8 7V4.5" />
      <path d="M16 7V4.5" />
      <path d="M8.5 12v2" />
      <path d="M15.5 12v2" />
      <path d="M9.5 16.2h5" />
    </>
  ),
  live: (
    <>
      <path d="M3 12h3.6l2.2-6.5 4 13 2.4-6.5H21" />
    </>
  ),
  routines: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  skills: (
    <>
      <path d="M12 3.5l1.9 4.7 4.7 1.9-4.7 1.9L12 16.7l-1.9-4.7L5.4 10l4.7-1.9L12 3.5Z" />
      <path d="M18.5 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z" />
    </>
  ),
  brain: (
    <>
      <path d="M12 6.2A2.7 2.7 0 0 0 7 6.6 2.6 2.6 0 0 0 4.2 11a3 3 0 0 0 .4 4.8A2.8 2.8 0 0 0 7.4 19 2.8 2.8 0 0 0 12 17.7" />
      <path d="M12 6.2A2.7 2.7 0 0 1 17 6.6 2.6 2.6 0 0 1 19.8 11a3 3 0 0 1-.4 4.8A2.8 2.8 0 0 1 16.6 19 2.8 2.8 0 0 1 12 17.7" />
      <path d="M12 6.2v11.5" />
    </>
  ),
  projects: (
    <>
      <path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h4l2 2.2h6.6a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V7.2Z" />
    </>
  ),
  crown: (
    <>
      <path d="M4 8.5l3.6 3L12 5.5l4.4 6 3.6-3-1.4 9.5H5.4L4 8.5Z" />
      <path d="M5.8 18h12.4" />
    </>
  ),
  close: (
    <>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </>
  ),
  reset: (
    <>
      <path d="M4.5 9.5A8 8 0 1 1 4 14" />
      <path d="M4.5 4.5v5h5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4.2L21 19.4H3L12 4.2Z" />
      <path d="M12 9.6v4.6" />
      <path d="M12 16.8h.01" />
    </>
  ),
  check: (
    <>
      <path d="M5 12.5l4.4 4.4L19 6.8" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  play: (
    <>
      <path d="M8 5.5v13l10.5-6.5L8 5.5Z" />
    </>
  ),
  pause: (
    <>
      <path d="M8.5 5.5v13" />
      <path d="M15.5 5.5v13" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.8h5V7" />
      <path d="M6.6 7l.9 12.2h9l.9-12.2" />
      <path d="M10 11v4.6" />
      <path d="M14 11v4.6" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
      <path d="M13.5 8.5l2 2" />
    </>
  ),
  external: (
    <>
      <path d="M13.5 5H19v5.5" />
      <path d="M19 5l-8 8" />
      <path d="M11 5H6.2A1.7 1.7 0 0 0 4.5 6.7v11.1A1.7 1.7 0 0 0 6.2 19.5h11.1a1.7 1.7 0 0 0 1.7-1.7V13" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8" />
    </>
  ),
  send: (
    <>
      <path d="M20.5 3.5L3.5 10.2l6.7 2.7 2.7 6.7L20.5 3.5Z" />
      <path d="M10.2 12.9l4.9-4.9" />
    </>
  ),
  chevronDown: (
    <>
      <path d="M6 9l6 6 6-6" />
    </>
  ),
  chevronRight: (
    <>
      <path d="M9 6l6 6-6 6" />
    </>
  ),
  folder: (
    <>
      <path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h4l2 2.2h6.6a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V7.2Z" />
    </>
  ),
};

interface Props {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export default function Icon({ name, size = 16, className, strokeWidth = 1.75 }: Props) {
  return (
    <svg
      className={`icon ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
