import 'server-only';
import type { z } from 'zod';
import { newId } from '@/lib/server/db';
import { featureOn, writeFilmScript } from '@/lib/server/gen/agents';
import { scriptProblem, storyboardFromScript, storyPlan, styleLead } from '@/lib/film-storyboard';
import type { FilmData } from '@/components/film/types';
import type { filmCreateSchema } from './film';

type StoryBody = NonNullable<z.infer<typeof filmCreateSchema>['storyboard']>;

/**
 * Switch film.ai_script: the idea is split into shots by the screenwriter (one call to the cheapest Claude model),
 * each with its own place, action and moment. A script that repeats itself gets one retry with the reason; a second
 * miss, a refusal, the spend cap or no key → null, and the caller builds the free template storyboard as before.
 * The customer pays nothing for it either way: shots are paid one by one when generated.
 */
export async function aiStoryboard(userId: string, sb: StoryBody, locale: 'ar' | 'en'): Promise<FilmData | null> {
  if (!(await featureOn('film.ai_script').catch(() => false))) return null;
  const plan = storyPlan(sb.length);
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    let script: Awaited<ReturnType<typeof writeFilmScript>>;
    try {
      script = await writeFilmScript(userId, { idea: sb.idea, shots: plan.shots, style: styleLead(sb.style), feedback });
    } catch (e) {
      console.warn('[film-script] template used:', e instanceof Error ? e.message : e);
      return null;
    }
    const problem = scriptProblem(script.shots, plan.shots);
    if (!problem) return storyboardFromScript({ ...sb, locale }, script.shots, newId);
    console.warn('[film-script] rejected, attempt', attempt + 1, ':', problem.slice(0, 120));
    feedback = `Your previous script was rejected: ${problem} Write the whole script again.`;
  }
  return null;
}
