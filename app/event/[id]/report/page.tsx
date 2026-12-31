import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { BackLink } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";
import { eventPermissions, transferPermissions } from "@/lib/events/permissions";
import type { EventDetails, EventUnit } from "@/lib/events/queries";
import { formatPhone } from "@/lib/events/units";
import { expenseMessages } from "@/lib/expenses/messages";
import { settlementMessages } from "@/lib/settlement/messages";
import { getSettlementState } from "@/lib/settlement/queries";
import { formatWholeShekels, type PendingTransfer, type SettlementReport } from "@/lib/settlement/report";
import { reminderMessage, reminderRecipients, summaryMessage, whatsappLink } from "@/lib/settlement/whatsapp";
import { createClient } from "@/lib/supabase/server";
import { markTransfer, reopenEvent, unmarkTransfer } from "../../report-actions";
import { CopyPhone } from "./copy-phone";
import { ReminderMenu, type ReminderLink } from "./reminder-menu";

export const metadata: Metadata = { title: "דוח התחשבנות | מחשבון חלוקה" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ReportPage({ params }: PageProps<"/event/[id]/report">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <ReportScreen params={params} />
    </Suspense>
  );
}

async function ReportScreen({ params }: { params: PageProps<"/event/[id]/report">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const state = await getSettlementState(supabase, id, auth.user.id);
  if (!state) notFound();
  const { event, report } = state;
  // The report is made at closing; while open, the event screen shows live balances.
  if (event.status === "open") redirect(`/event/${id}`);

  const perms = eventPermissions({ isOrganizer: event.isOrganizer, status: event.status });

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-6">
      <header className="flex items-center gap-3">
        <BackLink href={`/event/${event.id}`} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold text-ink">דוח התחשבנות</h1>
          <p className="truncate text-sm text-ink-soft">
            {event.name}
            {report && ` · סה״כ ${formatWholeShekels(report.totalShekels)}`}
          </p>
        </div>
        <StatusPill status={event.status} />
      </header>

      {!report ? (
        <p className="rounded-[20px] bg-white p-5 text-center text-sm text-danger">{expenseMessages.balancesUnavailable}</p>
      ) : (
        <>
          <MyCard event={event} report={report} />
          <TransfersList event={event} report={report} />
          <Summary event={event} report={report} />
          {perms.sendSummary && <SendSummary event={event} report={report} />}
        </>
      )}

      {perms.reopen && (
        <div className="mt-auto pt-4">
          <ConfirmButton
            action={reopenEvent}
            hidden={{ eventId: event.id }}
            label="פתיחת האירוע מחדש"
            message={settlementMessages.reopenConfirm}
            confirmText="פתיחה מחדש"
          />
        </div>
      )}
    </main>
  );
}

function unitById(event: EventDetails): (id: string) => EventUnit | undefined {
  const map = new Map(event.units.map((u) => [u.id, u]));
  return (id) => map.get(id);
}

function MarkButton({ event, t, size }: { event: EventDetails; t: PendingTransfer; size: "primary" | "small" }) {
  return (
    <ActionForm
      action={markTransfer}
      hidden={{ eventId: event.id, from: t.from, to: t.to, shekels: String(t.shekels) }}
      submitText={size === "primary" ? "העברתי, לסמן כשולם" : "שילמתי"}
      pendingText="מסמן..."
      size={size}
      className="flex flex-col gap-2"
    >
      {null}
    </ActionForm>
  );
}

/** Top card: what my unit pays (with the receiver's phone) or receives. */
function MyCard({ event, report }: { event: EventDetails; report: SettlementReport }) {
  const unit = unitById(event);
  const mine = event.myUnitId ? unit(event.myUnitId) : undefined;
  if (!mine) return null;

  const pay = report.pending.filter((t) => t.from === mine.id);
  const receive = report.pending.filter((t) => t.to === mine.id);
  const canMark = transferPermissions(
    { isOrganizer: event.isOrganizer, myUnitId: event.myUnitId, status: event.status },
    { from: mine.id },
  ).mark;

  return (
    <section className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
      <p className="text-sm text-ink-soft">{mine.name}</p>
      {pay.map((t) => {
        const receiver = unit(t.to);
        return (
          <div key={`${t.from}-${t.to}`} className="flex flex-col gap-3">
            <p className="text-2xl font-bold text-ink">
              להעביר {formatWholeShekels(t.shekels)} ל{receiver?.name}
            </p>
            {receiver?.paymentPhone ? (
              <CopyPhone phone={receiver.paymentPhone} />
            ) : (
              <p className="text-sm text-ink-soft">{settlementMessages.noPaymentPhone}</p>
            )}
            {canMark && <MarkButton event={event} t={t} size="primary" />}
          </div>
        );
      })}
      {receive.map((t) => (
        <p key={`${t.from}-${t.to}`} className="text-2xl font-bold text-ink">
          לקבל {formatWholeShekels(t.shekels)} מ{unit(t.from)?.name}
        </p>
      ))}
      {pay.length === 0 && receive.length === 0 && (
        <p className="text-xl font-bold text-ink">{report.isSettled ? "הכול הוסדר" : "אין לך העברות פתוחות"}</p>
      )}
    </section>
  );
}

function reminderLinks(event: EventDetails, t: PendingTransfer): ReminderLink[] {
  const unit = unitById(event);
  const payer = unit(t.from);
  const receiver = unit(t.to);
  if (!payer || !receiver) return [];
  const text = reminderMessage({
    eventName: event.name,
    toName: receiver.name,
    shekels: t.shekels,
    toPhone: receiver.paymentPhone,
  });
  return reminderRecipients(payer).map((r) => ({ label: recipientLabel(r.name, r.phone), href: whatsappLink(r.phone, text) }));
}

