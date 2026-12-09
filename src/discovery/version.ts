/** Engine version and Git commit, saved with every scan and report so results can be traced to the code. */
export const ENGINE_VERSION = "2026.12.08-visual";

export function engineVersion(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT_SHA ?? "";
  return sha ? `${ENGINE_VERSION} (${sha.slice(0, 12)})` : `${ENGINE_VERSION} (commit unknown)`;
}
