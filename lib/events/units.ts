/** Digits only -> "050-1234567" for display. Other shapes are returned unchanged. */
export function formatPhone(phone: string): string {
  const m = /^(0\d{1,2})(\d{7})$/.exec(phone);
  return m ? `${m[1]}-${m[2]}` : phone;
}

export function totalHeadcount(units: { headcount: number }[]): number {
  return units.reduce((sum, u) => sum + u.headcount, 0);
}