function recipientLabel(name: string | null, phone: string): string {
  return `וואטסאפ ל${name ?? formatPhone(`0${phone.slice(3)}`)}`;
}

/** The end-of-event summary for one unit: a WhatsApp button for each of its people. */
function summaryLinks(event: EventDetails, report: SettlementReport, unitId: string): ReminderLink[] {
  const unit = unitById(event);
  const u = unit(unitId);
  const row = report.summary.find((r) => r.unitId === unitId);
  if (!u || !row) return [];
  const text = summaryMessage({
    eventName: event.name,
    shareShekels: row.shareShekels,
    paidShekels: row.paidShekels,
    pay: report.pending
      .filter((t) => t.from === unitId)
      .map((t) => ({ toName: unit(t.to)?.name ?? "", shekels: t.shekels, toPhone: unit(t.to)?.paymentPhone ?? null })),
    receive: report.pending
      .filter((t) => t.to === unitId)
      .map((t) => ({ fromName: unit(t.from)?.name ?? "", shekels: t.shekels })),
    hadPaidTransfers: report.paid.some((t) => t.from === unitId || t.to === unitId),
  });
  return reminderRecipients(u).map((r) => ({ label: recipientLabel(r.name, r.phone), href: whatsappLink(r.phone, text) }));
}

/** Organizer only: a summary message for every participant, not only those who owe. */
function SendSummary({ event, report }: { event: EventDetails; report: SettlementReport }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-sm text-ink-soft">שליחת סיכום לכולם</h2>
      <ul className="flex flex-col rounded-[20px] bg-white px-5">
        {event.units.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 border-t border-divider py-3 first:border-t-0">
            <p className="min-w-0 flex-1 truncate text-base font-medium text-ink">{u.name}</p>
            <ReminderMenu
              links={summaryLinks(event, report, u.id)}
              emptyText={settlementMessages.noPhoneForReminder}
              label={`שליחת סיכום ל${u.name} בוואטסאפ`}
            />
          </li>
        ))}
      </ul>
      <p className="px-1 text-xs text-ink-soft">כל אחד מקבל כמה יצא לו, כמה שילם, ומה נשאר להעביר או לקבל.</p>
    </section>
  );
}

/** Every transfer of this round: pending ones first, then the ones marked paid. */
function TransfersList({ event, report }: { event: EventDetails; report: SettlementReport }) {
  const unit = unitById(event);
  const actor = { isOrganizer: event.isOrganizer, myUnitId: event.myUnitId, status: event.status };
  const empty = report.pending.length === 0 && report.paid.length === 0;

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-sm text-ink-soft">כל ההעברות</h2>
      <ul className="flex flex-col rounded-[20px] bg-white px-5">
        {empty && <li className="py-4 text-sm text-ink-soft">אין העברות. כולם מאוזנים.</li>}
        {report.pending.map((t) => {
          const p = transferPermissions(actor, t);
          return (
            <li key={`p-${t.from}-${t.to}`} className="flex flex-col gap-3 border-t border-divider py-4 first:border-t-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium text-ink">
                    {unit(t.from)?.name} ← {unit(t.to)?.name}
                  </p>
                  <p className="text-sm text-ink-soft">ממתין</p>
                </div>
                <p className="shrink-0 text-lg font-bold text-ink">{formatWholeShekels(t.shekels)}</p>
                {p.remind && (
                  <ReminderMenu links={reminderLinks(event, t)} emptyText={settlementMessages.noPhoneForReminder} />
                )}
              </div>
              {/* My own transfers are marked from the card at the top. */}
              {p.mark && t.from !== event.myUnitId && <MarkButton event={event} t={t} size="small" />}
            </li>
          );
        })}
        {report.paid.map((t) => {
          const p = transferPermissions(actor, t);
          return (
            <li key={t.id} className="flex flex-col gap-3 border-t border-divider py-4 first:border-t-0">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium text-ink">
                    {unit(t.from)?.name} ← {unit(t.to)?.name}
                  </p>
                  <p className="text-sm text-done-text">שולם</p>
                </div>
                <p className="shrink-0 text-lg font-bold text-ink-soft">{formatWholeShekels(t.shekels)}</p>
              </div>
              {p.unmark && (
                <ConfirmButton
                  action={unmarkTransfer}
                  hidden={{ eventId: event.id, transferId: t.id }}
                  label="ביטול סימון"
                  message={settlementMessages.unmarkConfirm}
                  confirmText="ביטול הסימון"
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Each unit's share and what it paid, in whole shekels. */
function Summary({ event, report }: { event: EventDetails; report: SettlementReport }) {
  const unit = unitById(event);
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-sm text-ink-soft">סיכום לפי משתמשים</h2>
      <div className="rounded-[20px] bg-white px-5">
        <table className="w-full text-base text-ink">
          <thead>
            <tr className="text-sm text-ink-soft">
              <th scope="col" className="py-3 text-right font-normal">משתמש</th>
              <th scope="col" className="py-3 text-left font-normal">החלק שלו</th>
              <th scope="col" className="py-3 text-left font-normal">שילם</th>
            </tr>
          </thead>
          <tbody>
            {report.summary.map((r) => {
              const u = unit(r.unitId);
              return (
                <tr key={r.unitId} className="border-t border-divider">
                  <td className="py-3.5 text-right">
                    {u?.name} ({u?.headcount})
                  </td>
                  <td className="py-3.5 text-left">{formatWholeShekels(r.shareShekels)}</td>
                  <td className="py-3.5 text-left">{formatWholeShekels(r.paidShekels)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {report.roundingNote && <p className="px-1 text-xs text-ink-soft">{settlementMessages.roundingNote}</p>}
    </section>
  );
}
