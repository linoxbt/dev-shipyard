// Where DevStation's source code lives, as "owner/name". Read from one public
// build setting so moving the repository (to the QIBlockchain organisation at
// handover) is an environment change, not a code change. Not a secret.

const DEFAULT_SOURCE_REPO = "devstationlabs/dev-shipyard";

/** The setting if it is a plain "owner/name", otherwise the default. */
export function sourceRepo(value: unknown = import.meta.env?.VITE_SOURCE_REPO): string {
  const repo = String(value ?? "").trim();
  return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo) ? repo : DEFAULT_SOURCE_REPO;
}

export const SOURCE_REPO = sourceRepo();
export const SOURCE_REPO_URL = `https://github.com/${SOURCE_REPO}`;
