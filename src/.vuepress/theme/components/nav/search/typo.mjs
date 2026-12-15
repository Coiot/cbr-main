// At most one edit, including an adjacent transposition. Don't "correct"
// numbers, short abbreviations, or parts of an episode reference.
export function isNearWord(word, term) {
  if (term.length < 4 || Math.abs(term.length - word.length) > 1 ||
      !/^\p{L}+$/u.test(term) || !/^\p{L}+$/u.test(word)) return false;
  let i = 0;
  while (i < term.length && term[i] === word[i]) i++;
  if (term.length !== word.length) {
    return term.length > word.length
      ? term.slice(i + 1) === word.slice(i)
      : word.slice(i + 1) === term.slice(i);
  }
  return term.slice(i + 1) === word.slice(i + 1) ||
    (term[i] === word[i + 1] && term[i + 1] === word[i] && term.slice(i + 2) === word.slice(i + 2));
}
