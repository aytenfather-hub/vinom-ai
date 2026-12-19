/** Songs studio vocabulary — shared by the lyrics route (server) and the page (client). */
export const SONG_TEMPLATES = ['birthday', 'zaffa', 'sheila', 'kids', 'jingle', 'free'] as const;
export const SONG_DIALECTS = ['gulf', 'egyptian', 'levantine', 'sudanese', 'msa', 'english'] as const;
export type SongTemplate = (typeof SONG_TEMPLATES)[number];
export type SongDialect = (typeof SONG_DIALECTS)[number];
export const SONG_MODEL = 'minimax-music-2-6';
/** MiniMax Music lyric limit (characters, incl. [Verse]/[Chorus] tags). */
export const SONG_LYRICS_MAX = 3500;
