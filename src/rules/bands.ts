/** The range bands as numbers: 0 Long, 1 Medium, 2 Close. */
import type { RangeIndex } from '../data/tuning';

/** Every range band, Long to Close. */
export const RANGES: readonly RangeIndex[] = [0, 1, 2];

/** A band moved by some steps, kept between Long and Close. */
export const clampRange = (r: number): RangeIndex => Math.max(0, Math.min(2, r)) as RangeIndex;
