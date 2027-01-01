import layout from './layout.json' with { type: 'json' };

// The exterior drawings use a 200-unit baseline. Pressure decks and
// Chariots are dimensioned independently in physical metres.
export const hullScale = layout.lengthM / layout.referenceLengthM;

export function hullView(view) {
  const { at, w, h } = view;
  return { ...view, at:at.map(n => n*hullScale), w:w*hullScale, h:h*hullScale };
}
