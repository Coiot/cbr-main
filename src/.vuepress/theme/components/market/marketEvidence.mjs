// Published market data can contain middle-dot separators between observations.
export function marketEvidence(text) {
  return text?.replace(/\s+·\s+/g, ', ');
}
