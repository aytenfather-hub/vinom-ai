import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, invalid, summaryFor } from '@/lib/server/settings';
import { avatarSchema, profileSchema } from '@/components/settings/schemas';

const body = profileSchema.partial().extend({ avatar: avatarSchema.optional() });

/** PATCH /api/settings/profile — display name, @username (unique), bio, links, public toggle, avatar (data URL or null). */
export const PATCH = withUser(async (user, req) => {
  await latency();
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();
  const profile = db.profiles.get(user.id);
  if (!profile) return fail(404, 'not_found');
  const x = extrasFor(user.id);
  const d = parsed.data;
  if (d.username !== undefined && d.username !== profile.username) {
    const taken = [...db.profiles.values()].some((p) => p.userId !== user.id && p.username.toLowerCase() === d.username);
    if (taken) return fail(409, 'username_taken', 'usernameTaken');
    profile.username = d.username;
  }
  if (d.displayName !== undefined) profile.displayName = d.displayName;
  if (d.bio !== undefined) profile.bio = d.bio;
  if (d.links !== undefined) profile.links = d.links;
  if (d.publicProfile !== undefined) x.publicProfile = d.publicProfile;
  if (d.avatar !== undefined) {
    if (d.avatar === null) delete x.avatarUrl;
    else x.avatarUrl = d.avatar;
    profile.avatarUrl = x.avatarUrl;
  }
  profile.publicProfile = x.publicProfile;
  return ok({ profile, settings: summaryFor(user) });
});
