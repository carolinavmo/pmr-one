"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { Search, X, Minus, ArrowUp, Square, SlidersHorizontal, Check, Lightbulb } from "lucide-react";
import { ASK_STYLE_OPTIONS, ASK_STYLE_EXTRAS, DEFAULT_ASK_STYLE, EXPLAIN_APPROACHES, parseAskStyle, type AskStyle, type ExplainApproach } from "@/lib/ai/ask-style";

const STYLE_KEY = "pmr.askStyle";

// "Ask this lesson": a floating chat for signed-in readers. Answers come
// from /api/lessons/[slug]/ask, are grounded in this page, and cite
// sections as [6.2] — rendered here as buttons that scroll to that section.

// text = what is sent to the model; label/passage = how a user turn is shown.
type Turn = { role: "user" | "assistant"; text: string; error?: boolean; label?: string; passage?: string };
type Mode = "ask" | "explain";
const MAX_PASSAGE = 1600;
type Section = { number: string; title: string; anchor: string };

const STARTERS = ["Where does this lesson cover the examination?", "Which sections should I read first?", "Summarise this lesson in five points"];
const EXPLAIN_STARTERS = ["Explain the hardest idea in this lesson", "Explain the key concept of this lesson"];
const TIP_KEY = "pmr.explainTipSeen";
// The launcher pulses until the reader has opened the panel this many times.
const OPENS_KEY = "pmr.explainOpens";
const PULSE_UNTIL_OPENS = 3;

