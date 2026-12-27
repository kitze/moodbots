import type { MaterialName } from "./look";
/*
 * How the editor picks the avatar's state, mood and material: the state as a row of pills under
 * the preview, the mood as a toggle of eyes in one corner of the preview, the material as a
 * toggle of faces in the other.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { EXPRESSION_GROUPS, type AvatarCoreState, type AvatarExpression, type AvatarMood, type AvatarState } from "moodbots";
import type { Choice } from "./ui";

export const STATES: Choice<AvatarCoreState>[] = [
  { value: "idle", label: "Idle", hint: "Calm, looking around" },
  { value: "thinking", label: "Thinking", hint: "Three dots, taking turns" },
  { value: "working", label: "Working", hint: "Busy, with ribbons sweeping round" },
  { value: "waiting", label: "Waiting", hint: "Leaning, eyes flat" },
  { value: "blocked", label: "Blocked", hint: "An exclamation mark" },
  { value: "done", label: "Done", hint: "Spins inside a cage of ribbons, then rests" },
];

export const MOODS: Choice<AvatarMood>[] = [
  { value: "neutral", label: "Neutral", hint: "Plain eyes" },
  { value: "happy", label: "Happy", hint: "Smiling arcs; hops when idle" },
];

/* A radio group: one stop in the tab order, arrow keys (and Home/End) move the choice. */

interface RadioGroupProps<T extends string> {
  label: string;
  /** The choice that is picked; one that is not among the options leaves the group without one. */
  value: string;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
  className: string;
  itemClassName: string;
  /** The button's content; `live` is true for the choice that is picked, hovered or focused. */
  render?: (option: Choice<T>, live: boolean) => ReactNode;
  /** The content has no text: name each choice with an aria-label. */
  iconOnly?: boolean;
  /** Show each choice's hint as a tooltip. */
  tips?: boolean;
}

export function RadioGroup<T extends string>({ label, value, options, onChange, className, itemClassName, render, iconOnly, tips }: RadioGroupProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [hovered, setHovered] = useState<T | null>(null);
  const [focused, setFocused] = useState<T | null>(null);
  const picked = options.some((o) => o.value === value);
  const onKey = (event: KeyboardEvent, index: number) => {
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: last,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const next = (to + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {options.map((option, index) => {
        const checked = option.value === value;
        const live = checked || hovered === option.value || focused === option.value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={iconOnly ? option.label : undefined}
            aria-description={option.hint}
            data-tip={tips ? option.hint : iconOnly ? option.label : undefined}
            tabIndex={checked || (!picked && index === 0) ? 0 : -1}
            className={checked ? `${itemClassName} is-on` : itemClassName}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKey(event, index)}
            onPointerEnter={() => setHovered(option.value)}
            onPointerLeave={() => setHovered((h) => (h === option.value ? null : h))}
            onFocus={() => setFocused(option.value)}
            onBlur={() => setFocused((f) => (f === option.value ? null : f))}
          >
            {render ? render(option, live) : option.label}
          </button>
        );
      })}
    </div>
  );
}

const named = (ids: readonly AvatarExpression[]): Choice<AvatarExpression>[] => ids.map((id) => ({ value: id, label: id[0].toUpperCase() + id.slice(1) }));
const EXPRESSIONS = [
  { label: "Work", options: named(EXPRESSION_GROUPS.work) },
  { label: "Feelings", options: named(EXPRESSION_GROUPS.feelings) },
  { label: "Vibes", options: named(EXPRESSION_GROUPS.vibes) },
];

/** The six states, and under them every expression in a box that scrolls. */
export function StatePills({ state, onState }: { state: AvatarState; onState: (state: AvatarState) => void }) {
  // A link can open on an expression further down: bring it into the box. Only the box scrolls.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pill = box.current?.querySelector<HTMLElement>(".is-on");
    if (!box.current || !pill) return;
    const b = box.current.getBoundingClientRect(), p = pill.getBoundingClientRect();
    if (p.top < b.top || p.bottom > b.bottom) box.current.scrollTop += p.top - b.top - (b.height - p.height) / 2;
  }, [state]);
  return (
    <>
      <RadioGroup label="State" value={state} options={STATES} onChange={onState} className="pills pills-states" itemClassName="pill" tips />
      <div className="expressions" ref={box}>
        {EXPRESSIONS.map((group) => (
          <div className="expression-group" key={group.label}>
            <span className="expression-label" aria-hidden="true">{group.label}</span>
            <RadioGroup label={group.label} value={state} options={group.options} onChange={onState} className="pills" itemClassName="pill" />
          </div>
        ))}
      </div>
    </>
  );
}

/* The mood as a small toggle of eyes, laid over a corner of the preview. */

