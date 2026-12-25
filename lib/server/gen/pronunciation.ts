/**
 * How VINOM is said (flag audio.pronunciation): an ElevenLabs pronunciation dictionary, applied to every
 * text-to-speech call of the site (speech and cloned voices). Rules (alias, any case, whole words only):
 *   VINOM → "Veenom"      «فينوم» → «ڤينوم»
 * No version is pinned, so words added to the dictionary in the ElevenLabs dashboard ("VINOM brand") apply at once.
 * The id is not a secret: it only works with our account's key.
 * Dubbing cannot take a dictionary (ElevenLabs' dubbing endpoints have no such field); there the brand is protected
 * with key terms instead (dub-project.ts, flag audio.dub_keyterms).
 */
export const PRONUNCIATION_DICTIONARIES = [{ pronunciation_dictionary_id: 'mm1NBeDxLx22mNJNjo1r' }] as const;

/** The TTS body with the dictionary added, when the flag is on for this request. */
export function withPronunciation<T extends object>(body: T, on: boolean): T & { pronunciation_dictionary_locators?: { pronunciation_dictionary_id: string }[] } {
  return on ? { ...body, pronunciation_dictionary_locators: PRONUNCIATION_DICTIONARIES.map((d) => ({ ...d })) } : body;
}

/** A refusal caused by the dictionary itself (missing, no access): speak without it rather than fail the job. */
export function dictionaryRefused(status: number, text: string): boolean {
  return status >= 400 && status < 500 && /pronunciation/i.test(text);
}
