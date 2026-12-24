import { proxyEnchor } from "../../src/enchor/proxy";

/** Same-origin stand-in for https://api.enchor.us. Search is POST /enchor-api/search. */
export function onRequest(context: { request: Request }): Promise<Response> {
  return proxyEnchor(context.request, "api");
}
