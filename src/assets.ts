// In the portable build asset paths resolve to embedded object URLs.
declare global {
  interface Window {
    ornamentFiles?: Record<string, string>
  }
}
export function asset(path: string) {
  return window.ornamentFiles?.[path] ?? import.meta.env.BASE_URL + 'assets/' + path
}
