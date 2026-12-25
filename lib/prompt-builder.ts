/**
 * The prompt builder's one rule: a chip adds its words to the prompt (", " between ideas) and a second tap takes
 * exactly those words out again. The prompt stays plain text the creator can edit; nothing is hidden or rewritten.
 */
const SEP = /[,،]\s*/;

export function hasPhrase(prompt: string, phrase: string): boolean {
  const p = phrase.trim().toLowerCase();
  return prompt.split(SEP).some((part) => part.trim().toLowerCase() === p);
}

export function togglePhrase(prompt: string, phrase: string, max = 2000): string {
  const ph = phrase.trim();
  if (!ph) return prompt;
  const parts = prompt.split(SEP);
  if (hasPhrase(prompt, ph)) {
    const kept = parts.filter((part) => part.trim().toLowerCase() !== ph.toLowerCase());
    return kept.map((s) => s.trim()).filter(Boolean).join(joiner(prompt));
  }
  const base = prompt.trim().replace(/[,،]\s*$/, '');
  const next = base ? `${base}${joiner(prompt)}${ph}` : ph;
  return next.length > max ? prompt : next;
}

/** Arabic prompts join with the Arabic comma, others with a Latin one. */
const joiner = (prompt: string) => (/[\u0600-\u06FF]/.test(prompt) && !/[a-z]{3}/i.test(prompt.replace(/@\S+/g, '')) ? '، ' : ', ');
