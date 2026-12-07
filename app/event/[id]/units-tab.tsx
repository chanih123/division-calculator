import { ActionForm, ConfirmButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { PhoneIcon, UsersIcon } from "@/components/ui/icons";
import { splitMethodLabels } from "@/lib/events/messages";
import { eventPermissions, unitPermissions } from "@/lib/events/permissions";
import type { EventDetails, EventUnit } from "@/lib/events/queries";
import { formatPhone } from "@/lib/events/units";
import { UnitEditPanel } from "./unit-edit-panel";
import {
  addUnit,
  appointOrganizer,
  deleteUnit,
  handOverOrganizer,
  leaveUnit,
  removeMember,
  setSplitMethod,
} from "../actions";

export function UnitsTab({ event }: { event: EventDetails }) {
  const perms = eventPermissions({ isOrganizer: event.isOrganizer, status: event.status });

  return (
    <div className="flex flex-col gap-2.5">
      {event.units.map((unit) => (
        <UnitCard key={unit.id} event={event} unit={unit} />
      ))}

      {perms.addUnit && (
        <Panel title="משתמש חדש">
          <ActionForm action={addUnit} hidden={{ eventId: event.id }} submitText="הוספה" pendingText="מוסיף...">
            <Field label="שם (למשל משפחת כהן)" name="unitName" />
            <Field label="מספר נפשות" name="headcount" type="number" inputMode="numeric" min={1} max={100} defaultValue="1" />
            <Field
              label="טלפון לקבלת תשלום (לא חובה)"
              name="phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              className="text-right"
            />
          </ActionForm>
        </Panel>
      )}

      {event.isOrganizer && (
        <Panel title="ניהול האירוע">
          {perms.changeSplitMethod && (
            <ActionForm action={setSplitMethod} hidden={{ eventId: event.id }} submitText="שמירה">
              <label htmlFor="splitMethod" className="text-sm font-medium text-ink">
                שיטת חלוקה
              </label>
              <select
                id="splitMethod"
                name="splitMethod"
                defaultValue={event.splitMethod}
                className="min-h-11 rounded-xl border border-line bg-white px-3.5 text-base text-ink"
              >
                <option value="byHeadcount">{splitMethodLabels.byHeadcount}</option>
                <option value="equalPerUnit">{splitMethodLabels.equalPerUnit}</option>
              </select>
            </ActionForm>
          )}
          <Organizers event={event} />
        </Panel>
      )}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="rounded-[16px] bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center px-5 text-base font-bold text-ink">{title}</summary>
      <div className="flex flex-col gap-4 border-t border-divider px-5 py-4">{children}</div>
    </details>
  );
}

function Organizers({ event }: { event: EventDetails }) {
  const organizerIds = new Set(event.organizers.map((o) => o.userId));
  const people = event.units.flatMap((u) => u.members);
  const candidates = people.filter((p) => !organizerIds.has(p.userId));

  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-4">
      <h3 className="text-sm font-medium text-ink">מארגנים</h3>
      <p className="text-sm text-ink-soft">{event.organizers.map((o) => o.name).join(", ")}</p>
      {candidates.length > 0 && (
        <ul className="flex flex-col gap-3">
          {candidates.map((p) => (
            <li key={p.userId} className="flex flex-col gap-2">
              <p className="text-sm text-ink">{p.name}</p>
              <ConfirmButton
                action={appointOrganizer}
                hidden={{ eventId: event.id, memberId: p.userId }}
                label={`מינוי ${p.name} למארגן`}
                message={`${p.name} יהפוך למארגן עם כל ההרשאות באירוע. להמשיך?`}
              />
              <ConfirmButton
                action={handOverOrganizer}
                hidden={{ eventId: event.id, memberId: p.userId }}
                label={`העברת התפקיד ל${p.name}`}
                message={`${p.name} יהפוך למארגן, ואת תפסיקי להיות מארגנת. להמשיך?`}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UnitCard({ event, unit }: { event: EventDetails; unit: EventUnit }) {
  const isMember = unit.members.some((m) => m.userId === event.myUserId);
  const perms = unitPermissions(
    { isOrganizer: event.isOrganizer, isMember, status: event.status },
    { memberCount: unit.members.length, hasExpenses: unit.hasExpenses },
  );
  const organizerIds = new Set(event.organizers.map((o) => o.userId));
  const canEdit = perms.editHeadcount || perms.editName || perms.editPaymentPhone || perms.removeMembers || perms.leave;
  const ids = { eventId: event.id, unitId: unit.id };

  return (
    <article className="rounded-[16px] bg-white">
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">{unit.name}</h2>
          <span className="shrink-0 rounded-full bg-tint px-3.5 py-1 text-sm font-medium text-link">
            {unit.headcount} נפשות
          </span>
        </div>

        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <UsersIcon width={18} height={18} className="shrink-0 text-link" />
          {unit.members.length > 0
            ? unit.members
                .map((m) => (organizerIds.has(m.userId) ? `${m.name} (מארגן)` : m.name))
                .join(", ")
            : "אין עדיין אנשים מחוברים"}
        </p>
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <PhoneIcon width={18} height={18} className="shrink-0 text-link" />
          {unit.paymentPhone ? (
            <span dir="ltr">{formatPhone(unit.paymentPhone)}</span>
          ) : (
            "טלפון לקבלת תשלום לא הוגדר"
          )}
        </p>
      </div>

      {canEdit && (
        <UnitEditPanel
          eventId={event.id}
          unitId={unit.id}
          name={unit.name}
          headcount={unit.headcount}
          paymentPhone={unit.paymentPhone}
          canEditName={perms.editName}
          canEditHeadcount={perms.editHeadcount}
          canEditPhone={perms.editPaymentPhone}
        >
          {perms.removeMembers &&
            unit.members
              .filter((m) => m.userId !== event.myUserId)
              .map((m) => (
                <ConfirmButton
                  key={m.userId}
                  action={removeMember}
                  hidden={{ eventId: event.id, memberId: m.userId }}
                  label={`הסרת ${m.name}`}
                  message={`${m.name} יוסר מהאירוע ולא יראה אותו יותר, עד שיצטרף שוב דרך קישור ההזמנה. להסיר?`}
                  confirmText="הסרה"
                  danger
                />
              ))}

          {perms.leave && (
            <ConfirmButton
              action={leaveUnit}
              hidden={{ eventId: event.id }}
              label="עזיבת האירוע"
              message="לעזוב את האירוע? אפשר יהיה להצטרף שוב דרך קישור ההזמנה. אם את לא מארגנת, האירוע ייעלם מהרשימה שלך."
              confirmText="עזיבה"
              danger
            />
          )}

          {event.isOrganizer && event.status === "open" &&
            (perms.delete ? (
              <ConfirmButton
                action={deleteUnit}
                hidden={ids}
                label="מחיקת המשתמש"
                message={`למחוק את ${unit.name} מהאירוע?`}
                confirmText="מחיקה"
                danger
              />
            ) : (
              <p className="text-sm text-ink-soft">אפשר למחוק רק משתמש בלי אנשים מחוברים ובלי הוצאות.</p>
            ))}
        </UnitEditPanel>
      )}
    </article>
  );
}
