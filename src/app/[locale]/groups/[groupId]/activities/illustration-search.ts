import type { Illustration } from "../load";

/** Words that lead to each drawing, in both languages whichever one is displayed. */
const keywords: Record<Illustration, string> = {
  generic: "générale autre divers fête surprise general other party misc",
  hike: "randonnée rando marche balade promenade montagne forêt nature hike hiking walk trek mountain forest",
  games: "jeux société cartes dés soirée ludothèque games board cards dice night puzzle",
  meal: "repas dîner déjeuner brunch restaurant resto cuisine manger food meal dinner lunch eat cooking",
  climbing: "escalade grimpe bloc mur sport climbing climb bouldering wall",
  cinema: "cinéma film séance popcorn cinema movie movies theater",
  museum: "musée exposition expo art culture visite monument museum exhibition gallery visit",
  picnic: "pique-nique parc herbe panier plein air picnic park basket outdoor",
  concert: "concert musique jazz festival spectacle live music band gig show",
};

/** Without case, accents, or a final "s" or "x", so that "Musées" finds "musée". */
const wordsOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 ? word.replace(/[sx]$/, "") : word));

const index = Object.entries(keywords).map(
  ([illustration, text]) => [illustration as Illustration, wordsOf(text)] as const,
);

/** The drawings for which every word typed starts one of the keywords. All of them for no word. */
export function searchIllustrations(query: string): Illustration[] {
  const typed = wordsOf(query);
  // Skips "de", "l'" or "of", unless there is nothing else.
  const long = typed.filter((word) => word.length > 2);
  const wanted = long.length > 0 ? long : typed;
  return index
    .filter(([, words]) => wanted.every((want) => words.some((word) => word.startsWith(want))))
    .map(([illustration]) => illustration);
}
