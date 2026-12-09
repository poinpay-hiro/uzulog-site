// 新しい記事を足す: node scripts/new-post.mjs <材料フォルダ>（2026-12-09・ops id=67）
// 作り直す（材料が改訂されたとき）: node scripts/new-post.mjs <材料フォルダ> --replace <番号>（番号・URL・日付はそのまま・ops id=68）
// 材料フォルダ = post.md（項目＋本文）と見出しの写真。本文の文字は変えずに、旧記事と同じ形の HTML にする。
//   1行＝1段落 <p>…</p> ／ <空き> ＝ <p>&nbsp;</p> ／ <改行> ＝ 段落内の <br /> ／ "## " で始まる行 ＝ 小見出し <h3>
//   <写真:ファイル名|代替テキスト>（1行まるごと）＝ 本文中の写真 public/images/uploads/YYYY/MM/<番号>-<1から>.jpg。旧記事と同じ <p><img …></p>
// 番号: 旧 WordPress の最大番号 8655 より後ろを順に（今ある記事の最大＋1。最初は 8656）。URL: /YYYY/MM/DD/<番号>/
// 写真: public/images/uploads/YYYY/MM/<番号>-eyecatch.jpg ／ 一覧用の小さい写真: public/thumb/<番号>.jpg（360×270・macOS の sips で作る）
// 最後に vercel.json を作り直す（?p=<番号> の転送とカテゴリのページ数が変わるため）。トップの「いちばん新しい文章」は data/top.json の latest を手で直す
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const ROOT = path.resolve(import.meta.dirname, ".."), FIRST = 8656;
const dir = process.argv[2]; if (!dir) throw new Error("使い方: node scripts/new-post.mjs <材料フォルダ> [--replace <番号>]");
const ri = process.argv.indexOf("--replace"), replaceId = ri > 0 ? +process.argv[ri + 1] : null;
if (ri > 0 && !(replaceId >= FIRST)) throw new Error("--replace には新しい記事の番号（8656 以降）を書く");
const src = fs.readFileSync(path.join(dir, "post.md"), "utf8").replace(/\r\n/g, "\n");
const [, fm, raw] = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) || []; if (!fm) throw new Error("post.md の先頭の --- が見つからない");
const f = Object.fromEntries(fm.split("\n").filter(Boolean).map((l) => { const i = l.indexOf(": "); return [l.slice(0, i), JSON.parse(l.slice(i + 2))]; }));
for (const k of ["title", "date", "category", "eyecatch", "eyecatchAlt"]) if (!f[k]) throw new Error(`post.md に ${k} が無い`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) throw new Error("date は YYYY-MM-DD");

// 今ある記事から、番号とカテゴリを決める
const docs = []; const walk = (d) => { for (const x of fs.readdirSync(d, { withFileTypes: true })) x.isDirectory() ? walk(path.join(d, x.name)) : x.name.endsWith(".md") && docs.push(fs.readFileSync(path.join(d, x.name), "utf8")); };
walk(path.join(ROOT, "content/posts"));
const fmOf = (s) => Object.fromEntries(s.match(/^---\n([\s\S]*?)\n---/)[1].split("\n").map((l) => { const i = l.indexOf(": "); return [l.slice(0, i), JSON.parse(l.slice(i + 2))]; }));
const all = docs.map(fmOf);
let id;
if (replaceId) {
  const old = all.find((d) => d.id === replaceId); if (!old) throw new Error(`記事 ${replaceId} が無い`);
  if (old.date.slice(0, 10) !== f.date) throw new Error(`日付が違う（記事 ${old.date.slice(0, 10)}・材料 ${f.date}）。URL が変わるので作り直しはしない`);
  if (all.some((d) => d.title === f.title && d.id !== replaceId)) throw new Error("同じ題名の別の記事がある");
  id = replaceId;
} else {
  if (all.some((d) => d.title === f.title)) throw new Error("同じ題名の記事がもうある（作り直すなら --replace <番号>）");
  id = Math.max(FIRST - 1, ...all.map((d) => d.id)) + 1;
}
const catList = JSON.parse(fs.readFileSync(path.join(ROOT, "data/categories.json"), "utf8"));
const oldName = new Map(all.flatMap((d) => d.categories.map((n, i) => [n, d.categoryIds[i]])));
const catId = oldName.get(f.category) ?? catList.find((c) => c.name === f.category)?.id;
if (catId === undefined) throw new Error(`知らないカテゴリ: ${f.category}`);
const catName = [...oldName].find(([, v]) => v === catId)[0];