function Eyes({ mood }: { mood: AvatarMood }) {
  return (
    <svg className="eyes-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {mood === "happy" ? (
        <path d="M4.5 15c.9-4.6 5.1-4.6 6 0M13.5 15c.9-4.6 5.1-4.6 6 0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      ) : (
        <>
          <rect x="6" y="6.5" width="3.8" height="11" rx="1.9" fill="currentColor" />
          <rect x="14.2" y="6.5" width="3.8" height="11" rx="1.9" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function FaceToggle({ mood, onMood }: { mood: AvatarMood; onMood: (mood: AvatarMood) => void }) {
  return <RadioGroup label="Mood" value={mood} options={MOODS} onChange={onMood} className="face-segmented" itemClassName="face-option" iconOnly render={(o) => <Eyes mood={o.value} />} />;
}

/* The material toggle: crisp glyphs for every finish. */

const MATERIALS: Choice<MaterialName>[] = [
  { value: "flat", label: "Flat", hint: "Solid vector" },
  { value: "fluffy", label: "Fluffy", hint: "Brushed plush fur" },
  { value: "glass", label: "Glass", hint: "Refractive glass" },
  { value: "pixel", label: "Pixel", hint: "8-bit pixel art" },
  { value: "clay", label: "Clay", hint: "Matte vinyl clay" },
  { value: "chrome", label: "Chrome", hint: "Liquid chrome" },
  { value: "hologram", label: "Holo", hint: "CRT hologram" },
];

const SMOOTH_FACE = "M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0ZM8.9 10.2a1 1 0 0 1 2 0v3.2a1 1 0 0 1-2 0ZM13.1 10.2a1 1 0 0 1 2 0v3.2a1 1 0 0 1-2 0Z";
/** A smaller face, so that with its fur it fills the same circle. */
const FURRY_FACE = "M5.7 12a6.3 6.3 0 1 0 12.6 0a6.3 6.3 0 1 0-12.6 0ZM9.1 10.3a.95.95 0 0 1 1.9 0v2.9a.95.95 0 0 1-1.9 0ZM13 10.3a.95.95 0 0 1 1.9 0v2.9a.95.95 0 0 1-1.9 0Z";
/** Hairs of uneven length and lean: evenly spaced ones read as a cog or a sun. */
const FUR =
  "M17.8 11.6 21.2 11M17.7 13.3 20.8 14.1M17.1 14.8 19.7 16.8M16.1 16.1 18.1 18.5M14.7 17.1 16 19.3M13.3 17.6 14.9 20.4M11.9 17.8 11.1 20.5M10.3 17.5 9.6 19.8M8.8 16.9 6.9 19.3M7.9 16.1 4.9 17.8M7 15 4.5 15.9M6.4 13.6 4.2 14.6M6.2 12.1 3.7 11.4M6.4 10.5 3.6 8.9M6.8 9.4 4.6 8.2M7.9 7.9 5.6 6.3M9.4 6.8 8.2 4.9M10.4 6.4 10.3 3.3M12 6.2 11.9 3.8M13.3 6.4 13.8 3.7M14.8 6.9 16.4 4.4M16 7.8 18.3 5.2M17.2 9.3 20 8.2M17.6 10.5 20.5 10.1";

function Face({ material }: { material: MaterialName }) {
  if (material === "glass") {
    return (
      <svg className="face-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M8.1 8.3a5.4 5.4 0 0 1 4.6-1.7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="9" y="10.4" width="1.9" height="3.2" rx="0.95" fill="currentColor" />
        <rect x="13.1" y="10.4" width="1.9" height="3.2" rx="0.95" fill="currentColor" />
      </svg>
    );
  }
  if (material === "pixel") {
    return (
      <svg className="face-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d="M7 5h10v2h2v10h-2v2H7v-2H5V7h2V5Zm2 5v4h2v-4H9Zm4 0v4h2v-4h-2Z"
          fill="currentColor"
          fillRule="evenodd"
        />
      </svg>
    );
  }
  if (material === "clay") {
    return (
      <svg className="face-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="7.6" fill="currentColor" opacity="0.32" />
        <circle cx="11.2" cy="11.2" r="5.8" fill="currentColor" opacity="0.55" />
        <rect x="8.8" y="10.1" width="2" height="3.4" rx="1" fill="currentColor" />
        <rect x="13.2" y="10.1" width="2" height="3.4" rx="1" fill="currentColor" />
      </svg>
    );
  }
  if (material === "chrome") {
    return (
      <svg className="face-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M5.5 11.2c2.3-1.4 4.4 1.4 6.6 0s4.2 1.4 6.4 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.5 7.5 10.8 9.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (material === "hologram") {
    return (
      <svg className="face-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6.5 7h11M5 10.5h14M5 14h14M7 17.5h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="face-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={material === "fluffy" ? FURRY_FACE : SMOOTH_FACE} fill="currentColor" fillRule="evenodd" />
      {material === "fluffy" ? <path d={FUR} fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" /> : null}
    </svg>
  );
}

export function MaterialToggle({ material, onMaterial }: { material: MaterialName; onMaterial: (material: MaterialName) => void }) {
  return <RadioGroup label="Material" value={material} options={MATERIALS} onChange={onMaterial} className="face-segmented" itemClassName="face-option" iconOnly render={(o) => <Face material={o.value} />} />;
}
