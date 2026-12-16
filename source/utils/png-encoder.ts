/**
 * png-encoder — minimal, dependency-free PNG encoder for RGBA8 buffers.
 *
 * The scene process reads back raw RGBA pixels (it has no PNG encoder), and the
 * plugin (Node) process encodes them here. We avoid pulling in pngjs/upng so the
 * extension stays zero-dependency; zlib (Node built-in) handles compression.
 *
 * Input: tightly-packed top-down RGBA bytes (4 * width * height), width, height.
 * Output: a Buffer containing a valid 8-bit truecolour-with-alpha PNG.
 */

import * as zlib from 'zlib';

// CRC-32 table (IEEE), built once.
const CRC_TABLE: number[] = (() => {
    const table: number[] = new Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
})();

function crc32(buf: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

/** Build one PNG chunk: length + type + data + CRC(type+data). */
function chunk(type: string, data: Buffer): Buffer {
    const typeBuf = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crc]);
}

/**
 * Encode top-down RGBA8 pixels into a PNG Buffer.
 *
 * @param rgba   tightly-packed RGBA bytes, length must be 4*width*height
 * @param width  image width in pixels
 * @param height image height in pixels
 */
export function encodePNG(rgba: Uint8Array | Buffer, width: number, height: number): Buffer {
    const expected = width * height * 4;
    if (rgba.length < expected) {
        throw new Error(`encodePNG: got ${rgba.length} bytes, need ${expected} for ${width}x${height} RGBA`);
    }

    // PNG signature.
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    // IHDR: width, height, bit depth 8, colour type 6 (RGBA), default filter/interlace.
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;   // bit depth
    ihdr[9] = 6;   // colour type RGBA
    ihdr[10] = 0;  // compression
    ihdr[11] = 0;  // filter
    ihdr[12] = 0;  // interlace

    // Raw image data: each scanline prefixed with filter-type byte 0 (None).
    const rowBytes = width * 4;
    const rawSize = (rowBytes + 1) * height;
    const raw = Buffer.alloc(rawSize);
    for (let y = 0; y < height; y++) {
        const srcOff = y * rowBytes;
        const dstOff = y * (rowBytes + 1);
        raw[dstOff] = 0; // filter: None
        for (let x = 0; x < rowBytes; x++) {
            raw[dstOff + 1 + x] = rgba[srcOff + x];
        }
    }

    const compressed = zlib.deflateSync(raw, { level: 6 });

    return Buffer.concat([
        signature,
        chunk('IHDR', ihdr),
        chunk('IDAT', compressed),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}
