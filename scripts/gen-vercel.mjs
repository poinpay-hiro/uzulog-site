// vercel.json を作る。転送表や記事が変わったら `node scripts/gen-vercel.mjs` で作り直す（verify が最新かを見る）
import fs from "node:fs"; import path from "node:path"; import { ROOT, rj, site, posts, cats, readDoc } from "../lib/site.mjs";
const to = (source, destination, x = {}) => ({ source, ...x, destination, permanent: true });
const docs = [...posts, ...["about-blog", "about-author"].map((n) => readDoc(path.join(ROOT, `content/pages/${n}.md`)))];
const both = (s, d) => [to(s + "/", d), to(s, d)];
// 日本語の URL は、文字のまま・%E3（大文字）・%e3（小文字）のどれで来ても当たるようにする
const forms = (u) => [...new Set([u, encodeURI(u), encodeURI(u).replace(/%\w\w/g, (x) => x.toLowerCase())])].join("|");
// 追加の転送（2026-12-08・ops id=63）。verify が行き先の実在を見る
export const extra = [
  // 旧画像: 例外 → livedoor 時代の小さい画像（-s）→ サイズ違い（-幅x高さ）→ 同じ名前
  ...rj("data/image-redirects.json").map((r) => to(r.source, r.destination)),
  to("/wp-content/uploads/:y(\\d{4})/sanagiboy/:p(.+)-s.:x(\\w+)", "/images/livedoor.blogimg.jp/sanagiboy/:p.:x"),
  to("/wp-content/uploads/:p(.+)-:w(\\d+)x:h(\\d+).:x(\\w+)", "/images/uploads/:p.:x"),
  to("/wp-content/:d(uploads|plugins/speech-bubble)/:p(.+)", "/images/:d/:p"),
  // 年のページ番号・月別・日別の一覧 → 年の入口。2000年は記事が1本だけなので記事へ
  ...both("/:y(201[5-9]|202[01])/:r(\\d{2}(?:/\\d{2})?(?:/page/\\d+)?|page/\\d+)", "/:y/"),
  // 2022年以降（新しく足した記事の年）も同じ。記事の年から自動で作る（2026-12-09・ops id=67）
  ...((ys) => (ys.length ? both(`/:y(${ys.join("|")})/:r(\\d{2}(?:/\\d{2})?(?:/page/\\d+)?|page/\\d+)`, "/:y/") : []))([...new Set(posts.map((p) => p.date.slice(0, 4)))].filter((y) => y > "2021").sort()),
  ...both("/2000", "/2000/01/01/7942/"), ...both("/2000/:r(\\d{2}(?:/\\d{2})?)", "/2000/01/01/7942/"),
  // カテゴリのページ番号のうち、新サイトに無いもの → カテゴリの1ページ目
  ...cats.flatMap((c) => { const n = Math.ceil(c.posts.length / site.perPage), ok = Array.from({ length: n - 1 }, (_, i) => i + 2).join("|"); return both(`/category/:c(${forms(c.url.slice(10, -1))})/page/:n(${ok ? `(?!(?:${ok})(?:/|$))` : ""}\\d+)`, encodeURI(c.url)); }),
];
export const config = {
  $schema: "https://openapi.vercel.sh/vercel.json", framework: null, buildCommand: "node build.mjs", outputDirectory: "dist", trailingSlash: true,
  redirects: [
    // 旧 URL の転送表（末尾の / の有無、どちらで来ても1回で着くように両方）
    ...rj("data/redirects.json").flatMap((r) => { const s = r.source.replace(/\/$/, ""); return [to(s + "/", r.destination), to(s, r.destination)]; }),
    // /?p=<ID>・/?page_id=<ID>
    ...docs.map((d) => to("/", d.url, { has: [{ type: "query", key: d.type === "page" || !d.categoryIds ? "page_id" : "p", value: String(d.id) }] })),
    // 添付ページ → 記事
    to("/:y(\\d{4})/:m(\\d{2})/:d(\\d{2})/:id(\\d+)/:rest([^/]+)/", "/:y/:m/:d/:id/"),
    ...extra,
  ],
  rewrites: [{ source: "/feed/", destination: "/feed.xml" }],
  headers: [
    { source: "/:dir(images|thumb|fonts|videos)/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    { source: "/feed/", headers: [{ key: "Content-Type", value: "application/rss+xml; charset=utf-8" }] },
  ],
};
export const json = JSON.stringify(config, null, 1) + "\n";
if (process.argv[1] === import.meta.filename) { fs.writeFileSync(path.join(ROOT, "vercel.json"), json); console.log("redirects", config.redirects.length); }
