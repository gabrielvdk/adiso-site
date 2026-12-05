// Reads zip files (.mxl, .mscz) in the browser and in Node, without a library.
// Uses DecompressionStream('deflate-raw'), available in Chrome, Edge, Safari and Node 18+.

export const isZip = (u8) => u8[0] === 0x50 && u8[1] === 0x4b;

/** Text from bytes, honouring a UTF-16 byte-order mark. */
export function decodeText(u8) {
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
  return new TextDecoder('utf-8').decode(u8);
}

/** Opens a zip: { names: [...], read(name) -> Promise<Uint8Array> }. */
export function openZip(u8, what = 'zip') {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error(`Dit ${what}-bestand is geen geldig zip-bestand`);
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen));
    entries.set(name, { method, size, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  const read = async (name) => {
    const e = entries.get(name);
    if (!e) throw new Error(`${name} ontbreekt in het ${what}-bestand`);
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const data = u8.subarray(start, start + e.size);
    if (e.method === 0) return data;
    if (e.method !== 8) throw new Error(`Onbekende compressie in het ${what}-bestand`);
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
  return { names: [...entries.keys()], read };
}

/** The main file a zip's META-INF/container.xml points to, or null. */
export async function rootFileOf(zip, parseXml) {
  if (!zip.names.includes('META-INF/container.xml')) return null;
  const container = parseXml(decodeText(await zip.read('META-INF/container.xml')));
  const find = (n) => (n.name === 'rootfile' ? n : n.children.map(find).find(Boolean));
  return find(container)?.attrs['full-path'] ?? null;
}
