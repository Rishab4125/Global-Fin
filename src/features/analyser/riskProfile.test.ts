import { describe, expect, it } from "vitest";
import { MAX_SCORE, QUESTIONS, profileFromScore, scoreAnswers } from "./riskProfile";

describe("profileFromScore", () => {
  it("cuts at 10 and 15", () => {
    expect(profileFromScore(5)).toBe("Conservative");
    expect(profileFromScore(10)).toBe("Conservative");
    expect(profileFromScore(11)).toBe("Balanced");
    expect(profileFromScore(15)).toBe("Balanced");
    expect(profileFromScore(16)).toBe("Aggressive");
    expect(profileFromScore(20)).toBe("Aggressive");
  });
});

describe("scoreAnswers", () => {
  it("adds the five answers", () => {
    expect(scoreAnswers([1, 1, 1, 1, 1])).toBe(5);
    expect(scoreAnswers([4, 4, 4, 4, 4])).toBe(MAX_SCORE);
    expect(scoreAnswers(["3", "2", "3", "4", "3"])).toBe(15);
  });

  it("rejects missing, extra or out-of-range answers", () => {
    expect(scoreAnswers([1, 2, 3, 4])).toBeNull();
    expect(scoreAnswers([1, 2, 3, 4, 1, 1])).toBeNull();
    expect(scoreAnswers([1, 2, 3, 4, 5])).toBeNull();
    expect(scoreAnswers([0, 2, 3, 4, 1])).toBeNull();
    expect(scoreAnswers([1.5, 2, 3, 4, 1])).toBeNull();
    expect(scoreAnswers([null, 2, 3, 4, 1])).toBeNull();
    expect(scoreAnswers(["", 2, 3, 4, 1])).toBeNull();
  });
});

describe("QUESTIONS", () => {
  it("has five questions of four answers with unique ids", () => {
    expect(QUESTIONS).toHaveLength(5);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(5);
    for (const q of QUESTIONS) expect(q.answers).toHaveLength(4);
  });
});
