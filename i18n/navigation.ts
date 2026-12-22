import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

// Always use these instead of next/link & next/navigation so the locale prefix is kept.
export const { redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
// the link prefetches on intent (hover / focus / touch), not for every link on screen: see ./link
export { Link } from './link';
