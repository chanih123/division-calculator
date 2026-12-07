// Rows as they come from the database (snake_case, as in the migrations).

export interface UnitRow {
  id: string;
  name: string;
  headcount: number;
}

export interface ExpenseRow {
  id: string;
  amount: number;
  paid_by_unit_id: string;
  description: string | null;
  /** "YYYY-MM-DD" */
  expense_date: string;
  receipt_path: string | null;
  created_by: string;
  created_at: string;
}

export interface ParticipantRow {
  expense_id: string;
  unit_id: string;
  /** null = the unit's full headcount. */
  headcount_override: number | null;
}

export interface TransferRow {
  from_unit_id: string;
  to_unit_id: string;
  amount: number;
}

/** A marked transfer with the columns the settlement report needs. */
export interface MarkedTransferRow extends TransferRow {
  id: string;
  created_by: string;
  created_at: string;
}
