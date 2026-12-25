import { describe, expect, it } from 'vitest';
import { miniApps } from '@/components/apps/catalog';
import realMedia from '@/config/real-media.json';

/**
 * The covers were picked by number when the samples were abstract placeholders; each number later became a real
 * picture, so «Neon Calligraphy» showed kunafa, «Ramadan Lantern» a perfume and «Product on Podium» camels.
 * Every cover now names what its real picture shows (see the grid in docs). No fitting picture → a designed cover.
 */
const SHOWS: Record<string, string> = {
  '/samples/images/img-03.jpg': 'falcon', '/samples/images/img-04.jpg': 'dunes', '/samples/images/img-05.jpg': 'lanterns',
  '/samples/images/img-07.jpg': 'perfume', '/samples/images/img-09.jpg': 'portrait', '/samples/images/img-12.jpg': 'calligraphy',
  '/samples/images/img-15.jpg': 'creator', '/samples/images/img-17.jpg': 'interior', '/samples/images/img-22.jpg': 'product',
  '/samples/images/img-23.jpg': 'city-lights', '/samples/images/img-26.jpg': 'wedding',
  '/samples/videos/vid-02.jpg': 'barista', '/samples/videos/vid-07.jpg': 'product', '/samples/videos/vid-08.jpg': 'mosque',
};
const EXPECT: Record<string, string> = {
  'ramadan-lantern': 'lanterns', 'product-shot': 'product', headshot: 'portrait', 'neon-calligraphy': 'calligraphy',
  'seasonal-card': 'wedding', 'pet-hero': 'falcon', 'dune-postcard': 'dunes', 'perfume-splash': 'perfume', 'majlis-restyle': 'interior',
  'talking-portrait': 'art', 'ugc-ad': 'creator', 'outfit-try-on': 'portrait', 'season-new-year': 'city-lights', 'season-eid': 'mosque',
  'product-ad-photo': 'product',
};

describe('app cards show a picture of what they make', () => {
  it('the three reported cards', () => {
    const by = (s: string) => miniApps.find((a) => a.slug === s)!;
    expect(SHOWS[by('neon-calligraphy').cover!]).toBe('calligraphy');
    expect(SHOWS[by('ramadan-lantern').cover!]).toBe('lanterns');
    expect(SHOWS[by('product-shot').cover!]).toBe('product');
    expect(by('talking-portrait').art).toBe('talk'); // was a barista pouring coffee
  });
  it('every card: a known matching picture, or a designed cover', () => {
    for (const a of miniApps) {
      if (!a.cover) { expect(a.art, a.slug).toBeTruthy(); continue; }
      expect(SHOWS[a.cover], `${a.slug} → ${a.cover} is not a checked picture`).toBe(EXPECT[a.slug]);
      expect((realMedia as Record<string, string>)[a.cover], a.slug).toBeTruthy(); // a real file behind it
    }
  });
});
