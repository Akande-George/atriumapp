/** "Adébáyọ̀ O'Neil" becomes ["adebayo", "oneil"], so accents, capitals and spacing do not matter. */
const wordsOf = (name: string): string[] =>
  name
    .normalize("NFKD")
    .replace(/[\p{M}'’]/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** One letter missing, added, different, or two letters swapped. */
function isOneSlip(a: string, b: string): boolean {
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  const [restA, restB] = [a.slice(at), b.slice(at)];
  return (
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    restA.slice(1) === restB.slice(1) ||
    (restA.slice(2) === restB.slice(2) && restA[0] === restB[1] && restA[1] === restB[0])
  );
}

/** True when a word starts with what was typed. From 4 letters on, one slip is allowed. */
const startsLike = (word: string, typed: string): boolean =>
  word.startsWith(typed) || (typed.length >= 4 && [-1, 0, 1].some((more) => isOneSlip(typed, word.slice(0, typed.length + more))));

/** How many letters someone must type before names are suggested. */
export const LETTERS_TO_SEARCH = 3;
export const canSearch = (typed: string): boolean => wordsOf(typed).join("").length >= LETTERS_TO_SEARCH;

/** Every typed word must be in the name, in any order. */
export function nameMatches(name: string, typed: string): boolean {
  const words = wordsOf(name);
  return canSearch(typed) && wordsOf(typed).every((part) => words.some((word) => startsLike(word, part)));
}

/** The same words in any order. */
export const isSameName = (a: string, b: string): boolean => wordsOf(a).sort().join(" ") === wordsOf(b).sort().join(" ");
