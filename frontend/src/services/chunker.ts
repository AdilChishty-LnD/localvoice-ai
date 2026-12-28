/** How naturally the text pauses after a chunk. Decides how much silence follows it. */
export type Pause = "paragraph" | "sentence" | "clause" | "word";

export interface TextChunk {
  text: string;
  pause: Pause;
}

const hasSpeech = (text: string) => /[\p{L}\p{N}]/u.test(text);

// "Dr. Smith" and "e.g. this" are not sentence ends.
const ABBREVIATION = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|No|Fig|approx|Inc|Ltd|Co)\.\s*$/i;

function sentences(paragraph: string): string[] {
  const raw =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(paragraph), (s) => s.segment)
      : (paragraph.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*\s*|$)|[.!?…]+\s*/g) ?? [paragraph]);
  const out: string[] = [];
  for (const part of raw) {
    if (out.length && ABBREVIATION.test(out[out.length - 1])) out[out.length - 1] += part;
    else out.push(part);
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Break one over-long sentence at clause marks, then spaces, and only then mid-word. */
function splitLong(sentence: string, max: number): TextChunk[] {
  const out: TextChunk[] = [];
  let rest = sentence;
  while (rest.length > max) {
    const window = rest.slice(0, max + 1);
    let cut = -1;
    let pause: Pause = "word";
    for (const m of window.matchAll(/[,;:—–)\]]\s+/g)) {
      const end = m.index + m[0].length;
      if (end <= max && end >= max * 0.4) {
        cut = end;
        pause = "clause";
      }
    }
    if (cut < 0) {
      const space = window.lastIndexOf(" ");
      cut = space > 0 ? space : max;
      // Never cut a surrogate pair in half.
      if (space <= 0 && /[\uD800-\uDBFF]/.test(rest[cut - 1]) && cut > 1) cut--;
    }
    out.push({ text: rest.slice(0, cut).trim(), pause });
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push({ text: rest, pause: "sentence" });
  return out;
}

/**
 * Split text into chunks of at most `max` characters. Every spoken character is kept:
 * joining the chunks gives the original text apart from whitespace and symbol-only lines.
 */
export function chunkText(text: string, max: number): TextChunk[] {
  const chunks: TextChunk[] = [];
  for (const paragraph of text.replace(/\r\n?/g, "\n").split(/\n+/)) {
    const clean = paragraph.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    let current = "";
    const flush = () => {
      if (current) chunks.push({ text: current, pause: "sentence" });
      current = "";
    };
    for (const sentence of sentences(clean)) {
      if (sentence.length > max) {
        flush();
        chunks.push(...splitLong(sentence, max));
      } else if (current && current.length + 1 + sentence.length > max) {
        flush();
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
    flush();
    if (chunks.length) chunks[chunks.length - 1].pause = "paragraph";
  }
  return chunks.filter((c) => hasSpeech(c.text));
}

/**
 * Split until `measure(chunk) <= limit` for every chunk. Engines use this for their
 * token limits, so an over-long chunk is divided and never truncated.
 */
export async function splitToFit(
  text: string,
  limit: number,
  measure: (text: string) => number | Promise<number>,
): Promise<TextChunk[]> {
  const size = await measure(text);
  if (size <= limit) return [{ text, pause: "sentence" }];
  if (text.length < 2) throw new Error("This text cannot be processed by the selected voice model.");
  let target = Math.max(1, Math.min(text.length - 1, Math.floor((text.length * limit * 0.95) / size)));
  let parts = chunkText(text, target);
  while (parts.length < 2 && target > 1) {
    target = Math.max(1, target >> 1);
    parts = chunkText(text, target);
  }
  const out: TextChunk[] = [];
  for (const part of parts) {
    const sub = await splitToFit(part.text, limit, measure);
    sub[sub.length - 1].pause = part.pause;
    out.push(...sub);
  }
  return out;
}
