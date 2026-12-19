/** A name as it's read in the middle of a sentence: "Visits" is "visits". A name in capitals, such as AI, keeps them. */
export const inSentence = (name: string) => (/^[A-ZÀ-Þ][a-zà-þ]/.test(name) ? name.charAt(0).toLocaleLowerCase() + name.slice(1) : name);

/** Italian counts as one of each: its endings vary, so each is written out. A word not here keeps its plural, or doesn't change ("clic"). */
const ONE_IN_ITALIAN: Readonly<Record<string, string>> = {
  visite: "visita", pagine: "pagina", "parole chiave": "parola chiave", "domande fatte": "domanda fatta", "lavori finiti": "lavoro finito", "lavori falliti": "lavoro fallito",
  eventi: "evento", acquisti: "acquisto", letture: "lettura", lettori: "lettore", aziende: "azienda", crediti: "credito",
};

/** A count's name for one of it: "clicks" is "click", "companies" is "company", "page views" is "page view", "impressioni" is "impressione". */
export function forOne(noun: string, language: string): string {
  if (language === "it") return ONE_IN_ITALIAN[noun] ?? noun.replace(/^(\S+ion)i\b/, "$1e");
  return noun.replace(/^((?:page )?[A-Za-z-]*[^s\s])s\b/, (word) => (word.endsWith("ies") ? `${word.slice(0, -3)}y` : word.slice(0, -1)));
}
