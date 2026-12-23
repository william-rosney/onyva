import type { ReactNode } from "react";
import type { Activity, Illustration } from "./load";

type Look = { colors: string; drawing: ReactNode };

/** Flat colours and one drawing for each kind of Activity. Text reaches 4.5:1 on every colour. */
const looks: Record<Illustration, Look> = {
  generic: {
    colors: "bg-rose text-ink",
    drawing: (
      <>
        <path d="M0 122q120-26 240 0v28H0z" fill="#e0245e" />
        <path d="M120 18 134 56l40 2-31 25 11 39-34-22-34 22 11-39-31-25 40-2z" fill="#ffc933" />
        <circle cx="45" cy="45" r="12" fill="#fff" />
        <circle cx="200" cy="85" r="9" fill="#2346e8" />
        <path d="m190 25 18 8-16 12zM35 92l20-6-4 20z" fill="#3b1a6e" />
      </>
    ),
  },
  hike: {
    colors: "bg-mint text-ink",
    drawing: (
      <>
        <circle cx="198" cy="34" r="17" fill="#ffc933" />
        <path d="M0 112 72 28l46 50 32-28 90 66v34H0z" fill="#fff" />
        <path d="m72 28 46 50-22 34-34-26z" fill="#2346e8" />
        <path d="M0 116q120-24 240 0v34H0z" fill="#1f5b4f" />
        <path
          d="M128 150q-34-14-6-24t4-18"
          fill="none"
          stroke="#ffc933"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path d="m36 70 20 48H16zm168 10 17 42h-34z" fill="#0f3d34" />
      </>
    ),
  },
  games: {
    colors: "bg-sun text-ink",
    drawing: (
      <>
        <path d="M0 126h240v24H0z" fill="#ff6a4d" />
        <rect
          x="42"
          y="50"
          width="68"
          height="68"
          rx="13"
          fill="#fff"
          transform="rotate(-9 76 84)"
        />
        <g fill="#1b1030">
          <circle cx="57" cy="70" r="6" />
          <circle cx="76" cy="84" r="6" />
          <circle cx="95" cy="98" r="6" />
        </g>
        <rect x="128" y="66" width="52" height="52" rx="11" fill="#2346e8" />
        <g fill="#fff">
          <circle cx="143" cy="81" r="5" />
          <circle cx="165" cy="103" r="5" />
        </g>
        <circle cx="206" cy="62" r="13" fill="#e0245e" />
        <path d="M206 68q-4 34-18 50h36q-14-16-18-50z" fill="#e0245e" />
      </>
    ),
  },
  meal: {
    colors: "bg-tomato text-ink",
    drawing: (
      <>
        <path d="M0 116h240v34H0z" fill="#3b1a6e" />
        <path d="M0 116h240v7H0z" fill="#ffb3d1" />
        <path d="M66 74h108q-4 44-54 44T66 74z" fill="#2346e8" />
        <ellipse cx="120" cy="74" rx="54" ry="13" fill="#ffc933" />
        <circle cx="104" cy="70" r="8" fill="#1f5b4f" />
        <circle cx="132" cy="72" r="9" fill="#e0245e" />
        <path
          d="M100 48q-9-10 0-19m22 19q-9-10 0-19m22 19q-9-10 0-19"
          fill="none"
          stroke="#fff"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M34 118V54m-9 0v17q9 9 18 0V54m164 64V54q-14 9-12 34h12"
          fill="none"
          stroke="#1b1030"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  climbing: {
    colors: "bg-rose text-ink",
    drawing: (
      <>
        <path d="M0 0h96l34 54-24 40 30 56H0z" fill="#3b1a6e" />
        <path d="M26 30q10-12 20 0t-10 14-10-14z" fill="#ffc933" />
        <path d="M66 78q14-8 18 6t-14 10-4-16z" fill="#9fe0b8" />
        <path d="M22 108q14-10 20 4t-14 10-6-14z" fill="#ff6a4d" />
        <path d="M176 0v150" stroke="#fff" strokeWidth="5" />
        <circle cx="150" cy="44" r="12" fill="#ffc933" />
        <path
          d="m152 62 8 34-26 12-14 28m40-40 14 20-6 28M152 66l-34-12-14-22m50 34 22-10"
          fill="none"
          stroke="#2346e8"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  cinema: {
    colors: "bg-violet text-white",
    drawing: (
      <>
        <path d="M55 60h75l-10 90H65z" fill="#fff" />
        <path d="M70 60h14l2 90H76zm31 0h14l-7 90h-9z" fill="#e0245e" />
        <g fill="#ffc933">
          <circle cx="62" cy="52" r="14" />
          <circle cx="83" cy="42" r="16" />
          <circle cx="106" cy="44" r="15" />
          <circle cx="124" cy="54" r="12" />
        </g>
        <path d="m150 74 66 0v48h-66z" fill="#9fdcf5" />
        <path d="m148 58 66-16 4 14-66 16z" fill="#ffb3d1" />
        <path d="m164 54 8 14m12-19 8 14" stroke="#1b1030" strokeWidth="6" />
        <path d="m175 86 20 12-20 12z" fill="#1b1030" />
      </>
    ),
  },
  museum: {
    colors: "bg-sky text-ink",
    drawing: (
      <>
        <path d="M0 132h240v18H0z" fill="#2346e8" />
        <path d="M120 18 208 60H32z" fill="#fff" />
        <circle cx="120" cy="45" r="8" fill="#ff6a4d" />
        <path d="M40 60h160v11H40zm-8 61h176v11H32z" fill="#3b1a6e" />
        <path d="M50 71h16v50H50zm41 0h16v50H91zm42 0h16v50h-16zm41 0h16v50h-16z" fill="#fff" />
        <path d="M112 86h16v35h-16z" fill="#ffc933" />
      </>
    ),
  },
  picnic: {
    colors: "bg-sun text-ink",
    drawing: (
      <>
        <path d="M0 92q120-22 240 0v58H0z" fill="#1f5b4f" />
        <path d="m48 118 144 0 26 32H22z" fill="#fff" />
        <path d="M78 118h22l-10 32H62zm62 0h22l16 32h-28zM38 130h164l8 10H30z" fill="#e0245e" />
        <path d="M84 78h72l-8 42H92z" fill="#ff6a4d" />
        <path d="M78 70h84v13H78z" fill="#a8123f" />
        <path d="M92 70q28-54 56 0" fill="none" stroke="#a8123f" strokeWidth="7" />
        <circle cx="180" cy="116" r="10" fill="#9fe0b8" />
        <circle cx="42" cy="36" r="18" fill="#fff" />
      </>
    ),
  },
  concert: {
    colors: "bg-cobalt text-white",
    drawing: (
      <>
        <path d="M30 0h44l58 150H-20zM166 0h44l50 150H108z" fill="#ffb3d1" opacity=".35" />
        <path d="M0 132h240v18H0z" fill="#1b1030" />
        <path
          d="M94 24h20v66q2 24 22 22 18-2 16-24l-6-22 38-8q8 74-46 78-44 2-44-42z"
          fill="#ffc933"
        />
        <path d="M94 24 72 34" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        <g fill="#ff6a4d">
          <circle cx="104" cy="50" r="5" />
          <circle cx="104" cy="68" r="5" />
          <circle cx="106" cy="86" r="5" />
        </g>
        <path d="M200 60V28l18-5v31" fill="none" stroke="#fff" strokeWidth="5" />
        <circle cx="195" cy="61" r="7" fill="#fff" />
        <circle cx="213" cy="55" r="7" fill="#fff" />
      </>
    ),
  },
};

export const illustrations = Object.keys(looks) as Illustration[];

type Pictured = Pick<Activity, "illustration" | "cancelledAt">;

/** Background and text colours. A Cancelled Activity loses its own. */
export function activityColors({ illustration, cancelledAt }: Pictured) {
  return cancelledAt ? "bg-stone text-ink" : looks[illustration].colors;
}

export function ActivityIllustration({
  activity,
  className = "",
}: {
  activity: Pictured;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 150"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={`block aspect-[8/5] w-full ${activity.cancelledAt ? "opacity-45 grayscale" : ""} ${className}`}
    >
      {looks[activity.illustration].drawing}
    </svg>
  );
}
