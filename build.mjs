// dist/ を作る（Node 標準だけ）。記事は content/、文面は data/、画像などは public/
import fs from "node:fs"; import path from "node:path";
import { ROOT, rj, site, top, author, posts, cats, catsOf, get, redirects, readDoc, e, excerpt, jdate, num, row, popular, page } from "./lib/site.mjs";
import { decor } from "./lib/decor.mjs";
const DIST = path.join(ROOT, "dist"); fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "public"), DIST, { recursive: true, mode: fs.constants.COPYFILE_FICLONE }); fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
const put = (u, s) => { const f = path.join(DIST, u.endsWith("/") ? u + "index.html" : u); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

// 本文: 装飾をそろえる → Amazon のタグ → 古い URL へのリンクを転送先に直す → 動画
const hasAmazon = (b) => /class="amazon-link"/.test(b);
function bodyOf(d) {
  return decor(d.body)
    .replace(/<a class="amazon-link" href="(https:\/\/www\.amazon\.co\.jp\/dp\/\w{10})[^"]*"[^>]*>/g, (_, u) => `<a class="amazon-link" href="${u}${site.amazonTag ? `?tag=${site.amazonTag}" rel="sponsored nofollow"` : '"'}>`)
    .replace(/href="(\/[^"#]*)/g, (t, u) => { const r = redirects.get(u.replace(/\/$/, "")); return r ? `href="${r}` : t; })
    .replace(/(<video\b[^>]*src="[^"]+)\.mov"/g, '$1.mp4"');
}
const box = `<section class="author"><img src="/icon-400.jpg" alt="UZULOGを書いている人のアイコン" width="88" height="88" loading="lazy"><div><small>この記事を書いた人</small><strong>${e(author.name)}<span> ／ ${e(author.role)}</span></strong><p>${e(author.box)}</p><a class="more" href="/about-author/">どんな人か見る</a></div></section>`;
const share = (url, title) => { const u = encodeURIComponent(site.baseUrl + url), t = encodeURIComponent(title); return `<div class="share"><span>この記事を送る</span><a href="https://social-plugins.line.me/lineit/share?url=${u}" rel="nofollow noopener" target="_blank">LINEで送る</a><a href="https://twitter.com/intent/tweet?url=${u}&amp;text=${t}" rel="nofollow noopener" target="_blank">Xに投稿</a><button type="button" data-copy="${site.baseUrl}${url}">URLをコピー</button></div>`; };
// 同じテーマの記事: いちばん細かいカテゴリで、日付の近い3本
function related(p) {
  const c = catsOf(p).find((x) => x.posts.length > 3) || catsOf(p)[0], i = c.posts.indexOf(p), out = [];
  for (let k = 1; out.length < 3 && k < c.posts.length; k++) for (const q of [c.posts[i + k], c.posts[i - k]]) if (q && out.length < 3) out.push(q);
  return out.length ? `<section class="rows"><h2>同じテーマの記事</h2>${out.map((q) => row(q, { cat: true })).join("\n")}</section>` : "";
}
for (const p of posts) {
  const b = bodyOf(p), chips = catsOf(p).map((c) => `<a class="chip" href="${encodeURI(c.url)}">${e(c.name)}</a>`).join("");
  put(p.url, page({ url: p.url, title: p.title, desc: excerpt(p.body, 110) || p.title, image: p.eyecatchFrom === "icon" ? null : p.cardImage, type: "article", main: `<main class="post">
<article>
<div class="meta">${chips}<time datetime="${p.date.slice(0, 10)}">${jdate(p.date)}</time></div>
<h1>${e(p.title)}</h1>
${p.eyecatchOnPage ? `<img class="eye" src="${p.cardImage}" alt="${e(p.eyecatchAlt || "")}">` : ""}
<div class="body">
${b}<!--/body--></div>
${site.amazonTag && hasAmazon(b) ? `<p class="pr">${e(site.amazonPostNotice)}</p>` : ""}
</article>
${share(p.url, p.title)}
${box}
${related(p)}
${popular()}
</main>` }));
}

// 固定ページ
const blog = readDoc(path.join(ROOT, "content/pages/about-blog.md")), who = readDoc(path.join(ROOT, "content/pages/about-author.md"));
put(blog.url, page({ url: blog.url, title: blog.title, desc: excerpt(blog.body, 110), main: `<main class="post"><article><h1>${e(blog.title)}</h1><div class="body">
${bodyOf(blog)}<!--/body--></div></article>
${box}</main>` }));
const [ep, sns] = who.body.split("<!-- SNS -->\n");
put(who.url, page({ url: who.url, title: "書いている人", desc: `${author.name} ／ ${author.role}。${author.intro}`, main: `<main class="post"><article><h1>書いている人</h1>
<section class="author big-author"><img src="/icon-400.jpg" alt="UZULOGを書いている人のアイコン" width="140" height="140"><div><strong>${e(author.name)}<span> ／ ${e(author.role)}</span></strong><p>${e(author.intro)}</p></div></section>
<ul class="acts">${top.slides.map((s) => `<li><h2>${e(s.name)}</h2><p>${e(s.text)}</p>${s.url === who.url ? "" : `<a class="more" href="${s.url}">${e(s.button)}</a>`}</li>`).join("")}</ul>
<div class="body">
${decor(ep)}<h4>お店</h4><ul>${author.stores.map((s) => `<li><a href="${author.storesUrl}">${e(s)}</a></li>`).join("")}</ul>
${decor(sns)}<!--/body--></div></article></main>` }));

// プライバシーポリシー（文面は data/privacy.json）
const pv = rj("data/privacy.json"), auto = (s) => e(s).replace(/https:\/\/[\w./?=&;-]+/g, (u) => `<a href="${u}">${u}</a>`);
put("/privacy/", page({ url: "/privacy/", title: pv.title, desc: pv.lead, main: `<main class="post"><article><h1>${e(pv.title)}</h1><div class="body">
<p>${auto(pv.lead)}</p>
${pv.sections.map((s) => `<h2>${e(s.h)}</h2>\n${s.p.map((t) => `<p>${auto(t)}</p>`).join("\n")}`).join("\n")}
<h2>運営とお問い合わせ</h2>
<p>運営：${e(pv.operator)}</p>
<p>お問い合わせ：<a href="${pv.contact.url}">${e(pv.contact.text)}</a></p>
<p>制定日：${jdate(pv.date)}</p>
<!--/body--></div></article></main>` }));

// 一覧（全部・カテゴリ）。1ページの本数と URL は旧サイトと同じ
function list(base, title, ps, desc) {
  const n = Math.ceil(ps.length / site.perPage), href = (i) => encodeURI(i === 1 && base !== "/" ? base : `${base}page/${i}/`);
  for (let i = 1; i <= n; i++) {
    const url = decodeURI(href(i)), near = [...new Set([1, i - 2, i - 1, i, i + 1, i + 2, n])].filter((k) => k >= 1 && k <= n);
    const pager = n > 1 ? `<nav class="pager" aria-label="ページ">${near.map((k, j) => `${j && k - near[j - 1] > 1 ? "<span>…</span>" : ""}${k === i ? `<b aria-current="page">${k}</b>` : `<a href="${href(k)}">${k}</a>`}`).join("")}</nav>` : "";
    put(url, page({ url, title: title + (i > 1 ? `（${i}ページ目）` : ""), desc, main: `<main class="list"><h1>${e(title)}</h1><p class="sub">${num(ps.length)}本</p><section class="rows">${ps.slice((i - 1) * site.perPage, i * site.perPage).map((p) => row(p, { cat: "date" })).join("\n")}</section>${pager}
${popular()}</main>` }));
  }
}
list("/", "書いたもの", posts, "UZULOGの全部の記事");
for (const c of cats) list(c.url, c.name, c.posts, `UZULOGの「${c.name}」の記事一覧`);

// 年ごとの入口（2000年の記事は年の入口に出さない）
const years = [...new Set(posts.map((p) => p.date.slice(0, 4)))].filter((y) => y >= "2015").sort();
for (const y of years) {
  const ps = posts.filter((p) => p.date.startsWith(y)), ms = [...new Set(ps.map((p) => p.date.slice(5, 7)))];
  put(`/${y}/`, page({ url: `/${y}/`, title: `${y}年の記録`, desc: `UZULOGの${y}年の記事${ps.length}本`, main: `<main class="list"><h1>${y}年の記録</h1><p class="sub">${ps.length}本</p><nav class="pager" aria-label="年">${years.map((x) => (x === y ? `<b aria-current="page">${x}</b>` : `<a href="/${x}/">${x}</a>`)).join("")}</nav>
${ms.map((m) => `<section class="rows"><h2>${+m}月</h2>${ps.filter((p) => p.date.slice(5, 7) === m).map((p) => row(p, { cat: "date" })).join("\n")}</section>`).join("\n")}</main>` }));
}

// トップ
const L = top.latest.mode === "auto" ? posts[0] : get(top.latest.id), F = get(top.food.main), FC = cats.find((c) => c.id === top.food.category);
const slides = top.slides.map((s, i) => { const H = i ? "p" : "h1"; return `<div class="slide ${s.theme}${i ? "" : " on"}" role="group" aria-label="${i + 1}枚目"><div class="in"><img src="/icon-400.jpg" alt="UZULOGを書いている人のアイコン" width="200" height="200"><span class="lb">${e(s.label)}</span><${H} class="hl"><span class="l1">地元の墨田区で、</span><span class="l2">${s.who}</span><span class="l3">${s.what}</span></${H}><p class="tx">${e(s.text)}</p><a class="btn" href="${s.url}">${e(s.button)}</a></div></div>`; }).join("\n");
put("/", page({ url: "/", desc: site.tagline, isTop: true, main: `<section class="hero" aria-label="このブログについて">
${slides}
<div class="ctl">${top.slides.map((_, i) => `<button type="button" class="dot${i ? "" : " on"}" aria-label="${i + 1}枚目を表示"><span></span></button>`).join("")}<button type="button" class="play" aria-label="自動で切り替えるのを止める・再開する">止める</button></div>
</section>
<main class="home">
<section id="now"><div><div class="meta"><span class="chip">いちばん新しい文章</span><time datetime="${L.date.slice(0, 10)}">${jdate(L.date)}</time></div><h2><a href="${L.url}">${e(L.title)}</a></h2><p>${e(excerpt(L.body, 120))}</p><p class="links"><a class="more" href="${L.url}">続きを読む</a><a class="more" href="/page/1/">全部の記事を見る（${num(posts.length)}本）</a></p></div><a class="pic" href="${L.url}" aria-hidden="true" tabindex="-1"><img src="${L.cardImage}" alt=""></a></section>
<section class="picks"><h2>まず読んでほしい記事</h2><p class="sub">${num(posts.length)}本の中から、テーマごとに選びました。</p><div class="cols">${top.picks.map((g) => `<div${g.anchor ? ` id="${g.anchor}"` : ""}><h3>${e(g.title)}</h3>${g.ids.map((id) => row(get(id), { cls: "s" })).join("\n")}</div>`).join("\n")}</div></section>
<section class="food"><h2>行ったお店、食べたもの</h2><p class="sub">飲食店をやっている人が、よその店で食べて考えたこと。</p><div class="cols"><a class="main" href="${F.url}"><img src="${F.cardImage}" alt="" loading="lazy"><span class="chip">いちばん読まれている記事</span><b>${e(F.title)}</b><small>${F.date.slice(0, 4)}年 ／ ${e(catsOf(F)[0].name)}</small></a><div>${top.food.ids.map((id) => row(get(id), { cls: "m" })).join("\n")}<a class="more" href="${encodeURI(FC.url)}">${e(FC.name)}をぜんぶ見る（${FC.posts.length}本）</a></div></div></section>
${popular()}
</main>
<section id="record"><div class="wrap"><h2>これまでの記録</h2><p>2015年から書いた${num(posts.length)}本。店のこと、街のこと、食べたもの。年ごとにたどれます。</p>
<div class="years">${years.map((y) => `<a href="/${y}/"><b>${y}</b><span>${posts.filter((p) => p.date.startsWith(y)).length}本</span></a>`).join("")}</div>
<div class="cats">${cats.map((c) => `<a href="${encodeURI(c.url)}">${e(c.name)}（${c.posts.length}本）</a>`).join("")}</div></div></section>` }));

put("/404.html", page({ url: "/404.html", title: "ページが見つかりません", canonical: false, main: `<main class="list"><h1>ページが見つかりません</h1><p>移動したか、なくなったページです。</p><p class="links"><a class="more" href="/">トップへ</a><a class="more" href="/page/1/">全部の記事を見る</a></p>
${popular()}</main>` }));

const X = '<?xml version="1.0" encoding="UTF-8"?>\n', jst = (d) => new Date(d + "+09:00"), abs = (u) => site.baseUrl + encodeURI(u);
put("/sitemap.xml", `${X}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[["/"], ...posts.map((p) => [p.url, p.modified]), [blog.url], [who.url], ["/privacy/"], ...cats.map((c) => [c.url]), ...years.map((y) => [`/${y}/`])].map(([u, m]) => `<url><loc>${abs(u)}</loc>${m ? `<lastmod>${m}+09:00</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
put("/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${site.baseUrl}/sitemap.xml\n`);
put("/feed.xml", `${X}<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${site.name}</title><link>${site.baseUrl}/</link><atom:link href="${site.baseUrl}/feed/" rel="self" type="application/rss+xml"/><description>${e(site.tagline)}</description><language>ja</language>\n${posts.slice(0, 10).map((p) => `<item><title>${e(p.title)}</title><link>${abs(p.url)}</link><guid isPermaLink="false">${site.baseUrl}/?p=${p.id}</guid><pubDate>${jst(p.date).toUTCString()}</pubDate><description>${e(excerpt(p.body, 110))}</description></item>`).join("\n")}\n</channel></rss>\n`);
console.log(`dist: 記事${posts.length} カテゴリ${cats.length} 年${years.length}`);
