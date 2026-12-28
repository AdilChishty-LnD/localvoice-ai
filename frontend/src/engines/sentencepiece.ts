/**
 * Minimal SentencePiece unigram encoder. Reads the vocabulary from a tokenizer.model
 * protobuf and finds the highest-scoring segmentation (Viterbi).
 */
const SPACE = "\u2581";
const enum PieceType {
  Unknown = 2,
  Control = 3,
  UserDefined = 4,
  Byte = 6,
}

export class SentencePiece {
  private pieces = new Map<string, { id: number; score: number }>();
  private bytes = new Map<number, number>();
  private unknownId = 0;
  private minScore = 0;
  private maxLength = 1;

  constructor(model: Uint8Array) {
    const view = new DataView(model.buffer, model.byteOffset, model.byteLength);
    const text = new TextDecoder();
    let pos = 0;
    const varint = () => {
      let value = 0;
      let factor = 1;
      for (;;) {
        const b = model[pos++];
        value += (b & 0x7f) * factor;
        if (b < 0x80) return value;
        factor *= 128;
      }
    };
    const skip = (wire: number) => {
      if (wire === 0) varint();
      else if (wire === 1) pos += 8;
      else if (wire === 2) {
        const length = varint(); // moves pos, so it must run before the addition
        pos += length;
      }
      else if (wire === 5) pos += 4;
      else throw new Error("Unsupported tokenizer file");
    };
    let id = 0;
    while (pos < model.length) {
      const tag = varint();
      if (tag >> 3 === 2 && (tag & 7) === 2) {
        const end = varint() + pos;
        while (pos < end) {
          const t = varint();
          if (t >> 3 === 3 && (t & 7) === 0) {
            if (varint() !== 1) throw new Error("Only unigram tokenizers are supported");
          } else skip(t & 7);
        }
        continue;
      }
      if (tag >> 3 !== 1 || (tag & 7) !== 2) {
        skip(tag & 7);
        continue;
      }
      const end = varint() + pos;
      let piece = "";
      let score = 0;
      let type = 1;
      while (pos < end) {
        const t = varint();
        if (t >> 3 === 1) {
          const n = varint();
          piece = text.decode(model.subarray(pos, pos + n));
          pos += n;
        } else if (t >> 3 === 2) {
          score = view.getFloat32(pos, true);
          pos += 4;
        } else if (t >> 3 === 3) type = varint();
        else skip(t & 7);
      }
      if (type === PieceType.Unknown) this.unknownId = id;
      else if (type === PieceType.Byte) this.bytes.set(parseInt(piece.slice(3, 5), 16), id);
      else if (type !== PieceType.Control) {
        this.pieces.set(piece, { id, score: type === PieceType.UserDefined ? 0 : score });
        this.minScore = Math.min(this.minScore, score);
        this.maxLength = Math.max(this.maxLength, piece.length);
      }
      id++;
    }
    if (!this.pieces.size) throw new Error("The tokenizer file is empty");
  }

  encode(text: string): number[] {
    const normalized = text.normalize("NFKC").replace(/\s+/g, " ").trim();
    if (!normalized) return [];
    const input = SPACE + normalized.replaceAll(" ", SPACE);
    const n = input.length;
    const best = new Float64Array(n + 1).fill(-Infinity);
    const from = new Int32Array(n + 1);
    const token = new Int32Array(n + 1);
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] === -Infinity) continue;
      const charLength = input.codePointAt(i)! > 0xffff ? 2 : 1;
      let single = false;
      for (let len = 1; len <= this.maxLength && i + len <= n; len++) {
        const hit = this.pieces.get(input.slice(i, i + len));
        if (!hit) continue;
        if (len === charLength) single = true;
        if (best[i] + hit.score > best[i + len]) {
          best[i + len] = best[i] + hit.score;
          from[i + len] = i;
          token[i + len] = hit.id;
        }
      }
      const unknown = best[i] + this.minScore - 10;
      if (!single && unknown > best[i + charLength]) {
        best[i + charLength] = unknown;
        from[i + charLength] = i;
        token[i + charLength] = -1;
      }
    }
    const out: number[][] = [];
    for (let end = n; end > 0; end = from[end]) {
      if (token[end] >= 0) out.push([token[end]]);
      else if (this.bytes.size) {
        const raw = new TextEncoder().encode(input.slice(from[end], end));
        out.push(Array.from(raw, (b) => this.bytes.get(b) ?? this.unknownId));
      } else out.push([this.unknownId]);
    }
    return out.reverse().flat();
  }
}