// 撮影情報（Exif・XMP・IPTC）だけを外す。画素はさわらない
const strip = (f) => { const b = fs.readFileSync(f), keep = [b.subarray(0, 2)]; let i = 2;
  while (i < b.length && b[i] === 0xff) { const mk = b[i + 1]; if (mk === 0xda) break; const l = b.readUInt16BE(i + 2);
    if (!((mk === 0xe1 && /^(Exif|http:\/\/ns\.adobe)/.test(b.toString("latin1", i + 4, i + 24))) || mk === 0xed)) keep.push(b.subarray(i, i + 2 + l)); i += 2 + l; }
  fs.writeFileSync(f, Buffer.concat([...keep, b.subarray(i)])); };
const [y, m, d] = f.date.split("-"), upDir = path.join(ROOT, `public/images/uploads/${y}/${m}`);
fs.mkdirSync(upDir, { recursive: true });
// 作り直しのときは、前回の本文中の写真を消してから入れ直す
for (const x of fs.readdirSync(upDir)) if (new RegExp(`^${id}-\\d+\\.jpg$`).test(x)) fs.rmSync(path.join(upDir, x));

// 本文
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), attr = (s) => esc(s).replace(/"/g, "&quot;");
let pics = 0;
const body = raw.replace(/\n+$/, "").split("\n").map((l) => {
  if (l === "<空き>") return "<p>&nbsp;</p>";
  const pic = l.match(/^<写真:([^|>]+)\|([^>]+)>$/);
  if (pic) {
    const [, name, alt] = pic, from = path.join(dir, name); if (!/\.jpe?g$/i.test(name) || !fs.existsSync(from)) throw new Error(`写真が無いか JPEG でない: ${name}`);
    const u = `/images/uploads/${y}/${m}/${id}-${++pics}.jpg`, to = path.join(ROOT, "public", u); fs.copyFileSync(from, to); strip(to);
    const g = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", to], { encoding: "utf8" }), W = +g.match(/pixelWidth: (\d+)/)[1], H = +g.match(/pixelHeight: (\d+)/)[1];
    if (Math.max(W, H) > 1200) throw new Error(`写真の長辺が1200pxを超える: ${name}`);
    return `<p><img src="${u}" width="${W}" height="${H}" alt="${attr(alt)}" loading="lazy"></p>`;
  }
  if (l.includes("<写真")) throw new Error(`写真の印の形が違う: ${l}`);
  if (l.startsWith("## ")) return `<h3>${esc(l.slice(3))}</h3>`;
  if (l.includes("<空き>") || l.startsWith("#")) throw new Error(`読めない行: ${l}`);
  return `<p>${l.split("<改行>").map(esc).join("<br />\n")}</p>`;
}).join("\n") + "\n";

// 写真
const img = `/images/uploads/${y}/${m}/${id}-eyecatch.jpg`, out = path.join(ROOT, "public", img);
const from = path.join(dir, f.eyecatch); if (!/\.jpe?g$/i.test(from)) throw new Error("見出しの写真は JPEG");
fs.copyFileSync(from, out); strip(out);
const th = path.join(ROOT, `public/thumb/${id}.jpg`);
execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "74", "--resampleHeight", "270", from, "--out", th], { stdio: "ignore" });
const w = +execFileSync("sips", ["-g", "pixelWidth", th], { encoding: "utf8" }).match(/pixelWidth: (\d+)/)[1];
if (w < 360) execFileSync("sips", ["--resampleWidth", "360", th], { stdio: "ignore" });
execFileSync("sips", ["-c", "270", "360", th], { stdio: "ignore" }); strip(th);

// 記事ファイル（旧記事と同じ項目＋eyecatchAlt）
const J = JSON.stringify, file = path.join(ROOT, `content/posts/${y}/${id}.md`);
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `---
id: ${id}
title: ${J(f.title)}
date: ${J(`${f.date}T12:00:00`)}
modified: ${J(`${f.date}T12:00:00`)}
url: ${J(`/${y}/${m}/${d}/${id}/`)}
categories: ${J([catName])}
categoryIds: ${J([catId])}
eyecatch: ${J(img)}
eyecatchFrom: "set"
eyecatchOnPage: true
cardImage: ${J(img)}
eyecatchAlt: ${J(f.eyecatchAlt)}
---
${body}`);
execFileSync("node", [path.join(ROOT, "scripts/gen-vercel.mjs")], { stdio: "inherit" });
console.log(`記事 ${id} ${replaceId ? "を作り直し" : ""}→ /${y}/${m}/${d}/${id}/（${path.relative(ROOT, file)}・${img}・/thumb/${id}.jpg・本文中の写真${pics}枚）`);