export function AskLesson({ slug, lessonName }: { slug: string; lessonName: string }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  // True while the panel plays its shrink-away animation before unmounting.
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function collapse(after?: () => void) {
    if (closeTimer.current) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      after?.();
      setClosing(false);
      setOpen(false);
    }, 170);
  }
  const [mode, setMode] = useState<Mode>("explain");
  // One-time tip pointing readers at Explain this (select text → explain).
  const [tip, setTip] = useState(false);
  useEffect(() => {
    let seen = true;
    try {
      seen = !!localStorage.getItem(TIP_KEY);
    } catch {}
    if (seen) return;
    const t = setTimeout(() => setTip(true), 1200);
    return () => clearTimeout(t);
  }, []);
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    let opens = PULSE_UNTIL_OPENS;
    try {
      opens = Number(localStorage.getItem(OPENS_KEY) ?? 0) || 0;
    } catch {}
    if (opens < PULSE_UNTIL_OPENS) {
      const t = setTimeout(() => setPulse(true), 0);
      return () => clearTimeout(t);
    }
  }, []);
  useEffect(() => {
    if (!open) return;
    try {
      const n = (Number(localStorage.getItem(OPENS_KEY) ?? 0) || 0) + 1;
      localStorage.setItem(OPENS_KEY, String(n));
      if (n >= PULSE_UNTIL_OPENS) setTimeout(() => setPulse(false), 0);
    } catch {}
  }, [open]);
  function dismissTip() {
    setTip(false);
    try {
      localStorage.setItem(TIP_KEY, "1");
    } catch {}
  }
  const [threads, setThreads] = useState<Record<Mode, Turn[]>>({ ask: [], explain: [] });
  const turns = threads[mode];
  const [passage, setPassage] = useState<string | null>(null);
  const [approach, setApproach] = useState<ExplainApproach>("simpler");
  const [selection, setSelection] = useState<{ text: string; x: number; y: number } | null>(null);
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

  // "Explain this" on selected lesson text: a small button above the selection.
  useEffect(() => {
    function check() {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return setSelection(null);
      // Snap a selection that starts or ends mid-word to whole words.
      const range = sel.getRangeAt(0).cloneRange();
      const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
      if (range.startContainer.nodeType === Node.TEXT_NODE) {
        const s = range.startContainer.textContent ?? "";
        let i = range.startOffset;
        while (i > 0 && isWord(s[i - 1]) && isWord(s[i])) i--;
        range.setStart(range.startContainer, i);
      }
      if (range.endContainer.nodeType === Node.TEXT_NODE) {
        const s = range.endContainer.textContent ?? "";
        let i = range.endOffset;
        while (i < s.length && isWord(s[i - 1]) && isWord(s[i])) i++;
        range.setEnd(range.endContainer, i);
      }
      const text = range.toString().replace(/\s+/g, " ").trim();
      if (text.length < 12) return setSelection(null);
      const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      if (!node || !node.closest("main") || node.closest("[data-ask-panel], input, textarea, [contenteditable='true']")) return setSelection(null);
      const r = sel.getRangeAt(0).getBoundingClientRect();
      if (!r.width && !r.height) return setSelection(null);
      setSelection({ text, x: Math.min(Math.max(r.left + r.width / 2, 70), window.innerWidth - 70), y: r.top > 56 ? r.top - 42 : r.bottom + 8 });
    }
    const later = () => setTimeout(check, 0);
    const clear = () => setSelection(null);
    document.addEventListener("mouseup", later);
    document.addEventListener("keyup", later);
    window.addEventListener("scroll", clear, true);
    return () => {
      document.removeEventListener("mouseup", later);
      document.removeEventListener("keyup", later);
      window.removeEventListener("scroll", clear, true);
    };
  }, []);

  function explainSelection() {
    if (!selection) return;
    const t = selection.text;
    setMode("explain");
    setShowStyle(false);
    setOpen(true);
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    // Explain straight away, in the plain teaching style.
    void ask("", { mode: "explain", approach: "simpler", passage: t.length > MAX_PASSAGE ? t.slice(0, MAX_PASSAGE - 1) + "…" : t });
  }

  async function ask(question: string, opts: { approach?: ExplainApproach; mode?: Mode; passage?: string } = {}) {
    const q = question.trim();
    const m = opts.mode ?? mode;
    const chosen = opts.approach;
    const how = chosen ?? approach;
    const quoted = m === "explain" ? (opts.passage ?? passage) : null;
    if ((!q && !quoted) || busy) return;
    if (chosen) setApproach(chosen);
    const howLabel = EXPLAIN_APPROACHES.find((a) => a.value === how)?.label ?? "";
    // Explain turns carry the quoted passage in the text the model sees, so
    // follow-ups keep it in the history.
    const sent = quoted
      ? `Explain this to me${how === "simpler" ? "" : ` (${howLabel.toLowerCase()})`}:\n"""\n${quoted}\n"""${q ? "\n\n" + q : ""}`
      : m === "explain" && chosen && !q
        ? `Explain that again, ${howLabel.toLowerCase()}.`
        : q;
    const user: Turn = { role: "user", text: sent, label: q || (m === "explain" ? (how === "simpler" ? "Explain this to me" : `Explain — ${howLabel.toLowerCase()}`) : q), passage: quoted ?? undefined };
    const history = threads[m].filter((t) => !t.error).map(({ role, text }) => ({ role, text }));
    setShowStyle(false);
    setPassage(null);
    const setTurns = (fn: (prev: Turn[]) => Turn[]) => setThreads((all) => ({ ...all, [m]: fn(all[m]) }));
    setTurns((prev) => [...prev, user, { role: "assistant", text: "" }]);
    setInput("");
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const patchLast = (fn: (t: Turn) => Turn) => setTurns((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);
    try {
      const res = await fetch(`/api/lessons/${encodeURIComponent(slug)}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: sent, history, locale, style, mode: m, approach: how }),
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

  const selectionButton = selection && (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={explainSelection}
      style={{ left: selection.x, top: selection.y }}
      className="fixed z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 font-ui text-xs font-semibold text-white shadow-lg hover:bg-navy print:hidden"
    >
      <Lightbulb className="size-3.5" aria-hidden="true" />
      Explain this
    </button>
  );

  if (!open) {
    return (
      <>
      {selectionButton}
      {tip && (
        <div role="status" className="fixed right-20 bottom-20 z-30 w-72 rounded-xl border border-accent/30 bg-surface-card p-3 shadow-lg print:hidden">
          <div className="flex items-start gap-2">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <p className="font-ui text-xs leading-relaxed text-primary">
              <strong>Stuck on a sentence?</strong> Select it and click <strong>Explain this</strong>. It&rsquo;s explained simply, the way a professor would.
            </p>
          </div>
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={dismissTip} className="rounded-md px-2 py-1 font-ui text-xs font-semibold text-accent hover:bg-accent-bg">
              Got it
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          dismissTip();
          setOpen(true);
        }}
        className={`explain-launcher-in ${pulse ? "explain-pulse " : ""}fixed right-20 bottom-6 z-30 flex items-center gap-2.5 rounded-full bg-accent py-1.5 pr-5 pl-1.5 text-left font-ui text-white shadow-lg transition-colors hover:bg-navy print:hidden`}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20" aria-hidden="true">
          <Lightbulb className="size-[18px]" />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">Explain this</span>
          <span className="hidden text-[11px] text-white/80 sm:block">Like a professor would</span>
        </span>
        {(threads.explain.length > 0 || threads.ask.length > 0) && (
          <span className="size-2 rounded-full bg-white" aria-label="Conversation in progress" />
        )}
      </button>
      </>
    );
  }

  return (
    <>
    {selectionButton}
    <section
      data-ask-panel
      aria-label="Explain and find in this lesson"
      className={`${closing ? "explain-panel-out" : "explain-panel-in"} fixed right-14 bottom-6 z-40 flex h-[min(600px,calc(100vh-7rem))] w-[min(400px,calc(100vw-5rem))] lg:h-[min(780px,calc(100vh-10rem))] lg:w-[min(540px,calc(100vw-5rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface-card shadow-xl print:hidden`}
    >
      <header className="flex items-center gap-2 bg-navy px-4 py-3 text-white">
        {mode === "explain" ? <Lightbulb className="size-4 text-accent-bg" aria-hidden="true" /> : <Search className="size-4 text-accent-bg" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <div className="font-ui text-sm font-semibold">{mode === "explain" ? "Explain" : "Find in this lesson"}</div>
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
        <button type="button" onClick={() => collapse()} aria-label="Minimize" title="Minimize (keeps the conversation)" className="rounded p-1 hover:bg-white/10">
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            abortRef.current?.abort();
            collapse(() => {
              setThreads({ ask: [], explain: [] });
              setPassage(null);
              setInput("");
              setShowStyle(false);
            });
          }}
          aria-label="Close"
          title="Close and clear the conversation"
          className="rounded p-1 hover:bg-white/10"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </header>

      <div role="tablist" aria-label="Mode" className="flex border-b border-border bg-surface px-2">
        {([["explain", "Explain"], ["ask", "Find in lesson"]] as const).map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={mode === v}
            onClick={() => {
              if (busy) return;
              setMode(v);
              setShowStyle(false);
            }}
            className={`-mb-px border-b-2 px-3 py-2 font-ui text-xs font-semibold ${mode === v ? "border-accent text-accent" : "border-transparent text-secondary hover:text-primary"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {showStyle && <StylePanel style={style} onChange={updateStyle} onDone={() => setShowStyle(false)} />}
      <div ref={listRef} className={`flex-1 space-y-3 overflow-y-auto px-4 py-3 ${showStyle ? "hidden" : ""}`} aria-live="polite">
        {mode === "explain" && turns.length === 0 && !passage && (
          <div className="space-y-2 font-ui text-sm text-secondary">
            <p className="text-primary">Stuck on something? Get it explained simply, the way a professor would.</p>
            <p className="text-xs">Select any text in the lesson and click <strong className="text-primary">Explain this</strong>, or type what you don&rsquo;t understand below.</p>
            <div className="flex flex-col items-start gap-1.5 pt-1">
              {EXPLAIN_STARTERS.map((s) => (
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
        {mode === "ask" && turns.length === 0 && (
          <div className="space-y-3">
            <p className="font-ui text-sm text-secondary">
              Looking for something? Ask where a topic is covered and jump straight to that section.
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
            <div key={i} className="ml-8 space-y-1.5 rounded-2xl rounded-br-sm bg-accent px-3 py-2 font-ui text-sm text-white">
              {t.passage && <blockquote className="line-clamp-4 border-l-2 border-white/50 pl-2 text-xs text-white/85 italic">{t.passage}</blockquote>}
              <div>{t.label ?? t.text}</div>
            </div>
          ) : (
            <div key={i} className={`mr-4 font-ui text-sm leading-relaxed ${t.error ? "text-red-700" : "text-primary"}`}>
              {t.text ? <Answer text={mode === "explain" ? stripCitations(t.text) : t.text} onCite={goTo} known={sections} /> : <Thinking />}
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
            placeholder={mode === "explain" ? (passage ? "What's unclear about it? (optional)" : "What don't you understand?") : "Find something in this lesson…"}
            className="max-h-28 min-h-6 flex-1 resize-none bg-transparent font-ui text-sm text-primary outline-none placeholder:text-secondary"
          />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop" className="flex size-7 items-center justify-center rounded-full bg-navy text-white">
              <Square className="size-3" aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" disabled={!input.trim() && !(mode === "explain" && passage)} aria-label="Send" className="flex size-7 items-center justify-center rounded-full bg-accent text-white disabled:opacity-40">
              <ArrowUp className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="mt-1.5 font-ui text-[10.5px] text-secondary">{mode === "explain" ? "For learning only, not clinical advice. Explanations can be wrong; check them against the lesson." : "For learning only, not clinical advice. Answers can be wrong; check the cited section."}</p>
      </form>
    </section>
    </>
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

// Explain answers carry no section references; drop any the model adds anyway.
function stripCitations(text: string): string {
  return text
    .replace(/^\s*(?:see also|revisit)\b.*\[\d+(?:\.\d+)?\].*$/gim, "")
    .replace(/\s*\[\d+(?:\.\d+)?(?:\s*[,;]\s*\d+(?:\.\d+)?)*\]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
