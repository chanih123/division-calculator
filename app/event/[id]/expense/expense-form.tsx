"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { CameraIcon, MinusIcon, PlusIcon } from "@/components/ui/icons";
import type { SplitMethod } from "@/lib/calc";
import { compressImage } from "@/lib/expenses/compress-image";
import { dayLabel } from "@/lib/expenses/format";
import { expenseMessages, MAX_DESCRIPTION_LENGTH } from "@/lib/expenses/messages";
import {
  isValidDay,
  validateExpenseForm,
  validateReceiptFile,
  type ExpenseFieldErrors,
} from "@/lib/expenses/validation";
import { createClient } from "@/lib/supabase/client";
import { saveExpense } from "../../expense-actions";

export interface ExpenseFormUnit {
  id: string;
  name: string;
  headcount: number;
}

export interface ExpenseFormInitial {
  amount: string;
  description: string;
  paidBy: string;
  date: string;
  /** Headcount chosen for each participating unit; units missing here do not take part. */
  participants: Record<string, number>;
  receiptPath: string | null;
  receiptUrl: string | null;
}

/**
 * Add / edit expense, as in docs/design/add-expense.png.
 * The input is checked here first (friendly Hebrew messages, nothing is sent while
 * something is wrong), then again on the server. A receipt photo is compressed and
 * uploaded straight from the browser only when saving.
 */
