import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

// Always use these instead of next/link & next/navigation so the locale prefix is kept.
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
