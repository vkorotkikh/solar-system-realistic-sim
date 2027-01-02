import { deckHalf } from './pressure';

// Both shafts run through every pressure deck, centred on the ±X flats.
export const liftDepth = 3.2, liftWidth = 3.1;
export const liftX = deckHalf - .3 - liftDepth / 2;
export const liftDoorX = liftX - liftDepth / 2;
