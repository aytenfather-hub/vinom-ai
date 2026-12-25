import { getTranslations } from 'next-intl/server';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { SupportLauncher, type SupportCopy } from './support-launcher';

const ASK = ['label', 'placeholder', 'ask', 'asking', 'from', 'human', 'talk', 'notHelpful', 'again', 'error', 'limited', 'note'] as const;
const LAUNCHER = ['button', 'title', 'body', 'helpTitle', 'helpBody', 'contactTitle', 'contactBody'] as const;

/** Server half of the support button: the `support.button` switch and the copy (no client message namespace needed). */
export async function SupportMount() {
  const on = await featureOn('support.button').catch(() => false);
  if (!on) return null;
  const t = await getTranslations('help');
  const copy = Object.fromEntries(LAUNCHER.map((k) => [k, t(`launcher.${k}`)])) as unknown as SupportCopy;
  copy.askTitle = t('assistant.title');
  copy.ask = isRealData() ? (Object.fromEntries(ASK.map((k) => [k, t(`assistant.${k}`)])) as unknown as SupportCopy['ask']) : null;
  return <SupportLauncher copy={copy} />;
}