export function ExpenseForm({
  eventId,
  expenseId,
  splitMethod,
  units,
  myUnitId,
  initial,
}: {
  eventId: string;
  expenseId?: string;
  splitMethod: SplitMethod;
  units: ExpenseFormUnit[];
  myUnitId: string | null;
  initial: ExpenseFormInitial;
}) {
  const ids = useId();
  const [amount, setAmount] = useState(initial.amount);
  const [description, setDescription] = useState(initial.description);
  const [paidBy, setPaidBy] = useState(initial.paidBy);
  const [date, setDate] = useState(initial.date);
  const [chosen, setChosen] = useState(() =>
    Object.fromEntries(
      units.map((u) => [u.id, { on: u.id in initial.participants, headcount: initial.participants[u.id] ?? u.headcount }]),
    ),
  );
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [keepExisting, setKeepExisting] = useState(!!initial.receiptPath);
  const [errors, setErrors] = useState<ExpenseFieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.preview);
  }, [photo]);

  const byHeadcount = splitMethod === "byHeadcount";
  const on = units.filter((u) => chosen[u.id].on);
  const summary = byHeadcount
    ? `${on.reduce((s, u) => s + chosen[u.id].headcount, 0)} מתוך ${units.reduce((s, u) => s + u.headcount, 0)} נפשות`
    : `${on.length} מתוך ${units.length} משתמשים`;

  function setUnit(unitId: string, change: Partial<{ on: boolean; headcount: number }>) {
    setChosen((prev) => ({ ...prev, [unitId]: { ...prev[unitId], ...change } }));
    setErrors((e) => ({ ...e, participants: undefined }));
  }

  function choosePhoto(file: File | undefined) {
    if (!file) return;
    const error = validateReceiptFile(file);
    setErrors((e) => ({ ...e, receipt: error }));
    if (error) return;
    setPhoto({ file, preview: URL.createObjectURL(file) });
  }

  function removePhoto() {
    setPhoto(null);
    setKeepExisting(false);
    setErrors((e) => ({ ...e, receipt: undefined }));
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    const participants = on.map((u) => ({ unitId: u.id, headcount: chosen[u.id].headcount }));
    const checked = validateExpenseForm({ amount, description, paidBy, date, participants }, units);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    if (errors.receipt) return;
    setErrors({});

    startTransition(async () => {
      let receiptPath = keepExisting ? (initial.receiptPath ?? "") : "";
      if (photo) {
        let blob: Blob;
        try {
          blob = await compressImage(photo.file);
        } catch {
          setErrors({ receipt: expenseMessages.receiptUnreadable });
          return;
        }
        const path = `${eventId}/${crypto.randomUUID()}.jpg`;
        const { error } = await createClient()
          .storage.from("receipts")
          .upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (error) {
          setErrors({ receipt: expenseMessages.receiptUploadFailed });
          return;
        }
        receiptPath = path;
      }

      const data = new FormData();
      data.set("eventId", eventId);
      data.set("expenseId", expenseId ?? "");
      data.set("amount", amount);
      data.set("description", description);
      data.set("paidBy", paidBy);
      data.set("date", date);
      data.set("participants", JSON.stringify(participants));
      data.set("receiptPath", receiptPath);
      // On success the action moves to another page; it returns only on errors.
      const result = await saveExpense({}, data);
      setFormError(result?.error);
      setErrors((result?.fieldErrors as ExpenseFieldErrors | undefined) ?? {});
    });
  }

  const showPhoto = photo?.preview ?? (keepExisting ? initial.receiptUrl : null);
  const hasPhoto = !!photo || (keepExisting && !!initial.receiptPath);

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col gap-4">
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {formError}
        </p>
      )}

      <section className="flex flex-col gap-2 rounded-[20px] bg-white p-5">
        <label htmlFor={`${ids}-amount`} className="text-sm text-ink-soft">
          סכום
        </label>
        <div className="flex items-center gap-3">
          <input
            id={`${ids}-amount`}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            dir="ltr"
            placeholder="0"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setErrors((x) => ({ ...x, amount: undefined }));
            }}
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? `${ids}-amount-error` : undefined}
            className="min-h-14 w-full min-w-0 bg-transparent text-right text-5xl font-bold text-ink outline-none placeholder:text-line"
          />
          <span className="text-3xl font-bold text-ink" aria-hidden="true">
            ₪
          </span>
        </div>
        <FieldError id={`${ids}-amount-error`} text={errors.amount} />
      </section>

      <section className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${ids}-description`} className="text-sm font-medium text-ink">
            תיאור
          </label>
          <input
            id={`${ids}-description`}
            value={description}
            maxLength={MAX_DESCRIPTION_LENGTH + 20}
            placeholder="למשל: צימר, יין, מסעדה"
            onChange={(e) => {
              setDescription(e.target.value);
              setErrors((x) => ({ ...x, description: undefined }));
            }}
            aria-invalid={errors.description ? true : undefined}
            className={`min-h-11 rounded-xl border bg-white px-3.5 text-base text-ink outline-none focus:border-link ${
              errors.description ? "border-danger" : "border-line"
            }`}
          />
          <FieldError text={errors.description} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${ids}-paid-by`} className="text-sm font-medium text-ink">
              מי שילם
            </label>
            <select
              id={`${ids}-paid-by`}
              value={paidBy}
              onChange={(e) => {
                setPaidBy(e.target.value);
                setErrors((x) => ({ ...x, paidBy: undefined }));
              }}
              className={`min-h-11 w-full rounded-xl border bg-white px-3 text-base text-ink ${
                errors.paidBy ? "border-danger" : "border-line"
              }`}
            >
              {!paidBy && <option value="">בחירה</option>}
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.id === myUnitId ? `${u.name} (אני)` : u.name}
                </option>
              ))}
            </select>
            <FieldError text={errors.paidBy} />
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${ids}-date`} className="text-sm font-medium text-ink">
              יום
            </label>
            <input
              id={`${ids}-date`}
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setErrors((x) => ({ ...x, date: undefined }));
              }}
              // iOS gives date fields a wide minimum width of their own, which pushed the
              // form past the screen: drop the native look and let it shrink to its column.
              className={`block min-h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border bg-white px-3 text-right text-base text-ink ${
                errors.date ? "border-danger" : "border-line"
              }`}
            />
            {isValidDay(date) && !errors.date && <p className="text-sm text-ink-soft">{dayLabel(date)}</p>}
            <FieldError text={errors.date} />
          </div>
        </div>
      </section>

      <fieldset className="flex flex-col rounded-[20px] bg-white px-5 pb-2 pt-5">
        <legend className="sr-only">מי משתתף</legend>
        <div className="flex items-center justify-between gap-3 border-b border-divider pb-3">
          <h2 className="text-base font-bold text-ink" aria-hidden="true">
            מי משתתף
          </h2>
          <p className="text-sm text-ink-soft">{summary}</p>
        </div>
        <ul>
          {units.map((u) => {
            const c = chosen[u.id];
            return (
              <li key={u.id} className="flex min-h-[68px] items-center gap-3 border-b border-divider last:border-b-0">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={c.on}
                    onChange={(e) => setUnit(u.id, { on: e.target.checked })}
                    className="size-6 shrink-0 accent-link"
                  />
                  <span className={`truncate text-base ${c.on ? "text-ink" : "text-ink-soft"}`}>{u.name}</span>
                </label>
                {!c.on ? (
                  <span className="text-sm text-ink-soft">לא משתתף</span>
                ) : byHeadcount ? (
                  <div className="flex items-center gap-2">
                    <StepButton
                      label={`פחות נפשות ל${u.name}`}
                      disabled={c.headcount <= 1}
                      onClick={() => setUnit(u.id, { headcount: c.headcount - 1 })}
                    >
                      <MinusIcon />
                    </StepButton>
                    <span className="min-w-[4.5rem] text-center text-sm text-ink" aria-live="polite">
                      {c.headcount} מתוך {u.headcount}
                    </span>
                    <StepButton
                      label={`יותר נפשות ל${u.name}`}
                      disabled={c.headcount >= u.headcount}
                      onClick={() => setUnit(u.id, { headcount: c.headcount + 1 })}
                    >
                      <PlusIcon />
                    </StepButton>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <FieldError text={errors.participants} className="pb-3" />
      </fieldset>

      <section className="flex flex-col gap-2">
        {hasPhoto ? (
          <div className="flex flex-col gap-3 rounded-[20px] bg-white p-4">
            {showPhoto && (
              // A local preview or a signed link to a private file: next/image cannot optimize either.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={showPhoto} alt="תמונת הקבלה" className="max-h-56 w-full rounded-xl object-contain" />
            )}
            <div className="flex gap-2">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-2xl bg-tint text-sm font-medium text-link">
                החלפת התמונה
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    choosePhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                onClick={removePhoto}
                className="min-h-11 flex-1 rounded-2xl bg-tint text-sm font-medium text-link"
              >
                הסרת התמונה
              </button>
            </div>
          </div>
        ) : (
          <label className="flex min-h-[64px] cursor-pointer items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-line text-base text-link">
            <CameraIcon />
            תמונה של קבלה (לא חובה)
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                choosePhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        )}
        <FieldError text={errors.receipt} />
      </section>

      <button
        type="submit"
        disabled={pending}
        className="mt-auto h-[54px] rounded-2xl bg-primary text-base font-bold text-on-primary disabled:opacity-60"
      >
        {pending ? "שומר..." : "שמירה"}
      </button>
    </form>
  );
}

function FieldError({ text, id, className = "" }: { text?: string; id?: string; className?: string }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className={`text-sm text-danger ${className}`}>
      {text}
    </p>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-2xl bg-tint text-link disabled:opacity-40"
    >
      {children}
    </button>
  );
}
