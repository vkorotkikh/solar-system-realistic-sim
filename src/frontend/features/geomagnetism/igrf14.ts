import text from './igrf14.shc?raw';
import { parseShc } from './igrf';

/** IAGA's published coefficients, 1900 to 2030. Import this module lazily: the file is 42 kB. */
export const igrf14 = parseShc(text);
