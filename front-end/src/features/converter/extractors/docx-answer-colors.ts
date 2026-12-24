import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";
import type { AnswerColorMark } from "../types/converter.types";
import { decodeLegacyEncodedLineBreaks } from "../normalizers/legacy-linebreak.normalizer";

type Mark = Omit<AnswerColorMark, "lineIndex" | "label">;
type Span = { start: number; end: number; mark: Mark };
const optionMarker = /(?:^|[ \t])(?:\\?\*|★|✔)?[ \t]*(?:\[([A-H])\]|\(([A-H])\)|([A-H])[.):-])/gi;
const neutralHighlight = /^(?:none|auto|black|white|darkGray|lightGray)$/i;

function colored(value: string | null): value is string {
  return value !== null && /^[0-9a-f]{6}$/i.test(value) &&
    (value.slice(0, 2) !== value.slice(2, 4) || value.slice(0, 2) !== value.slice(4, 6));
}

const paragraphKey = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();

export async function readDocxAnswerColors(buffer: ArrayBuffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")?.async("string");
  const paragraphs = new Map<string, { entries: AnswerColorMark[][]; next: number }>();

  if (xml) {
    const document = new DOMParser().parseFromString(xml, "application/xml");
    const ns = document.documentElement.namespaceURI;
    const value = (element: Element | undefined, name = "val") => element?.getAttributeNS(ns, name) ?? null;
    const child = (element: Element | undefined, name: string) =>
      Array.from(element?.childNodes ?? []).find((node): node is Element =>
        node.nodeType === 1 && (node as Element).namespaceURI === ns && (node as Element).localName === name);
    const fillMark = (properties: Element | undefined): Mark | undefined => {
      const fill = value(child(properties, "shd"), "fill")?.toUpperCase() ?? null;
      return colored(fill) ? { type: "DOCX_HIGHLIGHT", description: `Nền màu #${fill} trong Word` } : undefined;
    };
    const runMark = (properties: Element | undefined, background?: Mark): Mark | undefined => {
      const highlight = value(child(properties, "highlight"));
      if (highlight && !neutralHighlight.test(highlight)) {
        return { type: "DOCX_HIGHLIGHT", description: `Tô sáng trong Word (${highlight})` };
      }
      const color = value(child(properties, "color"))?.toUpperCase() ?? null;
      return fillMark(properties) ?? (colored(color)
        ? { type: "DOCX_FONT_COLOR", description: `Chữ màu #${color} trong Word` }
        : background);
    };

    for (const paragraph of Array.from(document.getElementsByTagNameNS(ns, "p"))) {
      let text = "";
      const spans: Span[] = [];
      const background = fillMark(child(paragraph, "pPr"));
      function visit(node: Node, mark?: Mark) {
        if (node.nodeType !== 1) return;
        const element = node as Element;
        if (element.namespaceURI !== ns || ["p", "del", "moveFrom", "rPr", "pPr"].includes(element.localName)) return;
        if (["t", "tab", "br", "cr"].includes(element.localName)) {
          const fragment = element.localName === "t" ? (element.textContent ?? "")
            : element.localName === "tab" ? "\t" : "\n";
          if (mark && fragment.trim()) spans.push({ start: text.length, end: text.length + fragment.length, mark });
          text += fragment;
          return;
        }
        const nextMark = element.localName === "r" ? runMark(child(element, "rPr"), background) : mark;
        for (const item of Array.from(element.childNodes)) visit(item, nextMark);
      }
      for (const item of Array.from(paragraph.childNodes)) visit(item);
      const key = paragraphKey(decodeLegacyEncodedLineBreaks(text));
      if (!key) continue;
      const group = paragraphs.get(key) ?? { entries: [], next: 0 };
      group.entries.push(findOptionMarks(text, spans));
      paragraphs.set(key, group);
    }
  }

  return (text: string): AnswerColorMark[] => {
    const group = paragraphs.get(paragraphKey(text));
    return group?.entries[group.next++] ?? [];
  };
}

function findOptionMarks(text: string, spans: Span[]): AnswerColorMark[] {
  if (!spans.length) return [];
  const marks: AnswerColorMark[] = [];
  let offset = 0;
  let spanIndex = 0;
  const decodedText = decodeLegacyEncodedLineBreaks(text);
  const leadingSpace = decodedText.slice(0, decodedText.length - decodedText.trimStart().length);
  let decodedLineOffset = 1 - leadingSpace.split("\n").length;
  for (const line of text.split("\n")) {
    const candidates = [...line.matchAll(optionMarker)];
    const first = candidates[0];
    if (first?.index === 0) {
      const labelOf = (match: RegExpMatchArray) => (match[1] || match[2] || match[3]).toUpperCase();
      const options = candidates.filter((match, index) => !index ||
        labelOf(match).charCodeAt(0) === labelOf(first).charCodeAt(0) + index);
      for (const [index, option] of options.entries()) {
        const start = offset + option.index;
        const end = offset + (options[index + 1]?.index ?? line.length);
        while (spanIndex < spans.length && spans[spanIndex].end <= start) spanIndex++;
        for (let i = spanIndex; i < spans.length && spans[i].start < end; i++) {
          const span = spans[i];
          const markedText = text.slice(Math.max(span.start, start), Math.min(span.end, end));
          if (/[\p{L}\p{N}]/u.test(markedText)) {
            const lineIndex = decodedLineOffset + decodeLegacyEncodedLineBreaks(line.slice(0, option.index)).split("\n").length - 1;
            marks.push({ lineIndex, label: labelOf(option), ...span.mark });
            break;
          }
        }
      }
    }
    offset += line.length + 1;
    decodedLineOffset += decodeLegacyEncodedLineBreaks(line).split("\n").length;
  }
  return marks;
}
