// User-facing event messages, in Hebrew.
// On screen a payment unit is called "משתמש" (never "יחידה").

export const MAX_EVENT_NAME_LENGTH = 100;
export const MAX_UNIT_NAME_LENGTH = 60;
export const MIN_HEADCOUNT = 1;
export const MAX_HEADCOUNT = 100;

export const eventMessages = {
  eventNameRequired: "נא למלא שם לאירוע",
  eventNameTooLong: `שם האירוע ארוך מדי (עד ${MAX_EVENT_NAME_LENGTH} תווים)`,
  unitNameRequired: "נא למלא שם",
  unitNameTooLong: `השם ארוך מדי (עד ${MAX_UNIT_NAME_LENGTH} תווים)`,
  headcountInvalid: `מספר הנפשות צריך להיות מספר שלם בין ${MIN_HEADCOUNT} ל-${MAX_HEADCOUNT}`,
  splitMethodInvalid: "שיטת החלוקה לא תקינה",
  phoneInvalid: "מספר הטלפון לא תקין. אפשר לכתוב למשל 050-1234567",

  unitNameTaken: "כבר יש משתמש בשם הזה באירוע. נא לבחור שם אחר",
  invalidInvite: "הקישור לא תקין או שהוחלף. כדאי לבקש קישור חדש",
  alreadyMember: "כבר יש לך משתמש באירוע הזה",
  unitFull: "כל הנפשות של המשתמש הזה כבר מחוברות, אי אפשר להצטרף אליו. אפשר לבחור משתמש אחר או להוסיף חדש",
  inviteLinkNotFound: "לא מצאתי קישור הזמנה בטקסט. נא להדביק את הקישור המלא",
  inviteClosed: "האירוע כבר לא פתוח, אי אפשר להוסיף משתמש חדש",
  eventLocked: "האירוע סגור, אי אפשר לשנות את זה",
  unitHasUsers: "אי אפשר למחוק משתמש שיש אליו אנשים מחוברים. קודם יש להסיר אותם",
  unitHasExpenses: "אי אפשר למחוק משתמש שיש לו הוצאות",
  notAllowed: "אין לך הרשאה לפעולה הזו",
  lastOrganizer: "באירוע חייב להישאר לפחות מארגן אחד",
  generic: "משהו השתבש, נסי שוב בעוד רגע",
} as const;

export const statusLabels = {
  open: "פתוח",
  closed: "סגור",
  completed: "הושלם",
} as const;

export const splitMethodLabels = {
  byHeadcount: "לפי נפשות",
  equalPerUnit: "שווה לכל משתמש",
} as const;
