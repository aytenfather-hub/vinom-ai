/**
 * Temporary ("disposable") email services. Sign-ups with these addresses are refused, so the one-time free
 * trial can't be farmed with throwaway inboxes. Pure data, safe on the client (the sign-up form checks
 * before sending) and on the server (the sign-up API checks again).
 *
 * Lower case, exact domains; a sub-domain of a listed domain matches too (e.g. "x.mailinator.com").
 */
const DOMAINS = new Set([
  '10minutemail.com', '10minutemail.net', '10minemail.com', '20minutemail.com', '33mail.com',
  'anonbox.net', 'anonymbox.com', 'burnermail.io', 'byom.de', 'chacuo.net', 'cock.li',
  'deadaddress.com', 'discard.email', 'discardmail.com', 'discardmail.de', 'dispostable.com', 'dropmail.me',
  'emailondeck.com', 'emailtemporanea.com', 'emailtemporanea.net', 'fakeinbox.com', 'fakemail.net', 'fakemailgenerator.com',
  'getairmail.com', 'getnada.com', 'guerrillamail.biz', 'guerrillamail.com', 'guerrillamail.de', 'guerrillamail.info',
  'guerrillamail.net', 'guerrillamail.org', 'guerrillamailblock.com', 'grr.la', 'harakirimail.com', 'inboxbear.com',
  'incognitomail.org', 'jetable.org', 'mail-temp.com', 'mail.tm', 'mail7.io', 'mailcatch.com', 'maildrop.cc',
  'mailinator.com', 'mailinator.net', 'mailinator2.com', 'mailnesia.com', 'mailpoof.com', 'mailsac.com', 'mintemail.com',
  'moakt.com', 'mohmal.com', 'mt2015.com', 'mytemp.email', 'nada.email', 'nowmymail.com', 'one-time.email',
  'sharklasers.com', 'spam4.me', 'spambog.com', 'spambox.us', 'spamgourmet.com', 'spamex.com', 'tafmail.com',
  'temp-mail.io', 'temp-mail.org', 'tempail.com', 'tempinbox.com', 'tempm.com', 'tempmail.com', 'tempmail.dev',
  'tempmail.net', 'tempmail.plus', 'tempmailo.com', 'tempr.email', 'throwam.com', 'throwawaymail.com', 'tmail.ws',
  'tmailor.com', 'tmpmail.net', 'tmpmail.org', 'trashmail.com', 'trashmail.de', 'trashmail.net', 'wegwerfmail.de',
  'yopmail.com', 'yopmail.fr', 'yopmail.net', 'zetmail.com', 'emailfake.com', 'luxusmail.org', 'minuteinbox.com',
  'inboxkitten.com', 'mailforspam.com', 'spamdecoy.net', 'tempmailaddress.com', 'linshiyouxiang.net', 'disposablemail.com',
]);

/** True when the address uses a known temporary-email service. */
export function isDisposableEmail(email: string): boolean {
  const at = email.lastIndexOf('@');
  if (at < 0) return false;
  let domain = email.slice(at + 1).trim().toLowerCase().replace(/\.$/, '');
  for (;;) {
    if (DOMAINS.has(domain)) return true;
    const dot = domain.indexOf('.');
    if (dot < 0 || domain.indexOf('.', dot + 1) < 0) return false; // stop at the registrable part
    domain = domain.slice(dot + 1);
  }
}

export const DISPOSABLE_DOMAIN_COUNT = DOMAINS.size;
