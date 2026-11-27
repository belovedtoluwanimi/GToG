/** Current time. Server components render once per request, so reading the clock there is intentional. */
export function nowMs(): number {
  return Date.now();
}
