type GeoRequest = Request & { cf?: { country?: string } };

/** Country from Cloudflare's own edge data. Nothing is stored or logged. */
export function onRequestGet(context: { request: GeoRequest }): Response {
  const country = context.request.cf?.country ?? null;
  return Response.json(
    { country },
    { headers: { "cache-control": "private, max-age=86400" } },
  );
}
