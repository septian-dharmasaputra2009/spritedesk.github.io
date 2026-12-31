const UPSTREAM_BASE = process.env.RICHMUSIC_UPSTREAM || "https://richmusic.vercel.app/api/search";
const ALLOWED_FILTERS = new Set(["songs", "videos", "albums", "artists", "playlists"]);

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const rawQ = typeof req.query?.q === "string" ? req.query.q.trim() : "";
  if (!rawQ) {
    res.status(400).json({ error: "Missing query parameter q" });
    return;
  }

  const rawFilter = typeof req.query?.filter === "string" ? req.query.filter.trim().toLowerCase() : "";
  const params = new URLSearchParams({ q: rawQ });
  if (rawFilter && ALLOWED_FILTERS.has(rawFilter)) {
    params.set("filter", rawFilter);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const upstreamUrl = `${UPSTREAM_BASE}?${params.toString()}`;
    const upstreamRes = await fetch(upstreamUrl, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });

    const text = await upstreamRes.text();
    res.status(upstreamRes.status);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
    res.send(text);
  } catch (err) {
    const isTimeout = err?.name === "AbortError";
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? "Upstream timeout" : "Upstream request failed"
    });
  } finally {
    clearTimeout(timeout);
  }
}
