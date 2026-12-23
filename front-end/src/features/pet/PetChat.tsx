import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowUpRight, Send, X } from "lucide-react";
import { petPrompts, replyAsPet } from "./petConversation";
import type { PetReply } from "./petConversation";
import type { OwnedPet } from "./pet.types";
import type { PetMood } from "./PetScene";
import PetPortrait from "./PetPortrait";

type Turn = { id: number; prompt: string; reply: PetReply | null };

export default function PetChat({
  open,
  name,
  pet,
  xpPerCorrect,
  left,
  close,
  onMood,
}: {
  open: boolean;
  name: string;
  pet: OwnedPet;
  xpPerCorrect: number;
  left: number;
  close: () => void;
  onMood: (mood: PetMood) => void;
}) {
  const titleId = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const id = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textbox = useRef<HTMLInputElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const pending = turns.at(-1)?.reply === null;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    if (open && matchMedia("(pointer: fine)").matches) textbox.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && transcript.current)
      transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [open, turns]);

  function send(message: string) {
    const prompt = message.trim().slice(0, 240);
    if (!prompt || pending) return;
    const reply = replyAsPet(prompt, {
      name,
      pet,
      xpPerCorrect,
      previous: turns.at(-1)?.reply?.topic,
    });
    const turn = ++id.current;
    setTurns((previous) => [
      ...previous.slice(-9),
      { id: turn, prompt, reply: null },
    ]);
    setInput("");
    if (matchMedia("(pointer: fine)").matches) {
      textbox.current?.focus({ preventScroll: true });
    }
    onMood("thinking");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTurns((previous) =>
        previous.map((item) => (item.id === turn ? { ...item, reply } : item)),
      );
      onMood("talking");
      timer.current = setTimeout(() => onMood("idle"), 1900);
    }, 380);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(input);
  }

  if (!open) return null;
  return (
    <section
      role="dialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
      className="fixed bottom-[5.75rem] z-50 flex max-h-[min(30rem,calc(100dvh-7.5rem))] w-[min(22.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[1.4rem] border border-violet-200/80 bg-[#fffdfb] text-slate-900 shadow-[0_16px_54px_-17px_#33215d88] dark:border-[#423454] dark:bg-[#21192d] dark:text-violet-50 sm:bottom-5 sm:max-h-[min(30rem,calc(100dvh-2.5rem))]"
      style={{ left }}
    >
      <header className="flex shrink-0 items-center gap-3 bg-[#322346] px-4 py-3 text-white dark:bg-[#342448]">
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-[#554066]">
          <PetPortrait
            species={pet.species}
            className={
              "size-10 " + (pending ? "motion-safe:animate-pulse" : "")
            }
          />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate text-sm font-extrabold">
            {name}
          </h2>
          <p className="mt-0.5 text-xs text-violet-200">
            Cấp {pet.level} · {pet.xp.toLocaleString("vi-VN")} XP
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Đóng trò chuyện"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-violet-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          <X size={19} />
        </button>
      </header>
      <div
        ref={transcript}
        role="log"
        aria-label="Cuộc trò chuyện"
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4 text-sm leading-6"
      >
        <p className="max-w-[94%] rounded-2xl rounded-tl-md bg-[#f2ebfa] px-3 py-2 dark:bg-[#3b2b4a]">
          Bạn muốn ôn gì hôm nay? Mình có thể xem XP, gợi ý lịch học hoặc dẫn
          bạn tới câu đã làm sai.
        </p>
        {turns.map((turn) => (
          <div key={turn.id} className="flex flex-col gap-2">
            <p className="max-w-[92%] self-end break-words rounded-2xl rounded-tr-md bg-[#5c3ea2] px-3 py-2 text-white">
              <span className="sr-only">Bạn nói: </span>
              {turn.prompt}
            </p>
            {turn.reply ? (
              <div className="max-w-[94%] rounded-2xl rounded-tl-md bg-[#f2ebfa] px-3 py-2 dark:bg-[#3b2b4a]">
                <p>{turn.reply.text}</p>
                {turn.reply.action && (
                  <a
                    href={turn.reply.action.to}
                    className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-bold text-violet-800 underline-offset-2 hover:underline focus-visible:outline-2 dark:text-violet-200"
                  >
                    {turn.reply.action.label}
                    <ArrowUpRight aria-hidden="true" size={14} />
                  </a>
                )}
              </div>
            ) : (
              <p className="self-start rounded-full bg-[#f2ebfa] px-3 py-1 text-xs text-violet-800 motion-safe:animate-pulse dark:bg-[#3b2b4a] dark:text-violet-200">
                Đang trả lời…
              </p>
            )}
          </div>
        ))}
      </div>
      {!turns.length && (
        <div className="flex shrink-0 flex-wrap gap-1.5 px-4 pb-2">
          {petPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => send(prompt)}
              className="min-h-9 rounded-full border border-violet-200 px-2.5 text-xs font-bold text-violet-800 hover:bg-violet-100 focus-visible:outline-2 dark:border-violet-700 dark:text-violet-200 dark:hover:bg-violet-900"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={submit}
        className="flex shrink-0 gap-2 border-t border-violet-100 p-3 dark:border-violet-900"
      >
        <input
          ref={textbox}
          aria-label={"Nhắn cho " + name}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={240}
          placeholder="Gõ tin nhắn…"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-violet-200 bg-white px-3 text-base placeholder:text-slate-500 focus:border-violet-500 focus:outline-2 focus:outline-violet-500/35 dark:border-violet-800 dark:bg-[#281d35] dark:placeholder:text-violet-300 sm:text-sm"
        />
        <button
          type="submit"
          disabled={pending || !input.trim()}
          aria-label="Gửi tin nhắn"
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#5c3ea2] text-white hover:bg-[#493182] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-default disabled:opacity-45"
        >
          <Send size={17} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
