import assert from "node:assert/strict";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
try {
  const {
    clampPetPosition,
    defaultPetPosition,
    readFloatingPetSettings,
    nextPetPhrase,
    petBubblePosition,
  } = await server.ssrLoadModule("/src/features/pet/floatingPet.ts");
  const desktop = { width: 1280, height: 800 },
    mobile = { width: 390, height: 844 };
  assert.deepEqual(clampPetPosition({ x: -100, y: -10 }, desktop), {
    x: 12,
    y: 72,
  });
  const bottom = clampPetPosition({ x: 9999, y: 9999 }, mobile);
  assert.ok(bottom.x + 144 <= mobile.width - 12);
  assert.ok(bottom.y + 176 <= mobile.height - 80);
  const tablet = clampPetPosition(
    { x: 9999, y: 9999 },
    { width: 768, height: 800 },
  );
  assert.ok(
    tablet.y + 176 <= 720,
    "Pet must stay above tablet quiz navigation",
  );
  const landscape = petBubblePosition(
    { x: 12, y: 160 },
    { width: 844, height: 390 },
  );
  assert.ok(landscape.y + 160 <= 378, "Speech stays inside short screens");
  assert.ok(landscape.x >= 12);
  assert.deepEqual(
    readFloatingPetSettings("not json", desktop).position,
    defaultPetPosition(desktop),
  );
  assert.deepEqual(
    readFloatingPetSettings('{"position":{"x":null,"y":10}}', desktop).position,
    defaultPetPosition(desktop),
  );
  assert.equal(
    readFloatingPetSettings(
      '{"hidden":true,"position":{"x":100,"y":120}}',
      desktop,
    ).hidden,
    true,
  );
  const first = nextPetPhrase("hello", -1, () => 0);
  const next = nextPetPhrase("hello", first.index, () => 0);
  assert.notEqual(first.text, next.text);
  assert.ok(nextPetPhrase("correct", -1, () => 0).text.length > 0);
  const { replyAsPet } = await server.ssrLoadModule(
    "/src/features/pet/petConversation.ts",
  );
  const companion = {
    name: "Cú tri thức",
    pet: { level: 1, xp: 95, nextLevelXp: 100 },
    xpPerCorrect: 3,
  };
  const progress = replyAsPet("Cần bao nhiêu XP để lên cấp?", companion);
  assert.match(progress.text, /5 XP.*2 câu đúng/);
  assert.equal(
    replyAsPet("Mấy câu nữa?", { ...companion, previous: progress.topic })
      .topic,
    "progress",
  );
  assert.match(
    replyAsPet("lap lich on 20 phut", companion).text,
    /4 phút.*12 phút.*4 phút/,
  );
  assert.match(
    replyAsPet("Tiếp theo?", { ...companion, previous: "plan" }).text,
    /Làm thử ba câu/,
  );
  assert.equal(
    replyAsPet("Ôn lại những câu làm sai", companion).action?.to,
    "/my/wrong-answers",
  );
  assert.equal(replyAsPet("giải bài tập này", companion).action, undefined);
  console.log(
    "Floating pet: bounds, saved settings, varied reactions and contextual study replies passed.",
  );
} finally {
  await server.close();
}
