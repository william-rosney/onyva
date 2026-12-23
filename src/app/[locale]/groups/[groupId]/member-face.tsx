const BACKGROUNDS = ["#ffc933", "#ffb3d1", "#9fdcf5", "#9fe0b8", "#ff6a4d", "#c9b8f5"];
const HAIR = [
  "M7 19Q7 5 20 5t13 14q-6-7-13-7T7 19z",
  "M6 26Q3 5 20 5t14 21l-4 2V17q-10 0-14-5-1 5-6 6v10z",
  "M8 17q-3-6 3-7 1-6 7-4 5-4 8 1 7 0 5 7l1 4q-5-6-12-6T8 17z",
  "M9 17q0-12 12-12 11 1 10 13-8 0-13-6-2 4-9 5z",
];
const HAIR_COLORS = ["#1b1030", "#2346e8", "#3b1a6e", "#a8123f"];

function hash(text: string) {
  let value = 0;
  for (const char of text) value = (value * 31 + char.codePointAt(0)!) >>> 0;
  return value;
}

/**
 * A drawn face, always the same for a Member. Decorative: write their name or a count next to it.
 * The skin is white like paper, so the drawing says nothing about the person.
 */
export function MemberFace({ memberId, className }: { memberId: string; className?: string }) {
  const seed = hash(memberId);
  const pick = <T,>(options: T[], divisor: number) =>
    options[Math.floor(seed / divisor) % options.length]!;
  const hairColor = pick(HAIR_COLORS, 24);
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={`shrink-0 rounded-full ${className}`}>
      <rect width="40" height="40" fill={pick(BACKGROUNDS, 1)} />
      <path d="M6 40q2-11 14-11t14 11z" fill={hairColor} />
      <circle cx="20" cy="20" r="10.5" fill="#fff" />
      <path d={pick(HAIR, 6)} fill={hairColor} />
      <circle cx="16" cy="21" r="1.4" fill="#1b1030" />
      <circle cx="24" cy="21" r="1.4" fill="#1b1030" />
      <path
        d="M16 25q4 3.5 8 0"
        fill="none"
        stroke="#1b1030"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
