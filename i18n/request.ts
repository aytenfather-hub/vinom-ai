import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';
import { namespaces } from './namespaces';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const entries = await Promise.all(
    namespaces.map(async (ns) => {
      try {
        const mod = await import(`../messages/${locale}/${ns}.json`);
        return [ns, mod.default] as const;
      } catch {
        return [ns, {}] as const;
      }
    }),
  );
  return {
    locale,
    messages: Object.fromEntries(entries),
    timeZone: 'Asia/Riyadh',
    onError(error) {
      if (process.env.NODE_ENV !== 'production') console.error('[i18n]', error.message);
    },
  };
});
