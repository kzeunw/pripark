// Small, forgiving RSS 2.0 / RSS 1.0 / Atom parser plus HTML-to-text helpers.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', copy: '©', reg: '®', trade: '™', eacute: 'é',
  pound: '£', euro: '€', middot: '·', laquo: '«', raquo: '»', times: '×', uuml: 'ü', ouml: 'ö', auml: 'ä',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return NAMED[e] ?? NAMED[e.toLowerCase()] ?? m;
  });
}

/** HTML (or double-escaped HTML) to plain single-spaced text. */
export function toText(html = '') {
  let s = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  if (!/<\w/.test(s) && /&lt;\/?\w/.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<(script|style|figure|figcaption|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  s = decodeEntities(decodeEntities(s));
  return s.replace(/[ \t\u00a0\u200b]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

const block = (xml, name) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  return m ? m[1] : '';
};

const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? decodeEntities(m[1] ?? m[2]) : '';
};

function linkOf(entry) {
  const atom = [...entry.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /href=/i.test(t));
  if (atom.length) {
    const best = atom.find((t) => /rel=["']alternate["']/i.test(t)) ?? atom.find((t) => !/rel=/i.test(t)) ?? atom[0];
    return attr(best, 'href');
  }
  const link = toText(block(entry, 'link'));
  if (/^https?:/i.test(link)) return link;
  const guid = toText(block(entry, 'guid'));
  return /^https?:/i.test(guid) ? guid : '';
}

/** @returns {{title:string,url:string,html:string,text:string,published:number|null,author:string}[]} */
export function parseFeed(xml) {
  const entries = xml.match(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? [];
  return entries
    .map((e) => {
      const html = block(e, 'content:encoded') || block(e, 'content') || block(e, 'description') || block(e, 'summary');
      const lead = block(e, 'description') || block(e, 'summary') || html;
      const when = toText(
        block(e, 'pubDate') || block(e, 'published') || block(e, 'dc:date') || block(e, 'updated') || block(e, 'date'),
      );
      const t = Date.parse(when);
      return {
        title: toText(block(e, 'title')).replace(/\s+/g, ' '),
        url: linkOf(e).trim(),
        html: html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'),
        text: toText(lead),
        published: Number.isNaN(t) ? null : t,
        author: toText(block(e, 'dc:creator') || block(block(e, 'author'), 'name')),
      };
    })
    .filter((e) => e.url && (e.title || e.text));
}
