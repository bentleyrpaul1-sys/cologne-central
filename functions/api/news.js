const FEEDS = [
  "https://news.google.com/rss/search?q=perfume+fragrance+launch+OR+new+cologne+when%3A2d&hl=en-US&gl=US&ceid=US%3Aen",
  "https://news.google.com/rss/search?q=fragrance+industry+perfume+brand+news+when%3A2d&hl=en-US&gl=US&ceid=US%3Aen",
  "https://news.google.com/rss/search?q=discontinued+fragrance+perfume+cologne+when%3A2d&hl=en-US&gl=US&ceid=US%3Aen",
  "https://news.google.com/rss/search?q=celebrity+fragrance+perfume+launch+when%3A2d&hl=en-US&gl=US&ceid=US%3Aen",
  "https://news.google.com/rss/search?q=upcoming+perfume+cologne+fragrance+announcement+when%3A2d&hl=en-US&gl=US&ceid=US%3Aen"
];
const WINDOW_MS = 48 * 60 * 60 * 1000;
const decode = value => String(value || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .trim();
function tag(xml, name) {
  const match = xml.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + name + ">", "i"));
  return match ? decode(match[1]) : "";
}
export async function onRequestGet() {
  const now = Date.now();
  const results = await Promise.allSettled(FEEDS.map(async url => {
    const response = await fetch(url, { headers: { "User-Agent": "CologneCentralNews/1.0" }, cf: { cacheTtl: 900, cacheEverything: true } });
    if (!response.ok) throw new Error("News source returned " + response.status);
    return response.text();
  }));
  const items = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const xml = result.value;
    for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
      const item = match[1];
      const published = Date.parse(tag(item, "pubDate"));
      const title = tag(item, "title");
      const link = tag(item, "link");
      if (!title || !link || !Number.isFinite(published) || now - published > WINDOW_MS || published > now + 5 * 60 * 1000) continue;
      const source = tag(item, "source") || "Google News";
      const text = (title + " " + source).toLowerCase();
      let category = "industry";
      if (/discontinu|withdraw|retir(ed|ing)|no longer available/.test(text)) category = "discontinued";
      else if (/celebrity|singer|actor|actress|influencer|star[- ]backed/.test(text)) category = "celebrity";
      else if (/upcoming|coming soon|preview|teaser|set to launch|will launch|expected to launch/.test(text)) category = "upcoming";
      else if (/launch|new fragrance|new perfume|new cologne|debut|release|introduc/.test(text)) category = "new";
      items.push({ title, link, source, category, publishedAt: new Date(published).toISOString() });
    }
  }
  const unique = [...new Map(items.map(item => [item.title.toLowerCase(), item])).values()]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 24);
  return Response.json({ items: unique, windowHours: 48, checkedAt: new Date(now).toISOString(), sourcesResponded: results.filter(r => r.status === "fulfilled").length }, {
    headers: { "Cache-Control": "public, max-age=900, s-maxage=900", "Access-Control-Allow-Origin": "*" }
  });
}
