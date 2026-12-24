import { proxyEnchor } from "../../src/enchor/proxy";

/** Same-origin stand-in for https://files.enchor.us. Chart bytes are GET /enchor-files/… */
export function onRequest(context: { request: Request }): Promise<Response> {
  return proxyEnchor(context.request, "files");
}
