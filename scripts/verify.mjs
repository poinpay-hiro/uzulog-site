// 検品。1つでも FAIL なら終了コード1。WARN は push を止めないが報告に書く。弱める変更は事前承認必須（CLAUDE.md §2）
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { execFileSync } from "node:child_process";
import { ROOT, rj, walk, site, top, posts, cats, catsOf, get, readDoc } from "../lib/site.mjs"; import { plain } from "../lib/decor.mjs"; import { json as vercelJson, config, extra } from "./gen-vercel.mjs";
const DIST = path.join(ROOT, "dist"), M = path.join(os.homedir(), "uzulog-migration"); let fail = 0, warn = 0, n = 0;
const ck = (name, bad, info = "") => { n++; const ok = Array.isArray(bad) ? !bad.length : !bad; if (!ok) fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}. ${name}${info ? `（${info}）` : ""}${ok ? "" : " → " + JSON.stringify(Array.isArray(bad) ? [bad.length, ...bad.slice(0, 5)] : bad)}`); };
const wn = (name, msg) => { n++; warn++; console.log(`WARN ${n}. ${name} → ${msg}`); };
const files = new Set(walk(DIST).map((f) => "/" + path.relative(DIST, f).normalize("NFC"))), read = (u) => fs.readFileSync(path.join(DIST, u), "utf8");
const has = (u) => { const p = decodeURIComponent(u.replace(/[?#].*/, "")).normalize("NFC"); return files.has(p.endsWith("/") ? p + "index.html" : p); };
const html = [...files].filter((f) => f.endsWith(".html")), H = new Map(html.map((f) => [f, read(f)]));
const of = (d) => H.get(d.url + "index.html") || "", bodyOf = (h) => h.slice(h.indexOf('<div class="body">') + 18, h.indexOf("<!--/body-->"));
const pages = ["about-blog", "about-author"].map((x) => readDoc(path.join(ROOT, `content/pages/${x}.md`)));

const legacy = rj("data/legacy-urls.json");
ck("旧サイトの全URLが出力にある", legacy.filter((u) => !has(u)), `${legacy.length}件`);
ck("件数（記事1,105以上・固定2・カテゴリ9）", !(posts.length >= 1105 && cats.length === 9 && legacy.length === 1116), `記事${posts.length}・カテゴリ${cats.length}`);
const red = rj("data/redirects.json");
ck("転送表の行き先が出力にある", red.filter((r) => !has(r.destination)).map((r) => r.source), `${red.length}件`);
ck("vercel.json が最新で、ルートの上限2,048に収まる", fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8") !== vercelJson || config.redirects.length + config.rewrites.length + config.headers.length > 2000, `転送${config.redirects.length}本`);
ck("?p= の転送が全記事にある", posts.filter((p) => !config.redirects.some((r) => r.has?.[0].key === "p" && r.has[0].value === String(p.id) && r.destination === p.url)).map((p) => p.id));

const broken = [], imgs = [];
for (const [f, h] of H) {
  for (const [, u] of h.matchAll(/(?:href|src)="(\/(?!\/)[^"]*)"/g)) if (!/^\/(_vercel|feed)\//.test(u) && !has(u.replace(/&amp;/g, "&"))) (/\.(jpe?g|png|gif|webp)$/i.test(u) ? imgs : broken).push([f, u]);
  for (const [, id] of h.matchAll(/href="\/?#([\w-]+)"/g)) if (!H.get("/index.html").includes(`id="${id}"`)) broken.push([f, "#" + id]);
}
ck("内部リンク切れ0", broken, `${html.length}ページ`); ck("画像・動画の実在", imgs);

// 画像の大きさと撮影情報（JPEG の Exif・XMP・IPTC、PNG の eXIf）を自前で読む
const big = [], exif = [], heavy = []; let count = 0;
for (const f of files) {
  if (!/\.(jpe?g|png|gif)$/i.test(f)) continue; count++; const b = fs.readFileSync(path.join(DIST, f)); let w = 0, h = 0;
  if (b[0] === 0xff && b[1] === 0xd8) { for (let i = 2; i < b.length && b[i] === 0xff; ) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m === 0xda) break; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); } if ((m === 0xe1 && /^(Exif|http:\/\/ns\.adobe)/.test(b.toString("latin1", i + 4, i + 24))) || m === 0xed) exif.push(f); i += 2 + l; } }
  else if (b.readUInt32BE(0) === 0x89504e47) { w = b.readUInt32BE(16); h = b.readUInt32BE(20); for (let i = 8; i < b.length; i += 12 + b.readUInt32BE(i)) if (b.toString("latin1", i + 4, i + 8) === "eXIf") exif.push(f); }
  else if (b.toString("latin1", 0, 3) === "GIF") { w = b.readUInt16LE(6); h = b.readUInt16LE(8); }
  if (!w || Math.max(w, h) > 1200) big.push([f, w, h]);
}
for (const f of files) if (fs.statSync(path.join(DIST, f)).size > 50e6) heavy.push(f);
ck("画像は長辺1200px以下", big, `${count}枚`); ck("画像に撮影情報が無い", exif); ck("50MB を超えるファイルが無い", heavy);

ck("全ページに AdSense のスクリプトが1つ", html.filter((f) => H.get(f).split(`adsbygoogle.js?client=${site.adsenseClient}`).length !== 2));
ck("ads.txt が旧サイトと同じ", read("/ads.txt").trim() !== "google.com, pub-1745234959191662, DIRECT, f08c47fec0942fa0");
ck("全ページに計測タグが1つ", html.filter((f) => H.get(f).split('src="/_vercel/insights/script.js"').length !== 2));

const links = posts.flatMap((p) => [...of(p).matchAll(/<a\b[^>]*href="https:\/\/www\.amazon\.co\.jp\/dp\/[^>]*>/g)].map((m) => m[0])), T = site.amazonTag;
const tagged = links.filter((l) => T && l.includes(`?tag=${T}"`)).length, rel = links.filter((l) => l.includes('rel="sponsored nofollow"')).length, want = T ? links.length : 0;
ck("Amazon リンクの本数＝タグ＝rel、違うタグなし", links.length !== site.amazonLinks || tagged !== want || rel !== want || (!T && links.some((l) => l.includes("tag="))), `${links.length}＝${tagged}＝${rel}`);
const pr = posts.filter((p) => of(p).includes('<p class="pr">')), az = posts.filter((p) => /class="amazon-link"/.test(of(p)));
ck("Amazon の表示（該当記事の本文の下・全ページのフッター）", T ? pr.length !== az.length || html.some((f) => !H.get(f).includes(site.amazonNotice)) : pr.length > 0, `${pr.length}記事`);

