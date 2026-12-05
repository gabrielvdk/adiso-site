// A small XML reader, enough for MusicXML. Works in the browser and in Node (for the tests).
// Produces { name, attrs, children, text } nodes.

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTITIES[e] ?? m;
});

export function parseXml(src) {
  const s = src
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE(?:[^[>]|\[[\s\S]*?\])*>/gi, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  const root = { name: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(s))) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { top.text += decode(m[5]); continue; }
    if (m[1]) {
      if (stack.length > 1 && top.name === m[2]) stack.pop();
      else throw new Error(`XML klopt niet: </${m[2]}> zonder begin`);
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[2] ?? a[3]);
    const node = { name: m[2], attrs, children: [], text: '' };
    top.children.push(node);
    if (!m[4]) stack.push(node);
  }
  if (stack.length !== 1) throw new Error(`XML klopt niet: <${stack[stack.length - 1].name}> wordt niet afgesloten`);
  const el = root.children[0];
  if (!el) throw new Error('Leeg XML-bestand');
  return el;
}

export const child = (node, name) => node?.children.find((c) => c.name === name) ?? null;
export const childrenOf = (node, name) => node?.children.filter((c) => c.name === name) ?? [];
/** Text of a descendant path like 'pitch/step', or null. */
export function textAt(node, path) {
  let n = node;
  for (const part of path.split('/')) { n = child(n, part); if (!n) return null; }
  return n.text.trim();
}
