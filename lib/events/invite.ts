// Invite link and WhatsApp message. Pure code.

/** "https://site.com" + token -> "https://site.com/join/<token>". */
export function inviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/join/${encodeURIComponent(token)}`;
}

export function inviteMessage(eventName: string, url: string): string {
  return `הוזמנת ל"${eventName}". אפשר להצטרף כאן: ${url}`;
}

/** Opens WhatsApp (app or web) with a ready message and no chosen recipient. */
export function whatsappShareUrl(eventName: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(inviteMessage(eventName, url))}`;
}

const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Pulls the invite token out of a pasted link ("https://site/join/<token>") or a bare token. */
export function parseInviteInput(input: string): string | null {
  const m = UUID_IN_TEXT.exec(input);
  return m ? m[0].toLowerCase() : null;
}

/** "This is me" needs a free place: connected users fewer than the headcount. */
export function unitHasRoom(unit: { headcount: number; memberCount: number }): boolean {
  return unit.memberCount < unit.headcount;
}
