"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { MessageCircleQuestion, X, ArrowUp, Square, SlidersHorizontal, Check } from "lucide-react";
import { ASK_STYLE_OPTIONS, ASK_STYLE_EXTRAS, DEFAULT_ASK_STYLE, parseAskStyle, type AskStyle } from "@/lib/ai/ask-style";

const STYLE_KEY = "pmr.askStyle";

// "Ask this lesson": a floating chat for signed-in readers. Answers come
// from /api/lessons/[slug]/ask, are grounded in this page, and cite
// sections as [6.2] — rendered here as buttons that scroll to that section.

type Turn = { role: "user" | "assistant"; text: string; error?: boolean };
type Section = { number: string; title: string; anchor: string };

const STARTERS = ["Summarise this lesson in five points", "Explain the hardest part simply", "Quiz me with three questions"];

export function AskLesson({ slug, lessonName }: { slug: string; lessonName: string }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sections, setSections] = useState<Section[]>([]);
  const [showStyle, setShowStyle] = useState(false);
  // Read once on mount; the style isn't part of the closed button's markup,
  // so the server render (defaults) can't mismatch on hydration.
  const [style, setStyle] = useState<AskStyle>(() => {
    if (typeof window === "undefined") return DEFAULT_ASK_STYLE;
    try {
      const saved = localStorage.getItem(STYLE_KEY);
      return saved ? parseAskStyle(JSON.parse(saved)) : DEFAULT_ASK_STYLE;
    } catch {
      return DEFAULT_ASK_STYLE;
    }
  });
  function updateStyle(next: AskStyle) {
    setStyle(next);
    try {
      localStorage.setItem(STYLE_KEY, JSON.stringify(next));
    } catch {}
  }
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns]);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = turns.filter((t) => !t.error).map(({ role, text }) => ({ role, text }));
    setShowStyle(false);
    setTurns((prev) => [...prev, { role: "user", text: q }, { role: "assistant", text: "" }]);
    setInput("");
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const patchLast = (fn: (t: Turn) => Turn) => setTurns((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);
    try {
      const res = await fetch(`/api/lessons/${encodeURIComponent(slug)}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, history, locale, style }),
        signal: ctrl.signal,
      });
      if (!res.body) throw new Error("no body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as { t: string; text?: string; message?: string; sections?: Section[] };
          if (ev.t === "sections" && ev.sections) setSections(ev.sections);
          else if (ev.t === "text" && ev.text) patchLast((t) => ({ ...t, text: t.text + ev.text }));
          else if (ev.t === "error") patchLast((t) => ({ ...t, text: (t.text ? t.text + "\n\n" : "") + (ev.message ?? "Something went wrong."), error: true }));
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        patchLast((t) => ({ ...t, text: "The answer could not be loaded. Check your connection and try again.", error: true }));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  function goTo(number: string) {
    const s = sections.find((x) => x.number === number);
    const el = s && document.getElementById(s.anchor);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-20 bottom-6 z-30 flex h-11 items-center gap-2 rounded-full bg-navy px-4 font-ui text-sm font-semibold text-white shadow-md hover:bg-accent print:hidden"
      >
        <MessageCircleQuestion className="size-4" aria-hidden="true" />
        Ask this lesson
      </button>
    );
  }

  return (
    <section
      aria-label="Ask this lesson"
      className="fixed right-14 bottom-6 z-40 flex h-[min(600px,calc(100vh-7rem))] w-[min(400px,calc(100vw-5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface-card shadow-xl print:hidden"
    >
      <header className="flex items-center gap-2 bg-navy px-4 py-3 text-white">
        <MessageCircleQuestion className="size-4 text-accent-bg" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="font-ui text-sm font-semibold">Ask this lesson</div>
          <div className="truncate font-ui text-[11px] text-white/70">{lessonName}</div>
        </div>
        <button
          type="button"
          onClick={() => setShowStyle((s) => !s)}
          aria-label="Answer style"
          aria-pressed={showStyle}
          title="Answer style"
          className={`flex items-center gap-1 rounded px-1.5 py-1 font-ui text-[11px] hover:bg-white/10 ${showStyle ? "bg-white/15" : ""}`}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          Style
        </button>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded p-1 hover:bg-white/10">
          <X className="size-4" aria-hidden="true" />
        </button>
      </header>

      {showStyle && <StylePanel style={style} onChange={updateStyle} onDone={() => setShowStyle(false)} />}
      <div ref={listRef} className={`flex-1 space-y-3 overflow-y-auto px-4 py-3 ${showStyle ? "hidden" : ""}`} aria-live="polite">
        {turns.length === 0 && (
          <div className="space-y-3">
            <p className="font-ui text-sm text-secondary">
              Ask anything about this lesson. Answers are based on this page and point to the section they come from.
            </p>
            <div className="flex flex-col items-start gap-1.5">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => ask(s)}
                  className="rounded-full border border-accent/30 bg-accent-bg px-3 py-1 text-left font-ui text-xs text-accent hover:border-accent"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="ml-8 rounded-2xl rounded-br-sm bg-accent px-3 py-2 font-ui text-sm text-white">
              {t.text}
            </div>
          ) : (
            <div key={i} className={`mr-4 font-ui text-sm leading-relaxed ${t.error ? "text-red-700" : "text-primary"}`}>
              {t.text ? <Answer text={t.text} onCite={goTo} known={sections} /> : <Thinking />}
            </div>
          )
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="border-t border-border p-3"
      >
        <div className="flex items-end gap-2 rounded-xl border border-border bg-surface px-3 py-2 focus-within:border-accent">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(input);
              }
            }}
            rows={1}
            maxLength={1000}
            placeholder="Ask a question…"
            className="max-h-28 min-h-6 flex-1 resize-none bg-transparent font-ui text-sm text-primary outline-none placeholder:text-secondary"
          />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop" className="flex size-7 items-center justify-center rounded-full bg-navy text-white">
              <Square className="size-3" aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} aria-label="Send" className="flex size-7 items-center justify-center rounded-full bg-accent text-white disabled:opacity-40">
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="mt-1.5 font-ui text-[10.5px] text-secondary">For learning only, not clinical advice. Answers can be wrong; check the cited section.</p>
      </form>
    </section>
  );
}

function Thinking() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="Writing an answer">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-pulse rounded-full bg-accent/60" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </span>
  );
}

// Minimal, safe rendering: paragraphs, "- " bullets, **bold**, and [6.2]
// citations as buttons. Built as React elements — no HTML injection.
function Answer({ text, onCite, known }: { text: string; onCite: (n: string) => void; known: Section[] }) {
  const inline = (s: string, key: string): ReactNode[] =>
    s.split(/(\*\*[^*]+\*\*|\[\d+(?:\.\d+)?(?:\s*[,;]\s*\d+(?:\.\d+)?)*\])/g).map((part, i) => {
      const k = `${key}-${i}`;
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={k}>{part.slice(2, -2)}</strong>;
      const m = part.match(/^\[(.+)\]$/);
      if (m && /^\d/.test(m[1])) {
        return (
          <Fragment key={k}>
            {m[1].split(/\s*[,;]\s*/).map((n) => {
              const s = known.find((x) => x.number === n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => onCite(n)}
                  title={s ? `Go to ${n} ${s.title}` : undefined}
                  className="mx-0.5 inline-flex items-center rounded bg-accent-bg px-1.5 align-baseline font-ui text-[11px] font-semibold text-accent hover:bg-accent hover:text-white"
                >
                  {n}
                </button>
              );
            })}
          </Fragment>
        );
      }
      return <Fragment key={k}>{part}</Fragment>;
    });

  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {blocks.map((block, bi) => {
        const lines = block.split("\n").filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={bi} className="list-disc space-y-1 pl-5">
              {lines.map((l, li) => (
                <li key={li}>{inline(l.replace(/^\s*[-•*]\s+/, ""), `${bi}-${li}`)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bi}>
            {lines.map((l, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                {/^\s*[-•*]\s+/.test(l) ? "• " : null}
                {inline(l.replace(/^\s*[-•*]\s+/, ""), `${bi}-${li}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function StylePanel({ style, onChange, onDone }: { style: AskStyle; onChange: (s: AskStyle) => void; onDone: () => void }) {
  const groups: { key: keyof typeof ASK_STYLE_OPTIONS; title: string }[] = [
    { key: "tone", title: "Tone" },
    { key: "length", title: "Length" },
    { key: "level", title: "Level" },
  ];
  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
      <p className="font-ui text-xs text-secondary">Choose how answers are written. Saved on this device.</p>
      {groups.map((g) => (
        <fieldset key={g.key} className="space-y-1.5">
          <legend className="font-ui text-[11px] font-semibold tracking-wide text-secondary uppercase">{g.title}</legend>
          <div className="flex flex-wrap gap-1.5">
            {ASK_STYLE_OPTIONS[g.key].map((o) => {
              const on = style[g.key] === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...style, [g.key]: o.value })}
                  className={`rounded-full border px-3 py-1 font-ui text-xs ${on ? "border-accent bg-accent text-white" : "border-border text-primary hover:border-accent"}`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <fieldset className="space-y-1.5">
        <legend className="font-ui text-[11px] font-semibold tracking-wide text-secondary uppercase">Extras</legend>
        {ASK_STYLE_EXTRAS.map((e) => {
          const on = style.extras.includes(e.value);
          return (
            <button
              key={e.value}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => onChange({ ...style, extras: on ? style.extras.filter((x) => x !== e.value) : [...style.extras, e.value] })}
              className="flex w-full items-center gap-2 rounded px-1 py-1 text-left font-ui text-sm text-primary hover:bg-border/40"
            >
              <span className={`flex size-4 shrink-0 items-center justify-center rounded border ${on ? "border-accent bg-accent text-white" : "border-border"}`}>
                {on && <Check className="size-3" aria-hidden="true" />}
              </span>
              {e.label}
            </button>
          );
        })}
      </fieldset>
      <button type="button" onClick={onDone} className="w-full rounded-md bg-accent px-3 py-1.5 font-ui text-sm font-medium text-white hover:bg-accent-hover">
        Done
      </button>
    </div>
  );
}
