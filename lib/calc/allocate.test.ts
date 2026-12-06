import { describe, expect, test } from "vitest";
import { allocateByWeights } from "./allocate";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("allocateByWeights", () => {
  test("exact split by headcount: 1,200 ₪ by 6/3/3", () => {
    expect(allocateByWeights(120_000, [6, 3, 3])).toEqual([
      60_000, 30_000, 30_000,
    ]);
  });

  test("100 ₪ among 3 equal units: leftover agora goes to the first", () => {
    expect(allocateByWeights(10_000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
  });

  test("two leftover agorot go to the first two on a tie", () => {
    expect(allocateByWeights(200, [1, 1, 1])).toEqual([67, 67, 66]);
  });

  test("largest remainder wins over order", () => {
    // 100 * 1/3 = 33.33, 100 * 2/3 = 66.67
    expect(allocateByWeights(100, [1, 2])).toEqual([33, 67]);
  });

  test("zero total gives zero shares", () => {
    expect(allocateByWeights(0, [2, 3])).toEqual([0, 0]);
  });

  test("shares always sum exactly to the total", () => {
    const weightSets = [
      [1],
      [1, 1],
      [1, 2],
      [3, 3, 6],
      [1, 1, 1],
      [2, 5, 7, 1],
      [1, 1, 1, 1, 1, 1],
      [4, 3, 2, 6, 1],
    ];
    for (const weights of weightSets) {
      for (let total = 1; total <= 10_000; total += 7) {
        const shares = allocateByWeights(total, weights);
        expect(sum(shares)).toBe(total);
        for (const s of shares) {
          expect(Number.isInteger(s)).toBe(true);
          expect(s).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  test("each share is less than one agora away from the exact share", () => {
    const weights = [6, 3, 2, 1];
    const w = sum(weights);
    for (let total = 1; total <= 5_000; total += 13) {
      allocateByWeights(total, weights).forEach((s, i) => {
        expect(Math.abs(s - (total * weights[i]) / w)).toBeLessThan(1);
      });
    }
  });

  test("rejects invalid input", () => {
    expect(() => allocateByWeights(10.5, [1])).toThrow();
    expect(() => allocateByWeights(-1, [1])).toThrow();
    expect(() => allocateByWeights(100, [])).toThrow();
    expect(() => allocateByWeights(100, [0, 1])).toThrow();
    expect(() => allocateByWeights(100, [1.5])).toThrow();
  });
});