ck("noindex の状態が設定どおり", html.filter((f) => H.get(f).includes('<meta name="robots" content="noindex">') !== (!site.indexable || f === "/404.html")), site.indexable ? "検索に出す" : "全ページ noindex");
ck("canonical は uzulog.com の同じURL", html.filter((f) => f !== "/404.html" && !H.get(f).includes(`<link rel="canonical" href="https://uzulog.com${encodeURI(f.replace(/index\.html$/, ""))}">`)));
const sm = [...read("/sitemap.xml").matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
ck("sitemap は uzulog.com で、旧URLを全部含み、全部実在する", [...sm.filter((u) => !u.startsWith("https://uzulog.com/") || !has(u.slice(18))), ...legacy.filter((u) => !sm.includes("https://uzulog.com" + encodeURI(u)))], `${sm.length}件`);
ck("robots.txt・feed・404 がある", !(read("/robots.txt").includes("Sitemap: https://uzulog.com/sitemap.xml") && !/Disallow: \/\s*$/m.test(read("/robots.txt")) && (read("/feed.xml").match(/<item>/g) || []).length === 10 && has("/404.html")));

ck("本文の文字が取り込んだ記事と一致", [...posts, pages[0]].filter((d) => !plain(d.body) !== !plain(bodyOf(of(d))) || plain(d.body) !== plain(bodyOf(of(d)))).map((d) => d.id));
ck("本文の画像の枚数が一致", [...posts, pages[0]].filter((d) => (d.body.match(/<img/g) || []).length !== (bodyOf(of(d)).match(/<img/g) || []).length).map((d) => d.id), `${posts.reduce((a, d) => a + (d.body.match(/<img/g) || []).length, 0)}枚`);
ck("記事ページの一番上の写真が印どおり", posts.filter((p) => of(p).includes('<img class="eye"') !== p.eyecatchOnPage).map((p) => p.id), `出す${posts.filter((p) => p.eyecatchOnPage).length}`);
ck("全記事に「この記事を書いた人」がある", posts.filter((p) => of(p).split("この記事を書いた人</small>").length !== 2).map((p) => p.id));
const me = of(pages[1]); ck("書いている人: 古い紹介文・顔写真・古い店の一覧が無い", /9年目|3店舗|FullSizeRender|burgerhouseuzu|izakayauzu/.test(me) || !me.includes("どんなひと？"));
ck("外の書体・旧サイトの部品を読み込まない", html.filter((f) => /fonts\.(googleapis|gstatic)|wp-content|i\d\.wp\.com|amazon-adsystem|<form|style="/.test(H.get(f))));

// 禁止物: git に入る予定のもの（追跡＋未追跡で無視されていないもの）と出力の両方
const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1e8 }).split("\0").filter((f) => f && fs.existsSync(path.join(ROOT, f)));
const forced = execFileSync("git", ["ls-files", "-ci", "--exclude-standard", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
const NG = /(^|\/)(owner-export|raw|original|design-preview|design-reference|reports|node_modules|\.claude|dist)(\/|$)|amazon-tags|WordPress|\.(csv|pdf|mov|zip|sql|log)$|(^|\/)\.env|\.review-approved/i;
ck("禁止物のファイルが無い（リポジトリ・出力）", [...tracked.filter((f) => NG.test(f)), ...forced, ...[...files].filter((f) => NG.test(f))], `リポジトリ${tracked.length}・出力${files.size}`);
const SEC = /AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{30,}|AIza[0-9A-Za-z_-]{35}|eyJ[A-Za-z0-9_-]{20,}\.eyJ/, TXT = /\.(md|mjs|js|json|css|html|xml|txt|sh)$|^\.gitignore$/;
const texts = [...tracked.filter((f) => TXT.test(f)).map((f) => [f, path.join(ROOT, f)]), ...[...files].filter((f) => TXT.test(f)).map((f) => ["dist" + f, path.join(DIST, f)])].map(([f, p]) => [f, fs.readFileSync(p, "utf8")]);
ck("鍵の形の文字列が無い", texts.filter(([, s]) => SEC.test(s)).map(([f]) => f), `${texts.length}ファイル`);
const otherTags = []; const tagFile = path.join(M, "reports/amazon-tags.csv");
// ここから下は、引っ越し作業フォルダのある手元だけで見る（値は出力しない）
if (fs.existsSync(M)) {
  const ex = fs.readdirSync(path.join(M, "owner-export")).filter((f) => f.endsWith(".xml")).map((f) => fs.readFileSync(path.join(M, "owner-export", f), "utf8")).join("");
  const src = (ex.match(/<wp:comment_author_email>[\s\S]*?<\/wp:comment_author_email>/g) || []).join(" ") + (ex.match(/<item>[\s\S]*?<\/item>/g) || []).filter((x) => x.includes("<![CDATA[feedback]]>")).join(" ");
  const mails = new Set((src.match(/[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_.]+/gu) || []).map((x) => x.toLowerCase()));
  const found = new Set(texts.flatMap(([f, s]) => (s.match(/[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_.]+/gu) || []).map((x) => [f, x.toLowerCase()])).filter(([, x]) => mails.has(x)).map(([f]) => f));
  ck("コメント・問い合わせのメールアドレスの混入0", mails.size < 300 ? ["照合元が少なすぎる"] : [...found], `${mails.size}種類`);
  for (const l of fs.readFileSync(tagFile, "utf8").replace(/^﻿/, "").trim().split(/\r?\n/).slice(1)) { const t = l.split(",")[0]; if (t && t !== T) otherTags.push(...texts.filter(([, s]) => s.includes(t)).map(([f]) => f)); }
  ck("使わない旧 Amazon タグの混入0", otherTags);
  ck("記事が引っ越しの変換結果と同じ", posts.filter((p) => { const f = path.join(M, path.relative(path.join(ROOT, "content"), p.file)); return fs.existsSync(f) && fs.readFileSync(f, "utf8") !== fs.readFileSync(p.file, "utf8"); }).map((p) => p.id));
} else wn("個人情報・変換結果との照合", "引っ越し作業フォルダが無い環境なので省略");

// 追加の転送とプライバシーポリシー（2026-12-08・ops id=63）。規則は Vercel と同じ順に当てて、行き先のファイルを見る
const pv = H.get("/privacy/index.html") || "", pd = rj("data/privacy.json");
ck("/privacy/ がある（広告・Amazon・計測・問い合わせ先・制定日）", ["Google AdSense", site.amazonNotice, "Vercel Web Analytics", `href="${pd.contact.url}">${pd.contact.text}`, `制定日：${+pd.date.slice(0, 4)}年${+pd.date.slice(5, 7)}月${+pd.date.slice(8)}日`].filter((t) => !pv.includes(t)));
ck("全ページのフッターに /privacy/ へのリンクが1つ", html.filter((f) => H.get(f).slice(H.get(f).indexOf('<footer class="site">')).split('<a href="/privacy/">').length !== 2));
const total = config.redirects.length + config.rewrites.length + config.headers.length;
ck("転送などの合計が Vercel の上限2,048以内", total > 2048, `転送${config.redirects.length}＋ほか${total - config.redirects.length}＝${total}`);
const rules = config.redirects.filter((x) => !x.has).map((x) => ({ ...x, re: x.source.includes(":") ? new RegExp(`^${x.source.replace(/\.(?=:\w+\()/g, "\\.").replace(/:(\w+)\(/g, "(?<$1>")}$`) : null }));
const go = (u) => { for (const x of rules) { const m = x.re ? u.match(x.re) : x.source === u; if (m) return x.re ? x.destination.replace(/:(\w+)/g, (_, k) => m.groups[k]) : x.destination; } return null; };
const lands = (u, want) => { const d = go(u); return d && has(d) && !go(d) && (!want || d === want); };
const samples = []; const add = (u, want) => { for (const v of /\.\w+$/.test(u) ? [u] : [u, u.replace(/\/$/, "")]) samples.push([v, want]); };
for (const f of files) if (/^\/images\/uploads\//.test(f)) { add("/wp-content" + f.slice(7), f); if (!/-\d+x\d+\.\w+$/.test(f)) add("/wp-content" + f.slice(7).replace(/(\.\w+)$/, "-300x225$1"), f); } else if (/^\/images\/livedoor\.blogimg\.jp\/sanagiboy\//.test(f)) add("/wp-content/uploads/2016" + f.slice(27).replace(/(\.\w+)$/, "-s$1"), f);
for (const x of rj("data/image-redirects.json")) add(x.source, x.destination);
for (const p of posts) { const [, y, m, d] = p.url.split("/"), to = y === "2000" ? p.url : `/${y}/`; add(`/${y}/${m}/`, to); add(`/${y}/${m}/${d}/`, to); if (y !== "2000") for (const q of ["", `${m}/`, `${m}/${d}/`]) add(`/${y}/${q}page/2/`, to); }
for (const c of cats) { const k = Math.ceil(c.posts.length / site.perPage), w = encodeURI(c.url); for (const i of [1, k + 1, k + 2, k + 10, 100, 250]) if (i === 1 || i > k) for (const u of [c.url, w, w.replace(/%\w\w/g, (x) => x.toLowerCase())]) add(`${u}page/${i}/`, w); }
ck("追加した転送の行き先がある（1回で着く）", [...extra.filter((x) => !x.destination.includes(":") && !has(x.destination)).map((x) => x.source), ...samples.filter(([u, w]) => !lands(u, w)).map(([u]) => u)], `${samples.length}通り`);
ck("今あるページ・ファイルが転送に当たらない", [...files].map((f) => f.replace(/index\.html$/, "")).flatMap((u) => [u, encodeURI(u)]).filter((u) => go(u)));
if (fs.existsSync(M)) {
  // 外すと決めたもの: 宣伝のバナー2枚（段階1で本文から外した）と旧プロフィールの顔写真
  const gone = /f5e2261e9928a1a344e0efa512732b9f|501a7c5dc8ec23f80828e31a14cfc947|2016\/02\/FullSizeRender/, base = "https://uzulog.com/wp-content/", mj = (x) => Object.keys(JSON.parse(fs.readFileSync(path.join(M, "reports", x), "utf8")));
  const old = [...new Set([...mj("image-manifest.json"), ...mj("image-alias.json")])].filter((u) => u.startsWith(base)).map((u) => u.slice(18).replace(/\?.*/, ""));
  ck("記録にある旧画像のURLが新しい画像に着く", old.length < 4500 ? ["照合元が少なすぎる"] : old.filter((u) => !lands(u) !== gone.test(u)), `${old.length}件・うち外したもの${old.filter((u) => gone.test(u)).length}`);
} else wn("旧画像のURLとの照合", "引っ越し作業フォルダが無い環境なので省略");
// 検索に出す切り替え（2026-12-09・ops id=65）。noindex 以外の止め方・feed の配信・og:url も見る
const vj = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")), fd = read("/feed.xml");
ck("検索を止める指定がほかに無く、feed・og:url も uzulog.com", [...html.filter((f) => /<meta name="robots" content="(?!noindex")|<meta name="googlebot"|<meta[^>]*nofollow/i.test(H.get(f)) || (f !== "/404.html" && !H.get(f).includes(`<meta property="og:url" content="https://uzulog.com${encodeURI(f.replace(/index\.html$/, ""))}">`))), ...(JSON.stringify(vj.headers).includes("X-Robots-Tag") ? ["vercel.json に X-Robots-Tag"] : []), ...(vj.rewrites.some((r) => r.source === "/feed/" && r.destination === "/feed.xml") ? [] : ["/feed/ の配信が無い"]), ...[...fd.matchAll(/<link>([^<]+)/g)].map((m) => m[1]).filter((u) => !u.startsWith("https://uzulog.com/")), ...(fd.includes('<atom:link href="https://uzulog.com/feed/"') ? [] : ["feed の自分のURL"])]);
// 新しく足した記事（番号 8656 以降・2026-12-09・ops id=67）。手順は CLAUDE.md §6
const fresh = posts.filter((p) => p.id >= 8656), newest = posts.slice(0, 10);
const smAll = read("/sitemap.xml"), feedAll = read("/feed.xml");
ck("新しい記事が旧記事と同じ場所に出る（写真・sitemap・年・カテゴリ・feed・トップ）", fresh.flatMap((p) => {
  const h = of(p), y = H.get(`/${p.date.slice(0, 4)}/index.html`) || "", c = H.get(decodeURI(catsOf(p)[0].url).normalize("NFC") + "index.html") || "", ng = [];
  if (!(p.eyecatchOnPage && p.eyecatchAlt && h.includes(`<img class="eye" src="${p.cardImage}" alt="${p.eyecatchAlt}">`) && has(p.cardImage) && files.has(`/thumb/${p.id}.jpg`))) ng.push("写真");
  if ((p.body.match(/<h3>/g) || []).length !== (bodyOf(h).match(/<h3>/g) || []).length) ng.push("小見出し");
  if (!smAll.includes(`<loc>https://uzulog.com${p.url}</loc>`)) ng.push("sitemap");
  if (!y.includes(`href="${p.url}"`)) ng.push("年");
  if (newest.includes(p) && !c.includes(`href="${p.url}"`)) ng.push("カテゴリ");
  if (newest.includes(p) && !feedAll.includes(`<link>https://uzulog.com${p.url}</link>`)) ng.push("feed");
  if (!/^\/\d{4}\/\d{2}\/\d{2}\/\d+\/$/.test(p.url) || p.url !== `/${p.date.slice(0, 10).replace(/-/g, "/")}/${p.id}/`) ng.push("URL");
  return ng.length ? [[p.id, ...ng]] : [];
}).concat(top.latest.mode === "manual" && !H.get("/index.html").includes(`href="${get(top.latest.id).url}"`) ? [["トップ"]] : []), `${fresh.length}本`);
const NP = path.join(M, "new-posts");
if (fs.existsSync(NP)) {
  // 材料の post.md と本文の文字を1字ずつ比べる（<空き>・<改行>・## の印と改行だけを除く）
  const mats = new Map(fs.readdirSync(NP).filter((x) => fs.existsSync(path.join(NP, x, "post.md"))).map((x) => { const t = fs.readFileSync(path.join(NP, x, "post.md"), "utf8").replace(/\r\n/g, "\n"); return [JSON.parse(t.match(/^title: (.*)$/m)[1]), t.replace(/^---\n[\s\S]*?\n---\n/, "")]; }));
  const flat = (t) => t.replace(/^<写真:[^>]*>$/gm, "").replace(/<空き>|<改行>|^## /gm, "").replace(/\n/g, "");
  const outText = (h) => bodyOf(h).replace(/<p[^>]*>&nbsp;<\/p>|<br \/>|<[^>]+>|\n/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  ck("新しい記事の本文が材料と1字も違わない", fresh.filter((p) => !mats.has(p.title) || flat(mats.get(p.title)) !== outText(of(p))).map((p) => p.id), `${fresh.length}本`);
  // 本文中の写真（<写真:ファイル名|代替テキスト>・ops id=68）: 材料と同じ順・同じ alt・実在・中身が材料と同じ・遅延読み込み・大きさの記入
  const picNg = [];
  for (const p of fresh) {
    const dirOf = fs.readdirSync(NP).find((x) => fs.existsSync(path.join(NP, x, "post.md")) && JSON.parse(fs.readFileSync(path.join(NP, x, "post.md"), "utf8").match(/^title: (.*)$/m)[1]) === p.title);
    const want = [...(mats.get(p.title) || "").matchAll(/^<写真:([^|>]+)\|([^>]+)>$/gm)], got = [...bodyOf(of(p)).matchAll(/<img ([^>]*)>/g)].map((x) => x[1]);
    if (want.length !== got.length) { picNg.push([p.id, `枚数 ${want.length}≠${got.length}`]); continue; }
    want.forEach(([, name, alt], i) => { const a = got[i], src = (a.match(/src="([^"]+)"/) || [])[1] || "";
      const ok = a.includes(`alt="${alt.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")}"`) && alt.trim() && a.includes('loading="lazy"') && /width="\d+" height="\d+"/.test(a) && has(src)
        && src === `/images/uploads/${p.date.slice(0, 4)}/${p.date.slice(5, 7)}/${p.id}-${i + 1}.jpg` && dirOf && fs.readFileSync(path.join(DIST, src)).length > 0;
      if (!ok) picNg.push([p.id, name]); });
  }
  ck("新しい記事の本文中の写真（実在・alt・遅延読み込み・置き場所）", picNg, `${fresh.reduce((a, p) => a + (bodyOf(of(p)).match(/<img /g) || []).length, 0)}枚`);
} else wn("新しい記事の本文と材料の照合", "材料フォルダが無い環境なので省略");
console.log(`\n${n}項目: FAIL ${fail}・WARN ${warn}`); process.exit(fail ? 1 : 0);
