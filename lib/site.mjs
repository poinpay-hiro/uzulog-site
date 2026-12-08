// 記事・データの読み込みと、全ページ共通の部品
import fs from "node:fs"; import path from "node:path";
export const ROOT = path.resolve(import.meta.dirname, "..");
export const rj = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
export const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]));
export const site = rj("data/site.json"), top = rj("data/top.json"), author = rj("data/author.json");
export const redirects = new Map(rj("data/redirects.json").map((r) => [r.source.replace(/\/$/, ""), r.destination]));
export function readDoc(f) {
  const [, fm, body] = fs.readFileSync(f, "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { file: f, body, ...Object.fromEntries(fm.split("\n").map((l) => { const i = l.indexOf(": "); return [l.slice(0, i), JSON.parse(l.slice(i + 2))]; })) };
}
export const posts = walk(path.join(ROOT, "content/posts")).filter((f) => f.endsWith(".md")).map(readDoc).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
export const byId = new Map(posts.map((p) => [p.id, p]));
const catUrls = rj("data/legacy-urls.json").filter((u) => u.startsWith("/category/"));
// カテゴリの URL は旧サイトのまま。旧名（記事の categories）から見つける
const slug = (n) => n.toLowerCase().replace(/\//g, "");
const oldName = new Map(posts.flatMap((p) => p.categoryIds.map((c, i) => [c, p.categories[i]])));
export const cats = rj("data/categories.json").map((c) => {
  const hit = catUrls.filter((u) => u.split("/").at(-2) === slug(oldName.get(c.id) || "")); if (hit.length !== 1) throw new Error(`カテゴリ ${c.id} の URL が決まらない`);
  return { ...c, url: hit[0], posts: posts.filter((p) => p.categoryIds.includes(c.id)) };
});
const catById = new Map(cats.map((c) => [c.id, c]));
export const catsOf = (p) => p.categoryIds.map((id) => catById.get(id) || (() => { throw new Error(`記事 ${p.id}: 知らないカテゴリ ${id}`); })()).sort((a, b) => a.posts.length - b.posts.length);
export const get = (id) => byId.get(id) || (() => { throw new Error(`記事 ${id} が無い`); })();

export const e = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const text = (h) => h.replace(/<!--[\s\S]*?-->/g, "").replace(/<\/(p|div|h\d|li)>|<br[^>]*>/g, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;| |​/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&hellip;/g, "…").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export const excerpt = (h, n) => { const t = [...text(h)]; return t.length > n ? t.slice(0, n).join("") + "…" : t.join(""); };
export const jdate = (d) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8, 10)}日`;
export const num = (n) => n.toLocaleString("en-US");
const abs = (u) => site.baseUrl + encodeURI(decodeURI(u));
export const thumb = (p) => (fs.existsSync(path.join(ROOT, `public/thumb/${p.id}.jpg`)) ? `/thumb/${p.id}.jpg` : p.cardImage);

// 記事の行（小さい写真＋題名）
export const row = (p, { cat = false, cls = "" } = {}) => `<a class="row ${cls}" href="${p.url}"><img src="${thumb(p)}" alt="" width="120" height="90" loading="lazy"><span><b>${e(p.title)}</b><small>${cat === "date" ? jdate(p.date) : p.date.slice(0, 4) + "年"}${cat ? " ／ " + e(catsOf(p)[0].name) : ""}</small></span></a>`;
export const popular = () => `<section class="rows"><h2>よく読まれている記事</h2>${top.popular.map((id) => row(get(id), { cat: true })).join("\n")}</section>`;

const NAV = `<a href="/#now">書いたもの</a><a href="/#record">これまでの記録</a><a href="/about-author/">書いている人</a>`;
export function page({ url, title, desc, main, image, type = "website", isTop = false, canonical = true }) {
  const t = title ? `${title} - ${site.name}` : `${site.tagline} - ${site.name}`, img = abs(image || "/icon-400.jpg");
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(t)}</title>
<meta name="description" content="${e(desc || site.tagline)}">
${site.indexable && canonical ? "" : '<meta name="robots" content="noindex">\n'}${canonical ? `<link rel="canonical" href="${abs(url)}">\n<meta property="og:url" content="${abs(url)}">\n` : ""}<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${site.name}">
<meta property="og:title" content="${e(title || site.name)}">
<meta property="og:description" content="${e(desc || site.tagline)}">
<meta property="og:image" content="${img}">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<link rel="alternate" type="application/rss+xml" title="${site.name}" href="/feed/">
<link rel="icon" href="/icon-48.png" sizes="48x48">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="stylesheet" href="/assets/site.css">
<link rel="stylesheet" href="/fonts/fonts.css" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="/fonts/fonts.css"></noscript>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${site.adsenseClient}" crossorigin="anonymous"></script>
<script defer src="/_vercel/insights/script.js"></script>
<script defer src="/assets/site.js"></script>
</head>
<body${isTop ? ' class="top"' : ""}>
<header class="site"><div class="wrap">
<a class="logo" href="/"><img src="/icon-180.png" alt="" width="40" height="40"><span>${site.name}</span></a>
<nav class="pc" aria-label="メニュー">${NAV}</nav>
<details class="sp"><summary>メニュー</summary><nav aria-label="メニュー">${NAV}</nav></details>
</div></header>
${main}
<footer class="site"><div class="wrap">
<div><span class="fname">${site.name}</span><span class="sub">${e(site.tagline)}</span></div>
<nav aria-label="フッター">${isTop ? "" : '<a href="/">トップへ</a>'}<a href="/about-blog/">このブログについて</a><a href="/about-author/">書いている人</a><a href="https://www.uzu-group.com/">UZU-GROUPのお店</a><a href="/privacy/">プライバシーポリシー</a></nav>
${site.amazonTag ? `<p class="ad-note">${e(site.amazonNotice)}</p>` : ""}
</div></footer>
</body>
</html>
`;
}
