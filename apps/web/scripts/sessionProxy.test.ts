import { afterEach, expect, it, vi } from "vitest";

import { onRequest } from "../../../functions/api/session/[[path]]";

afterEach(() => vi.unstubAllGlobals());

it("forwards only the session cookie and sign-in credential to the configured API", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    new Response('{"ok":true}', {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": "winkly.session=next; HttpOnly; Path=/api/session",
      },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  const response = await onRequest({
    request: new Request("https://web.example/api/session/start", {
      method: "POST",
      headers: {
        Origin: "https://web.example",
        Authorization: "Bearer token",
        Cookie: "unrelated=secret; winkly.session=previous",
      },
    }),
    env: { CHAT_SESSION_API_ORIGIN: "https://api.example" },
    params: { path: ["start"] },
  });
  const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
  const headers = init.headers as Headers;
  expect(url.href).toBe("https://api.example/api/session/start");
  expect(headers.get("Cookie")).toBe("winkly.session=previous");
  expect(headers.get("Authorization")).toBe("Bearer token");
  expect(init.redirect).toBe("manual");
  expect(response.headers.get("set-cookie")).toContain("winkly.session=next");
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it("refuses unknown paths and invalid upstream configuration", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const request = new Request("https://web.example/api/session/end", {
    method: "POST",
  });
  expect(
    (
      await onRequest({
        request,
        env: { CHAT_SESSION_API_ORIGIN: "https://api.example" },
        params: { path: ["elsewhere"] },
      })
    ).status,
  ).toBe(404);
  const logger = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(
    (
      await onRequest({
        request,
        env: { CHAT_SESSION_API_ORIGIN: "http://api.example" },
        params: { path: ["end"] },
      })
    ).status,
  ).toBe(503);
  expect(fetcher).not.toHaveBeenCalled();
  logger.mockRestore();
});
