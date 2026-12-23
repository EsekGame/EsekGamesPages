// Cloudflare Pages Function: proxy dynamic requests to the Render backend.
// Static files are served by Pages directly (unlimited bandwidth).

export async function onRequest(context) {
  const renderOrigin = context.env.RENDER_ORIGIN || "https://esekgames-production.up.railway.app";
  const url = new URL(context.request.url);
  const target = renderOrigin + url.pathname + url.search;
  const init = {
    method: context.request.method,
    headers: context.request.headers,
    body: context.request.body,
    redirect: "manual"
  };
  return fetch(target, init);
}
