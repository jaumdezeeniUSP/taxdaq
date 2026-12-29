import { deflateRawSync } from "node:zlib";

// A local file header, the compressed bytes and what follows them in a ZIP.
export function zip(text, level) {
  const body = deflateRawSync(Buffer.from(text, "latin1"), { level });
  const name = Buffer.from("20261211_Convenios.csv"),
    extra = Buffer.alloc(9),
    head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0);
  head.writeUInt16LE(8, 8);
  head.writeUInt32LE(body.length, 18);
  head.writeUInt32LE(text.length, 22);
  head.writeUInt16LE(name.length, 26);
  head.writeUInt16LE(extra.length, 28);
  return Buffer.concat([head, name, extra, body, Buffer.from("PK\x01\x02end")]);
}
export const stream = (bytes, size = bytes.length) => {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(new Uint8Array(bytes.subarray(at, (at += size))));
    },
  });
};
