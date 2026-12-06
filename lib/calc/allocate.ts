import type { Agorot } from "./types";

/**
 * Splits `total` agorot in proportion to `weights` using the largest
 * remainder method: everyone gets their share rounded down, then the
 * leftover agorot go one each to the largest fractional remainders.
 * Ties go to the earlier index. The result always sums to `total` exactly.
 */
export function allocateByWeights(total: Agorot, weights: number[]): Agorot[] {
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error(`total must be a non-negative integer, got ${total}`);
  }
  if (weights.length === 0) {
    throw new Error("weights must not be empty");
  }
  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 1) {
      throw new Error(`weights must be positive integers, got ${w}`);
    }
  }

  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  const shares = weights.map((w) => Math.floor((total * w) / weightSum));
  const remainders = weights.map((w) => (total * w) % weightSum);

  let leftover = total - shares.reduce((sum, s) => sum + s, 0);
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => remainders[b] - remainders[a] || a - b);
  for (const i of order) {
    if (leftover === 0) break;
    shares[i] += 1;
    leftover -= 1;
  }
  return shares;
}
