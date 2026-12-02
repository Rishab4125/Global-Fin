// The risk-profile questionnaire: five questions, each answer scored 1 to 4. Pure.
import type { Bucket, Profile } from "./allocation";

export interface Question {
  id: string;
  text: string;
  /** Four answers, in score order 1 to 4. */
  answers: [string, string, string, string];
}

export const QUESTIONS: Question[] = [
  { id: "q1", text: "When will you need most of this money?", answers: ["Within 3 years", "3 to 5 years", "5 to 10 years", "More than 10 years"] },
  { id: "q2", text: "If your investments fell 20% in a month, you would:", answers: ["Sell everything", "Sell some", "Hold and wait", "Invest more"] },
  {
    id: "q3",
    text: "Your income is:",
    answers: ["Uncertain", "Stable, with dependants", "Stable", "Stable, with plenty left over"],
  },
  {
    id: "q4",
    text: "Your experience with stocks and equity funds:",
    answers: ["None", "Under 2 years", "2 to 5 years", "More than 5 years"],
  },
  {
    id: "q5",
    text: "Emergency savings (6 months of expenses):",
    answers: ["None", "Partly", "Yes", "Yes, plus insurance"],
  },
];

export const MAX_SCORE = QUESTIONS.length * 4;

/** Up to 10 is Conservative, 11 to 15 Balanced, 16 and above Aggressive. */
export const profileFromScore = (score: number): Profile => (score <= 10 ? "Conservative" : score <= 15 ? "Balanced" : "Aggressive");

/** The total for a set of answers (each 1 to 4), or null when an answer is missing or out of range. */
export function scoreAnswers(answers: unknown[]): number | null {
  if (answers.length !== QUESTIONS.length) return null;
  let total = 0;
  for (const a of answers) {
    const n = typeof a === "string" ? Number(a) : a;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 4) return null;
    total += n;
  }
  return total;
}

export type RiskMethod = "questionnaire" | "skipped";

/** What is stored for a user. */
export interface SavedRiskProfile {
  profile: Profile;
  score: number | null;
  method: RiskMethod;
  /** What the user invests in. Every bucket unless they narrowed it. */
  buckets: Bucket[];
  /** yyyy-mm-dd */
  takenOn: string;
}
