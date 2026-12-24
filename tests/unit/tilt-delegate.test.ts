import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { tiltFor } from '@/components/motion/tilt-delegate';
import { TiltCard } from '@/components/motion/tilt-static';

describe('tilt cards without a client component per card', () => {
  it('centre is flat; corners tilt by at most max degrees, the same math as before', () => {
    expect(tiltFor(0.5, 0.5, 7).transform).toBe('perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0)');
    expect(tiltFor(1, 0, 7).transform).toBe('perspective(900px) rotateX(7deg) rotateY(7deg) translateZ(0)');
    expect(tiltFor(0.25, 0.75, 7)).toMatchObject({ mx: '25%', my: '75%' });
  });

  it('the card is plain HTML marked for the shared listener; will-change only on hover', () => {
    const html = renderToStaticMarkup(createElement(TiltCard, { max: 5, className: 'h-full', children: 'x' }));
    expect(html).toContain('data-tilt="5"');
    expect(html).toContain('hover:will-change-transform');
    expect(html).not.toMatch(/(^|\s)will-change-transform/);
  });
});
