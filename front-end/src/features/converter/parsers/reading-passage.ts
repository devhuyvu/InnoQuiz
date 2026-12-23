export interface ReadingPassage {
  text: string;
  first?: number;
  last?: number;
}

const readingInstruction = /^(?:(?:đọc(?:\s+(?:kỹ|kĩ))?|dựa vào|sử dụng|cho)\s+(?:các\s+)?(?:đoạn(?:\s+(?:văn|trích|thơ))?|văn bản|bài đọc|ngữ liệu|thông tin)|read\s+(?:the\s+)?(?:following\s+)?(?:passage|text|article|paragraph))(?=\s|[:.,(]|$)/iu;
const readingHeading = /^(?:đoạn văn|đoạn trích|bài đọc|ngữ liệu|văn bản|(?:reading\s+)?passage)(?:\s+(?:sau|dưới đây|\d+|[IVX]+))?\s*(?:[:.(]|$)/iu;
const range = /(?:câu(?:\s+hỏi)?|questions?)\s*(?:(?:từ|from)\s*)?(?:câu\s*)?(\d+)\s*(?:[-–—]|đến|tới|và|to|through|and)\s*(?:câu\s*)?(\d+)/iu;

export function isReadingHeader(line: string): boolean {
  return readingHeading.test(line) || (!line.endsWith("?") && readingInstruction.test(line));
}

export function readPassage(lines: string[]): ReadingPassage {
  // A PDF may wrap the instruction and the question range onto separate lines.
  const header = lines.slice(0, 3).join(" ");
  const match = header.match(range);
  const end = match ? (match.index ?? 0) + match[0].length : 0;
  const colon = header.indexOf(":");
  const text = lines.join(" ");
  const body = colon >= 0 && (colon < lines[0].length || (end && colon === end))
    ? text.slice(colon + 1)
    : text.slice(Math.max(end, lines[0].length)).replace(/^[.:\s]+/, "");
  return {
    text: body.trim().replace(/\s+/g, " "),
    first: match ? Number(match[1]) : undefined,
    last: match ? Number(match[2]) : undefined,
  };
}

export function inferPassage(lines: string[]): ReadingPassage | undefined {
  // Only infer a paragraph when introductory prose has sentence punctuation.
  const start = lines.findIndex((line) => /[\p{Ll}]/u.test(line));
  if (start < 0) return;
  const text = lines.slice(start).join(" ").trim();
  if (!/[.!…]["”»]?$/.test(text) || text.split(/\s+/).length < 10) return;
  if (/^(?:chọn|hãy|đề thi|thời gian|lưu ý|hướng dẫn|choose|select|instructions)\s/iu.test(text)) return;
  return { text };
}
