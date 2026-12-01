/** Only same-site relative paths are allowed as post-login destinations (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/portal"): string {
  return next && /^\/(?![/\\])[\w\-/?=&.%]*$/.test(next) ? next : fallback;
}
