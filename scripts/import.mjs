// 手元の引っ越し作業フォルダ（既定 ~/uzulog-migration）から、公開してよいものだけを取り込む。
// 取り込むのは: 変換済みの記事・固定ページ / 記事が実際に使う縮小版の画像 / 転送表。原本・raw・書き出しは読まない。
// 画像の縮小に sharp を使うため、SHARP_FROM（sharp の入った package.json）を指定できる。Vercel では動かさない。
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { createRequire } from "node:module";
const M = process.env.UZULOG_MIGRATION || path.join(os.homedir(), "uzulog-migration"), ROOT = path.resolve(import.meta.dirname, "..");
const sharp = createRequire(process.env.SHARP_FROM || path.join(os.homedir(), "coupon-site/package.json"))("sharp");
const rj = (f) => JSON.parse(fs.readFileSync(path.join(M, f), "utf8")), wj = (f, v) => fs.writeFileSync(path.join(ROOT, f), JSON.stringify(v, null, 1) + "\n");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]));
const ICON = "/images/uploads/2021/01/8576792ccb5a876889de9c3c2e35c46e.png";
for (const d of ["content", "public/images", "public/thumb"]) fs.rmSync(path.join(ROOT, d), { recursive: true, force: true });
const put = (f, s) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const use = new Set([ICON]), cards = [];
for (const f of walk(path.join(M, "posts"))) {
  const s = fs.readFileSync(f, "utf8"), id = path.basename(f, ".md"); put("content/posts/" + path.relative(path.join(M, "posts"), f), s);
  for (const [, u] of s.matchAll(/(?:src|href)="(\/images\/[^"]+)"/g)) use.add(u);
  for (const k of ["eyecatch", "cardImage"]) use.add(JSON.parse(s.match(new RegExp(`^${k}: (.*)$`, "m"))[1]));
  cards.push([id, JSON.parse(s.match(/^cardImage: (.*)$/m)[1])]);
}
put("content/pages/about-blog.md", fs.readFileSync(path.join(M, "pages/about-blog.md"), "utf8"));
// 書いている人: オーナー本人の文章（どんなひと？）と SNS だけを残す。古い紹介文・顔写真・古い店の一覧は入れない
const a = fs.readFileSync(path.join(M, "pages/about-author.md"), "utf8"), fm = a.slice(0, a.indexOf("---\n", 4) + 4);
const ep = a.slice(a.indexOf("<h4>どんなひと？"), a.indexOf("<h4>運営店舗一覧")).trim(), sns = a.slice(a.indexOf("<h4>SNS一覧")).trim();
if (!ep.startsWith("<h4>") || !sns.startsWith("<h4>") || /<img/.test(ep + sns)) throw new Error("about-author の形が想定と違う");
put("content/pages/about-author.md", fm + ep + "\n<!-- SNS -->\n" + sns + "\n");
for (const u of use) { const r = decodeURIComponent(u).slice("/images/".length), t = path.join(ROOT, "public/images", r); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(path.join(M, "images/resized", r), t); }
fs.mkdirSync(path.join(ROOT, "public/thumb"), { recursive: true });
const pub = (u) => path.join(ROOT, "public", decodeURIComponent(u));
for (const [id, u] of cards) await sharp(pub(u)).flatten({ background: "#fff" }).resize(360, 270, { fit: "cover" }).jpeg({ quality: 74, mozjpeg: true }).toFile(path.join(ROOT, `public/thumb/${id}.jpg`));
for (const [n, w] of [["icon-400.jpg", 400], ["icon-180.png", 180], ["icon-48.png", 48]]) await sharp(pub(ICON)).flatten({ background: "#f7ed4d" }).resize(w, w, { fit: "cover" }).toFile(path.join(ROOT, "public", n));
wj("data/redirects.json", rj("reports/redirects-proposed.json").map(({ source, destination }) => ({ source, destination })));
// 旧サイトで公開されていた URL（記事・固定ページ・記事のあるカテゴリ）
wj("data/legacy-urls.json", [...rj("raw/posts.json"), ...rj("raw/pages.json"), ...rj("raw/categories.json").filter((c) => c.count)].map((x) => decodeURIComponent(new URL(x.link).pathname)).sort());
console.log({ posts: cards.length, images: use.size, unused: walk(path.join(M, "images/resized")).length - use.size });
