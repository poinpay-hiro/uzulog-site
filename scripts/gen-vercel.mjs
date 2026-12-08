// vercel.json を作る。転送表や記事が変わったら `node scripts/gen-vercel.mjs` で作り直す（verify が最新かを見る）
import fs from "node:fs"; import path from "node:path"; import { ROOT, rj, posts, readDoc } from "../lib/site.mjs";
const to = (source, destination, x = {}) => ({ source, ...x, destination, permanent: true });
const docs = [...posts, ...["about-blog", "about-author"].map((n) => readDoc(path.join(ROOT, `content/pages/${n}.md`)))];
export const config = {
  $schema: "https://openapi.vercel.sh/vercel.json", framework: null, buildCommand: "node build.mjs", outputDirectory: "dist", trailingSlash: true,
  redirects: [
    // 旧 URL の転送表（末尾の / の有無、どちらで来ても1回で着くように両方）
    ...rj("data/redirects.json").flatMap((r) => { const s = r.source.replace(/\/$/, ""); return [to(s + "/", r.destination), to(s, r.destination)]; }),
    // /?p=<ID>・/?page_id=<ID>
    ...docs.map((d) => to("/", d.url, { has: [{ type: "query", key: d.type === "page" || !d.categoryIds ? "page_id" : "p", value: String(d.id) }] })),
    // 添付ページ → 記事
    to("/:y(\\d{4})/:m(\\d{2})/:d(\\d{2})/:id(\\d+)/:rest([^/]+)/", "/:y/:m/:d/:id/"),
  ],
  rewrites: [{ source: "/feed/", destination: "/feed.xml" }],
  headers: [
    { source: "/:dir(images|thumb|fonts|videos)/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    { source: "/feed/", headers: [{ key: "Content-Type", value: "application/rss+xml; charset=utf-8" }] },
  ],
};
export const json = JSON.stringify(config, null, 1) + "\n";
if (process.argv[1] === import.meta.filename) { fs.writeFileSync(path.join(ROOT, "vercel.json"), json); console.log("redirects", config.redirects.length); }
