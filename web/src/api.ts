export async function request(
  path: string,
  options?: RequestInit,
): Promise<Response> {
  const response = await fetch(path, options);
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
