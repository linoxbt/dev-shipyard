// Single source of truth for the docs navigation: the sidebar, the search
// palette, the breadcrumb above each page, and the prev/next links under it.
// The Coding Agent's own page and the CLI's.

import { switchedOff } from "@/lib/features";

export interface DocLink {
  to: string;
  label: string;
  /** One line, shown in search results. */
  description: string;
}

export interface DocGroup {
  group: string;
  items: DocLink[];
}

const ALL_DOCS: DocGroup[] = [
  {
    group: "Coding Agent",
    items: [
      {
        to: "/docs/coding-agent",
        label: "How DevStation works",
        description: "Build an app from a prompt, publish it, and everything in between.",
      },
    ],
  },
  {
    group: "DevStation CLI",
    items: [
      {
        to: "/docs/cli",
        label: "CLI Overview",
        description: "The coding agent in your terminal, and how it works.",
      },
      {
        to: "/docs/cli/install",
        label: "Installation",
        description: "Install with the script, npm or by hand, then check it.",
      },
      {
        to: "/docs/cli/models",
        label: "Models & Providers",
        description: "devstation login, config files, endpoints and precedence.",
      },
      {
        to: "/docs/cli/sessions",
        label: "Sessions & Commands",
        description: "Sessions, one-shot runs, repositories, slash commands, plan mode, skills.",
      },
      {
        to: "/docs/cli/permissions",
        label: "Permissions & Sandbox",
        description: "What it asks before doing, autonomy levels, the container, web tools.",
      },
      {
        to: "/docs/cli/workspace",
        label: "Undo, Memory & MCP",
        description: "Checkpoints, the search index, project memory and MCP servers.",
      },
      {
        to: "/docs/cli/reference",
        label: "CLI Reference",
        description: "Every command, flag and environment variable, and the files it writes.",
      },
      {
        to: "/docs/cli/troubleshooting",
        label: "Troubleshooting",
        description: "devstation doctor, common symptoms, upgrading and uninstalling.",
      },
    ],
  },
];

export const DOC_NAV: DocGroup[] = ALL_DOCS.map((g) => ({
  ...g,
  items: g.items.filter((i) => !switchedOff(i.to)),
})).filter((g) => g.items.length > 0);

// Flat, ordered list for prev/next navigation.
export const DOC_ORDER: DocLink[] = DOC_NAV.flatMap((g) => g.items);

export function docNeighbors(pathname: string): {
  prev?: DocLink;
  next?: DocLink;
} {
  const path = normaliseDocPath(pathname);
  const i = DOC_ORDER.findIndex((d) => d.to === path);
  if (i === -1) return {};
  return {
    prev: i > 0 ? DOC_ORDER[i - 1] : undefined,
    next: i < DOC_ORDER.length - 1 ? DOC_ORDER[i + 1] : undefined,
  };
}

export function docGroupOf(pathname: string): string | undefined {
  const path = normaliseDocPath(pathname);
  return DOC_NAV.find((g) => g.items.some((i) => i.to === path))?.group;
}

/** /docs/cli/ and /docs/cli are the same page. */
export function normaliseDocPath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}
