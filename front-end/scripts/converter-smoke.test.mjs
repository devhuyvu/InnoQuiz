import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true },
  appType: "custom",
});

try {
  const { convertDocumentBlocks, convertText } = await server.ssrLoadModule(
    "/src/features/converter/services/converter.service.ts",
  );
  const { restorePdfOptionColumns } = await server.ssrLoadModule(
    "/src/features/converter/extractors/pdf-option-layout.ts",
  );

  function pdfLine(y, ...columns) {
    let raw = "";
    const runs = columns.map(([x, str]) => {
      if (raw) raw += " ";
      const start = raw.length;
      raw += str;
      return { start, item: { str, transform: [1, 0, 0, 1, x, y], width: 5 * str.length, height: 10 } };
    });
    return { y, raw, text: raw, runs };
  }

  const pdfLayout = restorePdfOptionColumns([
    pdfLine(140, [40, "A. (1) và (4)"], [300, "*B. (2), (3) và (4)"]),
    pdfLine(158, [40, "C. Biên dịch rồi"]),
    pdfLine(172, [40, "thực thi"]),
    pdfLine(158, [300, "D. Thực thi rồi"]),
    pdfLine(172, [300, "biên dịch"]),
  ]);
  assert.deepEqual(pdfLayout.map((line) => line.text), [
    "A. (1) và (4)", "*B. (2), (3) và (4)", "C. Biên dịch rồi thực thi", "D. Thực thi rồi biên dịch",
  ]);

  const pdfReview = convertDocumentBlocks([{
    type: "TEXT", sourceFormat: "PDF", order: 0, content: [
      "Câu 68: Xếp đúng thứ tự các bước:",
      "1. Viết mã nguồn", "2. Biên dịch", "3. Kiểm tra", "4. Thực thi",
      ...pdfLayout.map((line) => line.text),
      'Câu 69: Xử lý lỗi "Connection error" như thế nào?',
      "try {", "connect();", "} catch (IOException e) {", "e.printStackTrace();", "}",
      "A. <<", "*B. !", 'C. " "', "D. [ ]", "--- HẾT ---", "Dòng chân trang",
    ].join("\n"),
  }]).normalized.sections[0].questions;
  assert.deepEqual(pdfReview.map((q) => q.sourceNumber), [68, 69]);
  assert.match(pdfReview[0].content, /1\. Viết mã nguồn.*4\. Thực thi/);
  assert.deepEqual(pdfReview[0].options.map((o) => o.content), [
    "(1) và (4)", "(2), (3) và (4)", "Biên dịch rồi thực thi", "Thực thi rồi biên dịch",
  ]);
  assert.ok(pdfReview[1].content.includes("e.printStackTrace();"));
  assert.deepEqual(pdfReview[1].options.map((o) => o.content), ["<<", "!", '" "', "[ ]"]);
  assert.ok(pdfReview.every((q) => q.parseStatus === "VALID" && q.options[1].isCorrect));

  const missingSpaces = convertText(`Câu1:ViệtNamlàgì?
A.HàNội
B.ĐàNẵng
C.Huế
D.Hồ Chí Minh
Đáp án: A`);
  const missingSpacesQuestion = missingSpaces.normalized.sections[0].questions[0];
  assert.equal(missingSpacesQuestion.order, 1);
  assert.equal(missingSpacesQuestion.options.length, 4);
  assert.equal(missingSpacesQuestion.correctOptionIds.length, 1);
  assert.equal(missingSpacesQuestion.options[0].isCorrect, true);

  const earlyAnswerKey = convertText(`Câu 1: Thành phố nào là thủ đô của Việt Nam?
A. Hải Phòng
Đáp án: B
B. Hà Nội
C. Đà Nẵng
D. Cần Thơ`);
  const earlyAnswerQuestion = earlyAnswerKey.normalized.sections[0].questions[0];
  assert.deepEqual(earlyAnswerQuestion.options.map((option) => option.label), ["A", "B", "C", "D"]);
  assert.equal(earlyAnswerQuestion.options[1].isCorrect, true);

  const excessiveSpaces = convertText(`Câu 1: Văn bản có khoảng cách.
A. V i ệ t     N a m
B. Đà Nẵng
C. Huế
D. Cần Thơ
Đáp án: A`);
  assert.equal(excessiveSpaces.normalized.sections[0].questions[0].options[0].content, "Việt Nam");

  const sections = convertText(`PHẦN 1: Cơ bản
1. Câu hỏi một?
A. Một    B. Hai    C. Ba    D. Bốn
Answer: A

PHẦN 2: Nâng cao
51. Câu hỏi hai?
A. Một
B. Hai
C. Ba
D. Bốn
Key: C`);
  assert.equal(sections.normalized.sections.length, 2);
  assert.deepEqual(sections.normalized.sections.map((section) => section.questions.map((question) => question.order)), [[1], [1]]);
  assert.equal(sections.normalized.sections[0].questions[0].options.length, 4);
  assert.equal(sections.normalized.sections[1].questions[0].options[2].isCorrect, true);

  const noSections = convertText(`Câu 1: Một câu hỏi.
A. Một
B. Hai
C. Ba
D. Bốn
Đáp án: A
Câu 2: Câu tiếp theo.
A. Một
B. Hai
C. Ba
D. Bốn
Đáp án: B`);
  assert.equal(noSections.normalized.sections.length, 1);
  assert.deepEqual(noSections.normalized.sections[0].questions.map((question) => question.order), [1, 2]);

  const noAnswer = convertText(`Câu 1: Chưa có đáp án?
A. Một
B. Hai
C. Ba
D. Bốn`);
  assert.equal(noAnswer.normalized.sections[0].questions[0].answerDetected, false);
  assert.equal(noAnswer.normalized.sections[0].questions[0].status, "VALID");
  assert.equal(noAnswer.normalized.sections[0].questions[0].answerStatus, "MISSING");
  assert.deepEqual(noAnswer.normalized.sections[0].questions[0].correctOptionIds, []);

  const conflictingAnswer = convertText(`Câu 1: Đáp án xung đột?
*A. Một
B. Hai
C. Ba
D. Bốn
Đáp án: C`);
  assert.equal(conflictingAnswer.normalized.sections[0].questions[0].status, "NEEDS_REVIEW");
  assert.deepEqual(conflictingAnswer.normalized.sections[0].questions[0].correctOptionIds, []);

  const imageBlocks = convertDocumentBlocks([
    { type: "TEXT", content: "Câu 1: Chọn hình đúng.", order: 0 },
    {
      type: "IMAGE",
      order: 1,
      image: { assetId: "question-image", mimeType: "image/png", dataUrl: "data:image/png;base64,AA==", blockIndex: 1, confidence: 0.95 },
    },
    { type: "TEXT", content: "A. Hình A", order: 2 },
    {
      type: "IMAGE",
      order: 3,
      image: { assetId: "option-image", mimeType: "image/png", dataUrl: "data:image/png;base64,AA==", blockIndex: 3, confidence: 0.95 },
    },
    { type: "TEXT", content: "B. Hình B\nC. Hình C\nD. Hình D\nĐáp án: A", order: 4 },
  ]);
  const imageQuestion = imageBlocks.normalized.sections[0].questions[0];
  assert.equal(imageQuestion.media.length, 1);
  assert.equal(imageQuestion.options[0].media.length, 1);

  const uncertainImage = convertDocumentBlocks([
    { type: "TEXT", content: "Câu 1: Câu hỏi có hình.", order: 0 },
    {
      type: "IMAGE",
      order: 1,
      image: { assetId: "uncertain-image", mimeType: "image/png", blockIndex: 1, confidence: 0.3 },
    },
  ]);
  assert.equal(uncertainImage.normalized.unassignedMedia.length, 1);
  assert.equal(uncertainImage.normalized.warnings.some((warning) => warning.code === "UNASSIGNED_IMAGE"), true);

  console.log("converter smoke tests passed");
} finally {
  await server.close();
}
