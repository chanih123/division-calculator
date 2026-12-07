// User-facing expense messages, in Hebrew.
// On screen a payment unit is called "משתמש" (never "יחידה"), in the masculine.

/** 1,000,000 ₪, the database limit (amount <= 100,000,000 agorot). */
export const MAX_AMOUNT_AGOROT = 100_000_000;
export const MAX_DESCRIPTION_LENGTH = 200;
/** Before compression. After compression a photo is a few hundred KB. */
export const MAX_RECEIPT_FILE_BYTES = 25 * 1024 * 1024;

export const expenseMessages = {
  amountRequired: "נא למלא סכום",
  amountInvalid: "נא לכתוב סכום במספרים, למשל 160 או 45.90",
  amountNotPositive: "הסכום חייב להיות גדול מ-0",
  amountTooManyDecimals: "אפשר עד 2 ספרות אחרי הנקודה (אגורות)",
  amountTooLarge: "הסכום גדול מדי (עד 1,000,000 ₪)",
  descriptionTooLong: `התיאור ארוך מדי (עד ${MAX_DESCRIPTION_LENGTH} תווים)`,
  paidByRequired: "נא לבחור מי שילם",
  dateInvalid: "נא לבחור יום תקין",
  participantsRequired: "יש לבחור לפחות משתמש אחד שמשתתף",
  headcountRange: (name: string, max: number) =>
    max === 1 ? `ל${name} יש נפש אחת בלבד` : `מספר הנפשות של ${name} צריך להיות בין 1 ל-${max}`,
  receiptNotImage: "אפשר להעלות רק תמונה (JPG, PNG וכדומה)",
  receiptTooLarge: "התמונה גדולה מדי",
  receiptUnreadable: "לא הצלחנו לקרוא את התמונה. אפשר לנסות תמונה אחרת",
  receiptUploadFailed: "העלאת התמונה נכשלה. אפשר לנסות שוב, או לשמור בלי תמונה",

  eventNotOpen: "האירוע סגור, אי אפשר להוסיף, לערוך או למחוק הוצאות",
  notFound: "ההוצאה לא נמצאה. ייתכן שנמחקה",
  headcountExceeds: "מספר הנפשות להוצאה גבוה ממספר הנפשות של המשתמש. כדאי לרענן את הדף ולנסות שוב",
  unitGone: "אחד המשתמשים שנבחרו כבר לא באירוע. כדאי לרענן את הדף ולנסות שוב",
  balancesUnavailable: "לא הצלחנו לחשב את היתרות כרגע. נסי לרענן את הדף",
} as const;
