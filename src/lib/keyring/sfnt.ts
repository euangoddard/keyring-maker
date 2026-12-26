import { unzlibSync } from "fflate";

const WOFF = 0x774f4646;
const WOFF2 = 0x774f4632;
const SFNT_SIGNATURES = new Set([
  0x00010000, // TrueType
  0x4f54544f, // "OTTO", CFF outlines
  0x74727565, // "true", older Apple TrueType
]);

export class UnsupportedFontError extends Error {}

/** Returns plain TTF/OTF bytes, which is all HarfBuzz reads, unpacking WOFF if needed. */
export function toSfnt(bytes: Uint8Array): Uint8Array {
  if (bytes.byteLength < 12) {
    throw new UnsupportedFontError("That file is not a font.");
  }
  const signature = viewOf(bytes).getUint32(0);
  if (SFNT_SIGNATURES.has(signature)) return bytes;
  if (signature === WOFF) return unpackWoff(bytes);
  if (signature === WOFF2) {
    throw new UnsupportedFontError(
      "WOFF2 fonts are not supported. Use the TTF, OTF or WOFF version.",
    );
  }
  throw new UnsupportedFontError(
    "That file is not a font. Choose a TTF, OTF or WOFF file.",
  );
}

/** See https://www.w3.org/TR/WOFF/ for the layout. */
function unpackWoff(woff: Uint8Array): Uint8Array {
  const input = viewOf(woff);
  const tableCount = input.getUint16(12);

  const tables = Array.from({ length: tableCount }, (_, i) => {
    const entry = 44 + i * 20;
    const offset = input.getUint32(entry + 4);
    const packedLength = input.getUint32(entry + 8);
    const length = input.getUint32(entry + 12);
    const packed = woff.subarray(offset, offset + packedLength);
    return {
      tag: input.getUint32(entry),
      checksum: input.getUint32(entry + 16),
      data: packedLength < length ? unzlibSync(packed) : packed,
    };
  });

  const headerSize = 12 + tableCount * 16;
  const size = tables.reduce(
    (total, { data }) => total + align4(data.byteLength),
    headerSize,
  );
  const sfnt = new Uint8Array(size);
  const output = viewOf(sfnt);

  const entrySelector = Math.floor(Math.log2(tableCount));
  const searchRange = 2 ** entrySelector * 16;
  output.setUint32(0, input.getUint32(4));
  output.setUint16(4, tableCount);
  output.setUint16(6, searchRange);
  output.setUint16(8, entrySelector);
  output.setUint16(10, tableCount * 16 - searchRange);

  let offset = headerSize;
  tables.forEach(({ tag, checksum, data }, i) => {
    const entry = 12 + i * 16;
    output.setUint32(entry, tag);
    output.setUint32(entry + 4, checksum);
    output.setUint32(entry + 8, offset);
    output.setUint32(entry + 12, data.byteLength);
    sfnt.set(data, offset);
    offset += align4(data.byteLength);
  });
  return sfnt;
}

const align4 = (n: number) => (n + 3) & ~3;

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
