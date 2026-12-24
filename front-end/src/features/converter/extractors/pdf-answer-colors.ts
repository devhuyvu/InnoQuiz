import { OPS } from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, TextItem } from "pdfjs-dist/types/src/display/api";
import type { AnswerColorMark } from "../types/converter.types";

export type PdfTextRun = { start: number; item: TextItem };
export type PdfTextLine = { y: number; raw: string; text: string; runs: PdfTextRun[] };
type Rect = { left: number; top: number; right: number; bottom: number };
type Color = "yellow" | "red";
type CanvasHandle = { context: CanvasRenderingContext2D };
type Viewport = ReturnType<PDFPageProxy["getViewport"]>;

// Match option labels only. Text inside a question stem or a paragraph is never sampled.
const labelPattern = /(?:^|\s)(?:[\\*★✔]\s*)?(?:\[([A-H])\]|\(([A-H])\)|([A-H])[.):-])(?=\s|$)/gi;

function colorOf(red: number, green: number, blue: number): Color | undefined {
  if (red >= 200 && green >= 180 && Math.min(red, green) - blue >= 48) return "yellow";
  if (red >= 125 && red - green >= 31 && red - blue >= 36 && Math.abs(green - blue) <= 55) return "red";
}

function containsAnswerColors(ops: Awaited<ReturnType<PDFPageProxy["getOperatorList"]>>) {
  return ops.fnArray.some((fn, index) => {
    if (fn === OPS.beginAnnotation) return true;
    if (fn !== OPS.setFillRGBColor && fn !== OPS.setStrokeRGBColor) return false;
    const rgb = ops.argsArray[index];
    return rgb && Boolean(colorOf(rgb[0], rgb[1], rgb[2]));
  });
}

function optionRanges(line: string) {
  const matches = [...line.matchAll(labelPattern)];
  if (!matches.length || line.slice(0, matches[0].index).trim()) return [];
  const ranges: { label: string; start: number; markerEnd: number; end: number }[] = [];
  for (const match of matches) {
    const label = (match[1] || match[2] || match[3]).toUpperCase();
    const previous = ranges.at(-1);
    if (previous) {
      // A parameter such as "String[] a)" inside option B is part of its text.
      if (label.charCodeAt(0) !== previous.label.charCodeAt(0) + 1) continue;
      previous.end = match.index;
    }
    ranges.push({
      label,
      start: match.index + match[0].length - match[0].trimStart().length,
      markerEnd: match.index + match[0].length,
      end: line.trimEnd().length,
    });
  }
  return ranges;
}

function rangeBounds(runs: PdfTextRun[], start: number, end: number, viewport: Viewport): Rect | undefined {
  let bounds: Rect | undefined;
  for (const { start: runStart, item } of runs) {
    const from = Math.max(0, start - runStart);
    const to = Math.min(item.str.length, end - runStart);
    if (to <= from || !item.str.slice(from, to).trim()) continue;

    const x = item.transform[4];
    const y = item.transform[5];
    const startX = x + (item.width * from) / item.str.length;
    const endX = x + (item.width * to) / item.str.length;
    const height = item.height || Math.hypot(item.transform[2], item.transform[3]);
    const [ax, ay] = viewport.convertToViewportPoint(startX, y - height * 0.15);
    const [bx, by] = viewport.convertToViewportPoint(endX, y + height * 0.8);
    const rect = { left: Math.min(ax, bx), top: Math.min(ay, by), right: Math.max(ax, bx), bottom: Math.max(ay, by) };
    bounds = bounds ? {
      left: Math.min(bounds.left, rect.left), top: Math.min(bounds.top, rect.top),
      right: Math.max(bounds.right, rect.right), bottom: Math.max(bounds.bottom, rect.bottom),
    } : rect;
  }
  return bounds;
}

function sampleColor(context: CanvasRenderingContext2D, rect?: Rect): Color | undefined {
  if (!rect) return undefined;
  const left = Math.max(0, Math.floor(rect.left));
  const top = Math.max(0, Math.floor(rect.top));
  const right = Math.min(context.canvas.width, Math.ceil(rect.right));
  const bottom = Math.min(context.canvas.height, Math.ceil(rect.bottom));
  if (left >= right || top >= bottom) return undefined;

  const { data } = context.getImageData(left, top, right - left, bottom - top);
  let yellow = 0;
  let red = 0;
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) {
    const color = colorOf(data[i], data[i + 1], data[i + 2]);
    if (color === "yellow") yellow++;
    else if (color === "red") red++;
    else if (Math.max(data[i], data[i + 1], data[i + 2]) < 168) dark++;
  }
  const pixels = data.length / 4;
  if (yellow / pixels >= 0.28) return "yellow";
  if (red / pixels >= 0.25) return "red";
  // Red font has sparse ink on white. Require red to dominate other ink.
  if (red >= 5 && red / pixels >= 0.017 && red >= dark * 1.6) return "red";
}

export async function readPdfAnswerColors(
  pdf: PDFDocumentProxy,
  page: PDFPageProxy,
  ops: Awaited<ReturnType<PDFPageProxy["getOperatorList"]>>,
  lines: PdfTextLine[],
  signal?: AbortSignal,
): Promise<AnswerColorMark[]> {
  if (!containsAnswerColors(ops)) return [];
  const candidates = lines.map(({ raw }) => optionRanges(raw));
  if (candidates.every((ranges) => ranges.length === 0)) return [];

  const factory = pdf.canvasFactory as { create(width: number, height: number): CanvasHandle; destroy(handle: CanvasHandle): void };
  const unit = page.getViewport({ scale: 1 });
  const scale = Math.min(2, Math.sqrt(3_000_000 / (unit.width * unit.height)));
  const viewport = page.getViewport({ scale });
  const surface = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
  try {
    const render = page.render({ canvasContext: surface.context, viewport });
    const cancel = () => render.cancel();
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      signal?.throwIfAborted();
      await render.promise;
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
    const marks: AnswerColorMark[] = [];
    candidates.forEach((ranges, lineIndex) => {
      const { runs } = lines[lineIndex];
      for (const { label, start, markerEnd, end } of ranges) {
        const color = sampleColor(surface.context, rangeBounds(runs, start, end, viewport))
          ?? sampleColor(surface.context, rangeBounds(runs, start, markerEnd, viewport));
        if (color) marks.push({
          lineIndex, label, type: "PDF_COLOR",
          description: color === "yellow" ? "Tô vàng trong PDF" : "Đánh dấu đỏ trong PDF",
        });
      }
    });
    return marks;
  } finally {
    factory.destroy(surface);
  }
}
