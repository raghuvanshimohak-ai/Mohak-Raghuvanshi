/**
 * Firebase Cloud Functions v2 reference implementation for `getTopMatches`.
 * Shares the exact same deterministic hybrid filtering + weighted scoring module
 * used by the Express API server (`server.ts`), ready for Firebase Blaze deployment.
 *
 * Keep GEMINI_API_KEY in Firebase Functions Secrets (`defineSecret('GEMINI_API_KEY')`).
 */
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  buildFallbackExplanation,
  CandidateListing,
  rankTopCandidates,
} from '../../shared/matchingEngine.ts';
import { MatchExplanation, MatchResult, PublicProfile, SeekerRequirements } from '../../shared/types.ts';

export interface GetTopMatchesInput {
  seekerProfile: PublicProfile;
  requirements: SeekerRequirements;
  candidates: CandidateListing[];
  blockedUids: string[];
  geminiApiKey?: string;
}

export async function runGetTopMatchesCloudFunction(input: GetTopMatchesInput): Promise<MatchResult[]> {
  const topThree = rankTopCandidates(
    input.seekerProfile,
    input.requirements,
    input.candidates,
    new Set(input.blockedUids),
  );

  if (topThree.length === 0) return [];

  const explanationMap = new Map<string, MatchExplanation>();
  if (input.geminiApiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey: input.geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          seeker: input.seekerProfile,
          requirements: input.requirements,
          matches: topThree.map((m) => ({
            listingId: m.listingId,
            score: m.score,
            listing: m.listing,
            host: m.hostProfile,
          })),
        }),
        config: {
          systemInstruction:
            'For each listingId, return a 2-3 sentence whyYouMatch explanation and one realistic frictionPoint as strict JSON.',
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    listingId: { type: Type.STRING },
                    whyYouMatch: { type: Type.STRING },
                    frictionPoint: { type: Type.STRING },
                  },
                  required: ['listingId', 'whyYouMatch', 'frictionPoint'],
                },
              },
            },
            required: ['explanations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        explanations?: Array<{ listingId: string; whyYouMatch: string; frictionPoint: string }>;
      };

      for (const item of parsed.explanations ?? []) {
        explanationMap.set(item.listingId, {
          whyYouMatch: item.whyYouMatch,
          frictionPoint: item.frictionPoint,
          source: 'gemini',
        });
      }
    } catch {
      // Fallback handled below
    }
  }

  return topThree.map((item) => ({
    ...item,
    explanation:
      explanationMap.get(item.listingId) ??
      buildFallbackExplanation(
        input.seekerProfile,
        input.requirements,
        { listing: item.listing, hostProfile: item.hostProfile },
        item.breakdown,
      ),
  }));
}
