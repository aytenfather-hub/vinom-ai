import { ok, withUser } from '@/lib/server/http';
import { currentPromo } from '@/lib/server/mstudio';

/** GET — display-only promo for the Marketing Studio Generate button (never changes the charge). */
export const GET = withUser(async () => ok({ promo: currentPromo() }));
