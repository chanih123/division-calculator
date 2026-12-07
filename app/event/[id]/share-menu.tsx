"use client";

import { useState, useSyncExternalStore } from "react";
import { ConfirmButton } from "@/components/ui/action-form";
import { ChatIcon, CheckIcon, CopyIcon, ShareIcon } from "@/components/ui/icons";
import { inviteUrl, whatsappShareUrl } from "@/lib/events/invite";
import { rotateInvite } from "../actions";

const noSubscription = () => () => {};
const origin = () => window.location.origin;
const serverOrigin = () => "";

/** Share button in the event header: opens a panel to copy the link or send it on WhatsApp. */
export function ShareMenu({
  eventId,
  eventName,
  token,
  canRotate,
}: {
  eventId: string;
  eventName: string;
  token: string;
  canRotate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const siteOrigin = useSyncExternalStore(noSubscription, origin, serverOrigin);
  const url = inviteUrl(siteOrigin, token);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard is blocked: the link is shown on screen to copy by hand.
      setCopied(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="שיתוף קישור הזמנה"
        aria-expanded={open}
        className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-ink"
      >
        <ShareIcon />
      </button>

      {open && (
        <section
          aria-label="שיתוף קישור הזמנה"
          className="order-last flex w-full basis-full flex-col gap-3 rounded-[20px] bg-white p-5"
        >
          <h2 className="text-lg font-bold text-ink">הזמנה לאירוע</h2>
          <p className="text-sm text-ink-soft">מי שיפתח את הקישור יוכל להצטרף לאירוע.</p>
          <p dir="ltr" className="break-all rounded-xl bg-background px-3.5 py-3 text-left text-sm text-ink-soft">
            {siteOrigin ? url : "..."}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copy}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary text-sm font-bold text-on-primary"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "הקישור הועתק" : "העתקת קישור"}
            </button>
            <a
              href={whatsappShareUrl(eventName, url)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-tint text-sm font-bold text-link"
            >
              <ChatIcon />
              שליחה בוואטסאפ
            </a>
          </div>
          {canRotate && (
            <ConfirmButton
              action={rotateInvite}
              hidden={{ eventId }}
              label="חידוש קישור"
              message="יווצר קישור חדש, והקישור הישן יפסיק לעבוד. מי שכבר באירוע לא מושפע, אבל מי שקיבל את הקישור הישן ולא הצטרף יצטרך קישור חדש. להמשיך?"
              confirmText="חידוש"
            />
          )}
        </section>
      )}
    </>
  );
}
