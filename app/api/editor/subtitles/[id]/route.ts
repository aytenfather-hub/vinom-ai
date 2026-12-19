import { fail, ok, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { featureOn } from '@/lib/server/gen/agents';
import { cleanCues, type Cue } from '@/lib/subtitles/cues';

type Ctx = { params: Promise<{ id: string }> };
const uuid = /^[0-9a-f-]{36}$/i;

/** GET /api/editor/subtitles/:generationId — the cues of one of YOUR subtitles jobs (flag `studio.video_editor`). */
export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  if (!isRealData() || !(await featureOn('studio.video_editor'))) return fail(503, 'coming_soon', 'Coming soon');
  const { id } = await params;
  if (!uuid.test(id)) return fail(404, 'not_found');
  const { data } = await createServiceClient().from('subtitle_tracks').select('cues, language, source_asset_id')
    .eq('generation_id', id).eq('user_id', user.id).maybeSingle(); // ownership check
  if (!data) return fail(404, 'not_found');
  return ok({ cues: cleanCues(Array.isArray(data.cues) ? (data.cues as unknown as Cue[]) : []), language: data.language, sourceAssetId: data.source_asset_id });
}, { real: true });
