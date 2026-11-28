export type Lang = "BM" | "EN";

export type RoleType = "GUEST" | "CANDIDATE" | "INSTRUCTOR" | "ADMIN1" | "SUPERADMIN";

export type PortalTab =
  | "CANDIDATE_PORTAL"
  | "ADMIN1_PORTAL"
  | "INSTRUCTOR_PORTAL"
  | "SUPERADMIN_PORTAL";

export type SubSection = "BOOK_SLOT" | "MY_SCHEDULE" | "PAYMENT";

export type PeriodMode = "DAY" | "WEEK" | "MONTH" | "YEAR";

export type CandidateCategory = "STANDARD" | "PARTNER";

export const PLMR_BANK_INFO = {
  bankName: "CIMB BANK",
  accountNumber: "860 315 3562",
  accountHolder: "PUSAT LATIHAN MEMANDU REMBAU",
  transportDriverPhone: "0196181897",
  lateCancelPenaltyRm: 99,
  cancelNoticeMinDays: 5,
  minLpdMaturityDays: 30,
  motorMaxCandidatesPerSlot: 5,
} as const;

export interface Instructor {
  id: string;
  display_name: string;
  ic_no?: string | null;
  is_female?: boolean | null;
  is_active?: boolean | null;
  rating_avg?: number | null;
  rating_count?: number | null;
  spim_classes?: string[];
  qti_classes?: string[];
  kpp_classes?: string[];
  vocational_classes?: string[];
  working_start_hour?: number;
  working_end_hour?: number;
}

export interface EnrollmentOption {
  id: string;
  candidate_id: string;
  total_package_price_rm: number | null;
}

export interface BookingRow {
  id: string;
  enrollment_id: string;
  candidate_id: string;
  instructor_id: string | null;
  booking_kind: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  duration_hours: number;
  status: string | null;
}

export interface CancellationRequestItem {
  id: string;
  bookingId: string;
  candidateId: string;
  bookingDate: string;
  daysBefore: number;
  mode: "AUTO_CANCEL_5D" | "MC_PENDING_ADMIN" | "NO_MC_PENALTY_99";
  mcFileName?: string;
  penaltyRm: number;
  status: "AUTO_CANCELLED" | "PENDING_ADMIN" | "APPROVED_CANCELLED" | "PENALTY_APPLIED";
  createdAt: string;
}

export interface CandidateComplaintItem {
  id: string;
  candidateId: string;
  message: string;
  createdAt: string;
}

export interface CandidateReviewItem {
  id: string;
  candidateId: string;
  instructorId: string;
  instructorName: string;
  stars: number;
  comment: string;
  createdAt: string;
}

export const DAY_SLOTS: { hour: number; label: string }[] = [
  { hour: 8, label: "08:00–09:00\n8:00 AM–9:00 AM" },
  { hour: 9, label: "09:00–10:00\n9:00 AM–10:00 AM" },
  { hour: 10, label: "10:00–11:00\n10:00 AM–11:00 AM" },
  { hour: 11, label: "11:00–12:00\n11:00 AM–12:00 PM" },
  { hour: 12, label: "12:00–13:00\n12:00 PM–1:00 PM" },
  { hour: 13, label: "13:00–14:00\n1:00 PM–2:00 PM (Rehat)" },
  { hour: 14, label: "14:00–15:00\n2:00 PM–3:00 PM" },
  { hour: 15, label: "15:00–16:00\n3:00 PM–4:00 PM" },
  { hour: 16, label: "16:00–17:00\n4:00 PM–5:00 PM" },
];

export const ALLOWED_DURATIONS = [1, 2, 3, 4] as const;
export type AllowedDuration = (typeof ALLOWED_DURATIONS)[number];

export function sanitizeDuration(val: number): AllowedDuration {
  if (val === 1 || val === 2 || val === 3 || val === 4) return val;
  return 2;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function parseStartHour(timeStr: string): number {
  const parts = (timeStr || "").split(":");
  const h = Number(parts[0]);
  return Number.isFinite(h) ? h : 8;
}

export function sortByRatingThenName(list: Instructor[]): Instructor[] {
  return [...list].sort((a, b) => {
    const numA = Number(a.rating_avg);
    const numB = Number(b.rating_avg);
    const ra = Number.isFinite(numA) ? numA : 0;
    const rb = Number.isFinite(numB) ? numB : 0;
    if (rb !== ra) return rb - ra;

    const nameA = (a.display_name || "").trim().toUpperCase();
    const nameB = (b.display_name || "").trim().toUpperCase();
    return nameA.localeCompare(nameB, "en", { sensitivity: "base" });
  });
}

export function getAllowedTabs(role: RoleType): PortalTab[] {
  if (role === "CANDIDATE") return ["CANDIDATE_PORTAL"];
  if (role === "INSTRUCTOR") return ["INSTRUCTOR_PORTAL"];
  if (role === "ADMIN1") return ["CANDIDATE_PORTAL", "ADMIN1_PORTAL"];
  if (role === "SUPERADMIN") {
    return ["CANDIDATE_PORTAL", "ADMIN1_PORTAL", "INSTRUCTOR_PORTAL", "SUPERADMIN_PORTAL"];
  }
  return [];
}

export function getMondayOfDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getSundayOfDate(dateStr: string): string {
  const mon = new Date(`${getMondayOfDate(dateStr)}T00:00:00`);
  if (Number.isNaN(mon.getTime())) return dateStr;
  mon.setDate(mon.getDate() + 6);
  return `${mon.getFullYear()}-${pad2(mon.getMonth() + 1)}-${pad2(mon.getDate())}`;
}