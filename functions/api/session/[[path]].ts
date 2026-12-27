interface SessionProxyContext {
  request: Request;
  env: { CHAT_SESSION_API_ORIGIN?: string };
  params: { path?: string[] | string };
}

export async function onRequest({
  request,
  env,
  params,
}: SessionProxyContext): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "POST")
    return new Response("Method not allowed", { status: 405, headers });
  const path = Array.isArray(params.path) ? params.path.join("/") : params.path;
  if (path !== "start" && path !== "renew" && path !== "end")
    return new Response("Not found", { status: 404, headers });

  let upstream: URL;
  try {
    upstream = new URL(env.CHAT_SESSION_API_ORIGIN ?? "");
    if (
      upstream.protocol !== "https:" ||
      upstream.username ||
      upstream.password ||
      upstream.pathname !== "/" ||
      upstream.search ||
      upstream.hash
    )
      throw new Error("Invalid API origin");
  } catch {
    console.error("CHAT_SESSION_API_ORIGIN must be an HTTPS origin");
    return new Response("Session service unavailable", {
      status: 503,
      headers,
    });
  }
  upstream.pathname = `/api/session/${path}`;
  const forwarded = new Headers();
  const origin = request.headers.get("Origin");
  if (origin) forwarded.set("Origin", origin);
  const authorization = request.headers.get("Authorization");
  if (path === "start" && authorization)
    forwarded.set("Authorization", authorization);
  const sessionCookie = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("winkly.session="));
  if (sessionCookie) forwarded.set("Cookie", sessionCookie);
  try {
    const response = await fetch(upstream, {
      method: "POST",
      headers: forwarded,
      redirect: "manual",
    });
    const outgoing = new Headers(headers);
    const contentType = response.headers.get("Content-Type");
    if (contentType) outgoing.set("Content-Type", contentType);
    const cookie = response.headers.get("Set-Cookie");
    if (cookie) outgoing.set("Set-Cookie", cookie);
    return new Response(response.body, {
      status: response.status,
      headers: outgoing,
    });
  } catch (error) {
    console.error("Session proxy could not reach the API", error);
    return new Response("Session service unavailable", {
      status: 503,
      headers,
    });
  }
}
