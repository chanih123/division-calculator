import { describe, expect, it } from "vitest";
import { settlementErrorMessage, settlementMessages } from "./messages";
import { reminderMessage, reminderRecipients, summaryMessage, toInternationalPhone, whatsappLink } from "./whatsapp";

describe("phone numbers for WhatsApp", () => {
  it("converts Israeli numbers to the international format", () => {
    expect(toInternationalPhone("0501234567")).toBe("972501234567");
    expect(toInternationalPhone("050-123-4567")).toBe("972501234567");
    expect(toInternationalPhone("+972 50 123 4567")).toBe("972501234567");
    expect(toInternationalPhone("00972501234567")).toBe("972501234567");
    expect(toInternationalPhone("02-6234567")).toBe("97226234567");
  });

  it("returns null for a missing or invalid number", () => {
    expect(toInternationalPhone(null)).toBeNull();
    expect(toInternationalPhone("")).toBeNull();
    expect(toInternationalPhone("12345")).toBeNull();
    expect(toInternationalPhone("0000000001")).toBeNull();
  });
});

describe("reminder message", () => {
  it("speaks to the payer: the event, the amount and who receives, with the receiver's phone", () => {
    expect(
      reminderMessage({
        eventName: 'סופ"ש בצפון',
        toName: "משפחת מזרחי",
        shekels: 1280,
        toPhone: "0501234567",
      }),
    ).toBe("היי, לפי ההתחשבנות של 'סופ\"ש בצפון': אתה צריך להעביר 1,280 ₪ למשפחת מזרחי (050-1234567).");
  });

  it("leaves out the phone when the receiver has none", () => {
    expect(reminderMessage({ eventName: "יום הולדת", toName: "יוסי", shekels: 80, toPhone: null })).toBe(
      "היי, לפי ההתחשבנות של 'יום הולדת': אתה צריך להעביר 80 ₪ ליוסי.",
    );
  });

  it("the link encodes the text, and decoding it gives back the same message", () => {
    const text = "היי, לפי ההתחשבנות של 'סופ\"ש בצפון': אתה צריך להעביר 80 ₪ ליוסי (050-1234567). & ?#";
    const link = whatsappLink("972501234567", text);
    expect(link.startsWith("https://wa.me/972501234567?text=")).toBe(true);
    const encoded = link.slice("https://wa.me/972501234567?text=".length);
    expect(encoded).toBe(encodeURIComponent(text));
    // Characters that would break the link are escaped (' and ( ) are safe in a URL and stay).
    expect(encoded).not.toMatch(/[ "&?#:₪א-ת]/);
    expect(decodeURIComponent(encoded)).toBe(text);
    expect(new URL(link).searchParams.get("text")).toBe(text);
  });
});

describe("summary message to every participant", () => {
  const base = { eventName: 'סופ"ש בצפון', hadPaidTransfers: false, pay: [], receive: [] };

  it("a unit that pays: its share, what it paid, and whom to pay with the phone", () => {
    expect(
      summaryMessage({
        ...base,
        shareShekels: 1450,
        paidShekels: 300,
        pay: [{ toName: "משפחת מזרחי", shekels: 1150, toPhone: "0501234567" }],
      }),
    ).toBe(
      "היי, סיכום ההתחשבנות של 'סופ\"ש בצפון': החלק שלכם יצא 1,450 ₪ (שילמתם 300 ₪). צריך להעביר 1,150 ₪ למשפחת מזרחי (050-1234567).",
    );
  });

  it("paying two units, one without a phone", () => {
    expect(
      summaryMessage({
        ...base,
        shareShekels: 500,
        paidShekels: 0,
        pay: [
          { toName: "משפחת לוי", shekels: 300, toPhone: "0521111111" },
          { toName: "דני", shekels: 200, toPhone: null },
        ],
      }),
    ).toBe(
      "היי, סיכום ההתחשבנות של 'סופ\"ש בצפון': החלק שלכם יצא 500 ₪ (שילמתם 0 ₪). צריך להעביר 300 ₪ למשפחת לוי (052-1111111) ו-200 ₪ לדני.",
    );
  });

  it("a unit that is owed: the total and who pays how much", () => {
    expect(
      summaryMessage({
        ...base,
        shareShekels: 300,
        paidShekels: 700,
        receive: [
          { fromName: "משפחת כהן", shekels: 250 },
          { fromName: "דני", shekels: 150 },
        ],
      }),
    ).toBe(
      "היי, סיכום ההתחשבנות של 'סופ\"ש בצפון': החלק שלכם יצא 300 ₪ (שילמתם 700 ₪). מגיע לכם 400 ₪: 250 ₪ ממשפחת כהן ו-150 ₪ מדני.",
    );
    expect(summaryMessage({ ...base, shareShekels: 300, paidShekels: 400, receive: [{ fromName: "דני", shekels: 100 }] })).toBe(
      "היי, סיכום ההתחשבנות של 'סופ\"ש בצפון': החלק שלכם יצא 300 ₪ (שילמתם 400 ₪). מגיע לכם 100 ₪ מדני.",
    );
  });

  it("nothing left: even from the start, or everything already marked paid", () => {
    expect(summaryMessage({ ...base, shareShekels: 300, paidShekels: 300 })).toBe(
      "היי, סיכום ההתחשבנות של 'סופ\"ש בצפון': החלק שלכם יצא 300 ₪ (שילמתם 300 ₪). אין צורך בהעברות.",
    );
    expect(summaryMessage({ ...base, shareShekels: 300, paidShekels: 100, hadPaidTransfers: true })).toBe(
      "היי, סיכום ההתחשבנות של 'סופ\"ש בצפון': החלק שלכם יצא 300 ₪ (שילמתם 100 ₪). כל ההעברות שלכם כבר הוסדרו.",
    );
  });
});

describe("reminder recipients", () => {
  it("every user connected to the paying unit gets a button", () => {
    expect(
      reminderRecipients({
        members: [
          { name: "אמא", phone: "0501111111" },
          { name: "אבא", phone: "0522222222" },
        ],
        paymentPhone: "0501111111",
      }),
    ).toEqual([
      { name: "אמא", phone: "972501111111" },
      { name: "אבא", phone: "972522222222" },
    ]);
  });

  it("a unit without users gets it at the phone the organizer entered", () => {
    expect(reminderRecipients({ members: [], paymentPhone: "0533333333" })).toEqual([
      { name: null, phone: "972533333333" },
    ]);
  });

  it("no phone at all: nobody to send to", () => {
    expect(reminderRecipients({ members: [], paymentPhone: null })).toEqual([]);
    expect(reminderRecipients({ members: [{ name: "x", phone: null }], paymentPhone: null })).toEqual([]);
  });
});

describe("settlement errors in Hebrew", () => {
  it("maps the database errors of mark/unmark/complete", () => {
    expect(settlementErrorMessage({ code: "40001", message: "the settlement changed" })).toBe(settlementMessages.stale);
    expect(settlementErrorMessage({ message: "this transfer belongs to an earlier round" })).toBe(
      settlementMessages.earlierRound,
    );
    expect(settlementErrorMessage({ message: "transfers can be marked only while the event is closed" })).toBe(
      settlementMessages.notClosed,
    );
    expect(settlementErrorMessage({ message: "only the paying unit or an organizer can mark this transfer" })).toBe(
      settlementMessages.notAllowed,
    );
  });
});
