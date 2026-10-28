// Project selection is part of every request URL, including images and PDFs.
// It is tab-local and cannot redirect another tab's saves.
export const currentProject =
  new URLSearchParams(window.location.search).get("project") || "main";
export function apiURL(path: string): string {
  if (!path.startsWith("/api/")) return path;
  const url = new URL(path, window.location.origin);
  url.searchParams.set("project", currentProject);
  return url.pathname + url.search;
}
export async function request(
  path: string,
  options?: RequestInit,
): Promise<Response> {
  const response = await fetch(apiURL(path), options);
  if (!response.ok)
    throw new Error(
      (await response.text()).trim() || `Request failed (${response.status})`,
    );
  return response;
}
export async function json<T>(path: string, options?: RequestInit): Promise<T> {
  return (await request(path, options)).json() as Promise<T>;
}
export const payload = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
