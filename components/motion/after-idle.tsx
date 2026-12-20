'use client';
import * as React from 'react';
import { onIdle } from './gsap';

/**
 * Renders its children once the page has settled (browser idle, at most a few seconds after load), as a
 * low-priority update. For content that is off the first screen and costly to send in the HTML — the rest of a
 * horizontal carousel — so phones parse and hydrate only what they show first. The children are the same.
 */
export function AfterIdle({ children, timeout = 3000 }: { children: React.ReactNode; timeout?: number }) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => onIdle(() => React.startTransition(() => setOn(true)), timeout), [timeout]);
  return on ? <>{children}</> : null;
}
