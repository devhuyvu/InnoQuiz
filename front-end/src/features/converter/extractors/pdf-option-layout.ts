import type { PdfTextLine } from "./pdf-answer-colors";

const optionPrefix = /^\s*(?:\*|★|✔)?\s*([A-H])[.)]\s+/;
const columnPairs: Record<string, string> = { A: "B", C: "D", E: "F", G: "H" };

function joinLines(first: PdfTextLine, next: PdfTextLine): PdfTextLine {
  const offset = first.raw.length + 1;
  return {
    y: first.y,
    raw: `${first.raw} ${next.raw}`,
    text: `${first.text} ${next.text}`,
    runs: [...first.runs, ...next.runs.map((run) => ({ ...run, start: run.start + offset }))],
  };
}

function splitColumnRow(line: PdfTextLine): PdfTextLine[] {
  const left = line.runs.find(({ item }) => item.str.trim());
  const label = line.text.match(optionPrefix)?.[1];
  if (!left || !label || !columnPairs[label] || line.text.includes("\n")) return [line];

  // The second label must begin a positioned text run across a visible gutter.
  let previousEnd = left.item.transform[4];
  for (const { start, item } of line.runs) {
    if (!item.str.trim()) continue;
    const x = item.transform[4];
    if (
      x - left.item.transform[4] >= 90 && x - previousEnd >= 12 &&
      item.str.match(optionPrefix)?.[1] === columnPairs[label]
    ) {
      const leftRaw = line.raw.slice(0, start);
      const rightRaw = line.raw.slice(start);
      return [
        { ...line, raw: leftRaw, text: leftRaw.trim(), runs: line.runs.filter((run) => run.start < start) },
        {
          ...line, raw: rightRaw, text: rightRaw.trim(),
          runs: line.runs.filter((run) => run.start >= start).map((run) => ({ ...run, start: run.start - start })),
        },
      ];
    }
    previousEnd = x + item.width;
  }
  return [line];
}

/** Reassemble option rows that PDF producers may emit in column order or in paint order. */
export function restorePdfOptionColumns(lines: PdfTextLine[]): PdfTextLine[] {
  const fragments = lines.flatMap(splitColumnRow);
  const result: PdfTextLine[] = [];

  for (let index = 0; index < fragments.length; index++) {
    let left = fragments[index];
    const leftLabel = left.text.match(optionPrefix)?.[1];
    const rightLabel = leftLabel && columnPairs[leftLabel];
    const leftItem = left.runs.find(({ item }) => item.str.trim())?.item;
    if (!rightLabel || !leftItem || left.text.includes("\n")) {
      result.push(left);
      continue;
    }

    const leftX = leftItem.transform[4];
    const lineHeight = Math.max(12, 1.6 * leftItem.height);
    const isContinuation = (line: PdfTextLine, previousY: number, columnX: number) => {
      const x = line.runs.find(({ item }) => item.str.trim())?.item.transform[4];
      return x !== undefined && Math.abs(x - columnX) <= 10 &&
        line.y > previousY + 2 && line.y - previousY <= lineHeight &&
        !line.text.includes("\n") && !optionPrefix.test(line.text) &&
        !/^(?:câu|question|phần|part|chương|chapter)\s*\d|^(?:\d+\s*[.)]|https?:\/\/)/iu.test(line.text);
    };

    // Chrome may emit the wrapped lines of A before emitting B at A's original Y.
    let rightIndex = index + 1;
    let leftY = left.y;
    while (rightIndex < fragments.length && isContinuation(fragments[rightIndex], leftY, leftX)) {
      leftY = fragments[rightIndex++].y;
    }
    let right = fragments[rightIndex];
    const rightX = right?.runs.find(({ item }) => item.str.trim())?.item.transform[4];
    if (rightX === undefined || rightX - leftX < 90 || Math.abs(right.y - left.y) > 2 ||
        right.text.match(optionPrefix)?.[1] !== rightLabel) {
      result.push(left);
      continue;
    }

    for (let cursor = index + 1; cursor < rightIndex; cursor++) left = joinLines(left, fragments[cursor]);
    let rightY = right.y;
    index = rightIndex;
    while (index + 1 < fragments.length) {
      const next = fragments[index + 1];
      if (isContinuation(next, leftY, leftX)) {
        left = joinLines(left, next);
        leftY = next.y;
      } else if (isContinuation(next, rightY, rightX)) {
        right = joinLines(right, next);
        rightY = next.y;
      } else {
        break;
      }
      index++;
    }
    result.push(left, right);
  }

  return result;
}
