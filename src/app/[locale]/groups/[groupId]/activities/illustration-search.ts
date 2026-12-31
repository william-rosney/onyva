import type { Illustration } from "../load";

/** Words that lead to each drawing, in both languages whichever one is displayed. */
const keywords: Record<Illustration, string> = {
  generic: "générale autre divers surprise general other misc",
  hike: "randonnée rando marche balade promenade montagne forêt nature hike hiking walk trek mountain forest",
  games: "jeux société cartes dés soirée ludothèque games board cards dice night puzzle",
  meal: "repas dîner déjeuner brunch restaurant resto cuisine manger food meal dinner lunch eat cooking",
  climbing: "escalade grimpe bloc mur sport climbing climb bouldering wall",
  cinema: "cinéma film séance popcorn cinema movie movies theater",
  museum: "musée exposition expo art culture visite monument museum exhibition gallery visit",
  picnic: "pique-nique parc herbe panier plein air picnic park basket outdoor",
  concert: "concert musique jazz festival spectacle live music band gig show",
  beach:
    "plage mer océan baignade nager piscine soleil sable lac surf beach beaches sea ocean swimming pool sun sand lake",
  bike: "vélo bicyclette cyclisme cycliste balade vtt piste cyclable bike biking biker bicycle cycling cycle ride mtb",
  sport:
    "sport match football foot ballon jogging basket basketball tennis volley rugby badminton course gym entraînement game soccer running training",
  coffee:
    "café thé goûter chocolat gâteau pâtisserie petit-déjeuner pause terrasse coffee shop tea cake snack bakery breakfast break",
  party:
    "fête anniversaire soirée apéro danse danser bal mariage réveillon party parties birthday celebration dance drinks wedding",
  travel:
    "voyage vacances week-end weekend séjour avion train valise départ travel travelling road trip holiday vacation getaway plane flight suitcase journey",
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
