import { ChatAnthropic } from '@langchain/anthropic';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

/**
 * Key-gated model factories (blueprint graceful-degradation pattern).
 * Return null when the key is absent → callers fall back to a deterministic mock,
 * so the app boots/runs on an empty `.env` in dev.
 *
 * Primary (Anthropic) is pending final confirmation — see IMPLEMENTATION_PLAN §0.
 */
export const getPrimaryModel = (opts?: { temperature?: number }) => {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  return new ChatAnthropic({
    model: 'claude-sonnet-4-6',
    temperature: opts?.temperature ?? 0.3,
    apiKey: process.env.ANTHROPIC_API_KEY,
  });
};

/** Cheap model for high-volume, low-stakes paths (e.g. aptitude MCQ grading). */
export const getCheapModel = (opts?: { temperature?: number }) => {
  if (!process.env.GEMINI_API_KEY) return null;
  return new ChatGoogleGenerativeAI({
    model: 'gemini-flash-lite-latest',
    temperature: opts?.temperature ?? 0.2,
    apiKey: process.env.GEMINI_API_KEY,
  });
};
