import type { Locale } from "next-intl";
import type { Illustration, VoteAnswer } from "@/server/access";

type MemberKey = "visitor" | "lea" | "karim" | "ines" | "tom" | "rose";

type DemoMember = {
  key: MemberKey;
  name: string;
  role: "admin" | "member";
  isRepresented: boolean;
};

type Plan = {
  /** Days from today. */
  day: number;
  /** Local time in the Group's timezone. */
  time: string;
  /** On the same day, or on the next one when it is earlier than `time`. */
  endTime?: string;
  proposedBy: MemberKey;
  illustration: Illustration;
  costCents?: number;
  travelMinutes?: number;
  link?: string;
  isCancelled?: boolean;
  votes: Partial<Record<MemberKey, VoteAnswer>>;
};

type Texts = { title: string; description: string; place: string };

const plans = {
  hike: {
    day: -5,
    time: "09:30",
    endTime: "16:00",
    proposedBy: "karim",
    illustration: "hike",
    travelMinutes: 50,
    votes: { visitor: "yes", lea: "yes", karim: "yes", ines: "no", rose: "no" },
  },
  boardGames: {
    day: -1,
    time: "19:00",
    proposedBy: "lea",
    illustration: "games",
    travelMinutes: 15,
    votes: { visitor: "yes", lea: "yes", karim: "maybe", ines: "yes", tom: "yes" },
  },
  // Also the example on the home page, which looks for the Activity of today.
  dinner: {
    day: 0,
    time: "20:00",
    proposedBy: "ines",
    illustration: "meal",
    costCents: 2500,
    travelMinutes: 20,
    votes: { lea: "yes", karim: "yes", ines: "yes", tom: "maybe", rose: "yes" },
  },
  climbing: {
    day: 1,
    time: "18:30",
    endTime: "20:00",
    proposedBy: "tom",
    illustration: "climbing",
    costCents: 1400,
    travelMinutes: 25,
    votes: { lea: "maybe", karim: "yes", tom: "yes", rose: "no" },
  },
  openAirCinema: {
    day: 3,
    time: "21:30",
    proposedBy: "lea",
    illustration: "cinema",
    costCents: 600,
    travelMinutes: 30,
    isCancelled: true,
    votes: { lea: "yes", ines: "yes", karim: "no" },
  },
  museum: {
    day: 5,
    time: "14:00",
    endTime: "16:30",
    proposedBy: "visitor",
    illustration: "museum",
    costCents: 1200,
    travelMinutes: 35,
    link: "https://example.com/",
    votes: { visitor: "yes", ines: "yes", tom: "no", rose: "yes" },
  },
  picnic: {
    day: 9,
    time: "12:30",
    proposedBy: "karim",
    illustration: "picnic",
    travelMinutes: 20,
    votes: { karim: "yes", lea: "yes" },
  },
  concert: {
    day: 13,
    time: "20:30",
    endTime: "00:30",
    proposedBy: "ines",
    illustration: "concert",
    costCents: 3200,
    travelMinutes: 40,
    votes: { ines: "yes", tom: "maybe" },
  },
} satisfies Record<string, Plan>;

const texts: Record<Locale, Record<keyof typeof plans, Texts>> = {
  fr: {
    hike: {
      title: "Randonnée en forêt",
      description: "Boucle facile de 11 km. Prévoyez de bonnes chaussures et de l'eau.",
      place: "Parking de l'étang",
    },
    boardGames: {
      title: "Soirée jeux de société",
      description: "Chacun apporte un jeu et de quoi grignoter.",
      place: "Chez Léa",
    },
    dinner: {
      title: "Dîner libanais",
      description: "Une grande table et des mezzés à partager.",
      place: "Restaurant Le Cèdre",
    },
    climbing: {
      title: "Escalade en salle",
      description: "Débutants bienvenus, les chaussons se louent sur place.",
      place: "Salle Le Mur",
    },
    openAirCinema: {
      title: "Cinéma en plein air",
      description: "Pensez aux plaids.",
      place: "Parc des Tilleuls",
    },
    museum: {
      title: "Visite du musée",
      description: "La nouvelle exposition photo, puis un café.",
      place: "Musée des Beaux-Arts",
    },
    picnic: {
      title: "Pique-nique au bord de l'eau",
      description: "Chacun apporte un plat. Repli chez Karim s'il pleut.",
      place: "Quai des Pêcheurs",
    },
    concert: {
      title: "Concert de jazz",
      description: "Un quartet, dans une petite salle. Réservez vite.",
      place: "Le Sous-Sol",
    },
  },
  en: {
    hike: {
      title: "Forest hike",
      description: "An easy 11 km loop. Bring good shoes and water.",
      place: "Car park by the pond",
    },
    boardGames: {
      title: "Board game night",
      description: "Everyone brings a game and a snack.",
      place: "Léa's place",
    },
    dinner: {
      title: "Lebanese dinner",
      description: "One big table and mezze to share.",
      place: "The Cedar restaurant",
    },
    climbing: {
      title: "Indoor climbing",
      description: "Beginners welcome, you can rent shoes there.",
      place: "The Wall",
    },
    openAirCinema: {
      title: "Open-air cinema",
      description: "Bring blankets.",
      place: "Linden Park",
    },
    museum: {
      title: "Museum visit",
      description: "The new photo exhibition, then a coffee.",
      place: "Museum of Fine Arts",
    },
    picnic: {
      title: "Picnic by the water",
      description: "Everyone brings a dish. We move to Karim's if it rains.",
      place: "Fishermen's Quay",
    },
    concert: {
      title: "Jazz concert",
      description: "A quartet in a small venue. Book soon.",
      place: "The Basement",
    },
  },
};

const groupMembers = (you: string, grandmother: string): DemoMember[] => [
  { key: "visitor", name: you, role: "admin", isRepresented: false },
  { key: "lea", name: "Léa", role: "admin", isRepresented: false },
  { key: "karim", name: "Karim", role: "member", isRepresented: false },
  { key: "ines", name: "Inès", role: "member", isRepresented: false },
  { key: "tom", name: "Tom", role: "member", isRepresented: false },
  { key: "rose", name: grandmother, role: "member", isRepresented: true },
];

function planActivities(locale: Locale): (Plan & Texts)[] {
  return Object.entries(plans).map(([key, plan]) => ({
    ...plan,
    ...texts[locale][key as keyof typeof plans],
  }));
}

export type DemoContent = {
  groupName: string;
  members: DemoMember[];
  activities: (Plan & Texts)[];
};

/** The fictional Members, Activities and Votes that fill a new Demo Group. */
export const demoContent: Record<Locale, DemoContent> = {
  fr: {
    groupName: "Les amis du dimanche",
    members: groupMembers("Vous", "Mamie Rose"),
    activities: planActivities("fr"),
  },
  en: {
    groupName: "Sunday friends",
    members: groupMembers("You", "Grandma Rose"),
    activities: planActivities("en"),
  },
};
