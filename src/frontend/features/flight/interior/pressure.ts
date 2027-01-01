// The pressure vessel is a square with cropped corners. Its long flats face
// A, C, E and G. All layers are offset normal to each of the eight faces.
export const deckHalf = 28, cornerCut = 9;
export const deckWidth = 2 * deckHalf, flatHalf = deckHalf - cornerCut;
export const deckDiagonal = (deckHalf + flatHalf) / Math.SQRT2;
export const outerHatch = 15.175;
export const dividerEnd = (deckHalf - 1.8) / Math.cos(Math.PI / 8);

export function faceRadius(i: number, a = deckHalf) {
  return i % 2 ? deckDiagonal + (a - deckHalf) : a;
}

export function faceHalfSpan(i: number, a = deckHalf) {
  const offset = (a - deckHalf) * (Math.SQRT2 - 1);
  return (i % 2 ? cornerCut / Math.SQRT2 : flatHalf) + offset;
}

export function pressureOutline(a = deckHalf): [number, number][] {
  const b = faceHalfSpan(0, a);
  return [[a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a], [b, -a], [a, -b]];
}
