// All user-facing auth messages, in Hebrew.

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_NAME_LENGTH = 60;

export const messages = {
  nameRequired: "נא למלא שם",
  nameTooLong: `השם ארוך מדי (עד ${MAX_NAME_LENGTH} תווים)`,
  phoneRequired: "נא למלא מספר טלפון",
  phoneInvalid: "מספר הטלפון לא תקין. אפשר לכתוב למשל 050-1234567",
  passwordRequired: "נא למלא סיסמה",
  passwordTooShort: `הסיסמה קצרה מדי, נדרשים לפחות ${MIN_PASSWORD_LENGTH} תווים`,
  passwordMismatch: "הסיסמאות לא תואמות",
  phoneTaken: "מספר הטלפון כבר רשום. אפשר להיכנס במקום",
  badCredentials: "מספר הטלפון או הסיסמה שגויים",
  tooManyAttempts: "יותר מדי ניסיונות. נסי שוב בעוד כמה דקות",
  generic: "משהו השתבש, נסי שוב בעוד רגע",
  forgotPassword: "שכחת סיסמה? פני למנהלת האתר לאיפוס",
} as const;
