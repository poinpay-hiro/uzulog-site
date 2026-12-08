// 昔の記事の装飾を共通の見た目にそろえる（文字は変えない）。対応表は ops 報告177 §5 で確定したもの
const TAG = /<!--[\s\S]*?-->|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? ""]));
const KEEP = { a: ["href", "rel"], img: ["src", "width", "height", "alt", "loading"], iframe: ["src", "title", "loading", "allowfullscreen"], video: ["src", "controls", "preload", "playsinline"], blockquote: ["cite"], abbr: ["title"] };
const CLS = /^(tweet|linkcard|embed-link|amazon-link|youtube|sb-[\w-]+)$/;
function rgb(v) {
  let m = v.match(/^#([0-9a-f]{6})$/i); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = v.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/); return m && m.slice(1).map(Number);
}
function color(v) {
  const c = rgb(v.trim()); if (!c) return null; const [r, g, b] = c;
  if (Math.max(...c) - Math.min(...c) < 50) return null; // 黒・灰は本文の色に
  return r >= 150 && g <= 60 && b <= 60 ? "red" : "em"; // 赤は1色に、ほかの色は太字に
}
export function decor(html) {
  let h = html.replace(TAG, (t, end, name, rest) => {
    if (!name) return ""; // コメントは出さない
    name = name.toLowerCase(); const out = name === "h1" ? "h2" : name === "font" ? "span" : name;
    if (end) return `</${out}>`;
    const a = attrs(rest), c = new Set(), st = Object.fromEntries((a.style || "").replace(/&quot;/g, "").split(";").filter((x) => x.includes(":")).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i).trim(), x.slice(i + 1).replace("!important", "").trim()]; }));
    const head = /^h\d$/.test(name);
    for (const k of (a.class || "").split(/\s+/)) {
      if (CLS.test(k)) c.add(k); else if (k === "oomozi" && !head) c.add("big"); else if (k === "hutoaka" || k === "red") c.add("red"); else if (k === "huto") c.add("em"); else if (k === "redbox" || k === "yellowbox") c.add("box"); else if (k === "text-center") c.add("center");
    }
    if (name !== "br" && name !== "hr") {
      const fs = st["font-size"] || "";
      if (!head && (/large$|^300%$/.test(fs) || parseFloat(fs) >= 18 || +a.size >= 4)) c.add("big");
      const k = name !== "a" && color(st.color || (name === "font" ? a.color : "") || ""); if (k) c.add(k);
      if (st["font-weight"] === "bold" && !head) c.add("em");
      if (st["text-align"] === "center") c.add("center");
      if (st["text-decoration"] === "line-through") c.add("st");
      if (name === "blockquote" && st.border === "none") c.add("indent");
      if (name === "div" && /7px$/.test(st["border-width"] || "")) c.add("hd");
    }
    const keep = (KEEP[name] || []).filter((k) => k in a).map((k) => (a[k] === "" && k !== "alt" ? ` ${k}` : ` ${k}="${a[k]}"`)).join("");
    return `<${out}${c.size ? ` class="${[...c].join(" ")}"` : ""}${keep}>`;
  });
  const E = "(?:\\s|&nbsp;|​|<br>|</?(?:span|b|strong|u|i|em)(?: class=\"[^\"]*\")?>)*";
  h = h.replace(new RegExp(`<(h[2-6])>(${E})</\\1>`, "g"), '<p class="sp">$2</p>'); // 文字の無い見出しは空行に
  h = h.replace(new RegExp(`<p(?: class="[^"]*")?>(${E})</p>`, "g"), (t, x) => (/&nbsp;| |<br>/.test(x) ? `<p class="sp">${x}</p>` : x.replace(/<[^>]+>/g, "")));
  return h;
}
// 比べるための文字だけの形
export const plain = (h) => h.replace(/<!--[\s\S]*?-->|<[^>]+>/g, "").replace(/&nbsp;|\s/g, "");
