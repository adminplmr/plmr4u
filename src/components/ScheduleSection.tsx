"use client";
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  BookingRow,
  CandidateCategory,
  CandidateComplaintItem,
  CandidateReviewItem,
  EnrollmentOption,
  Instructor,
  Lang,
  RoleType,
} from "@/lib/plmr4u-types";
import {
  INITIAL_INSTRUCTORS,
  InstructorRecord,
  sortInstructorsByRatingDescThenNameAsc,
} from "@/lib/plmr4u-instructors";
export interface RegisteredCandidateSyncData {
  id?: string;
  candidateId?: string;
  enrollmentId?: string;
  fullName?: string;
  phone?: string;
  emergencyPhone?: string;
  licenseClasses?: string[];
  licenseClass?: string;
  secondaryLicenseClass?: string;
  lLicenseStart?: string;
  lLicenseEnd?: string;
  lLicenseStartByClass?: Record<string, string>;
  lLicenseEndByClass?: Record<string, string>;
  hasTransport?: boolean;
  kpp03ApprovedByStaff?: boolean;
  kpp03ApprovalRequested?: boolean;
}
interface ScheduleSectionProps {
  lang: Lang;
  role: RoleType;
  candidateCategory: CandidateCategory;
  mode: "BOOKING" | "INSTRUCTOR_VIEW";
  instructors: Instructor[];
  enrollments: EnrollmentOption[];
  bookings: BookingRow[];
  loading: boolean;
  loggedInInstructorId: string | null;
  enrollmentId: string;
  setEnrollmentId: (val: string) => void;
  candidateId: string;
  setCandidateId: (val: string) => void;
  registeredCandidate?: RegisteredCandidateSyncData | null;
  onBookingCreated: () => void;
  onUpdateInstructorRating?: (instructorId: string, starsGiven: number) => void;
  onAddReviewToSuperadmin?: (item: Omit<CandidateReviewItem, "id" | "createdAt">) => void;
  onAddComplaintToSuperadmin?: (
    item: Omit<CandidateComplaintItem, "id" | "createdAt">
  ) => void;
}
type InstructorPeriodScope = "DATE" | "WEEK" | "MONTH" | "YEAR";
type PortalLoginCategory = "CALON_PLMR" | "RAKAN_NIAGA" | "PENGAJAR" | "STAF";
interface ScheduleBlockRule {
  id: string;
  date: string;
  instructorId: string;
  startHour: number;
  endHour: number;
  reason: string;
  note?: string;
}
interface OpenSpecialSlot {
  id: string;
  date: string;
  instructorId: string;
  licenseClass: string;
  trainingKind: string;
  startHour: number;
  endHour: number;
  maxCapacity: number; // hingga 20 calon
  note?: string;
}
interface TimeSlotItem {
  start: string;
  end: string;
  hourNum: number;
  labelBm: string;
  labelEn: string;
  subBm: string;
  subEn: string;
  isBreak: boolean;
  isOt: boolean;
}
interface CandidateProfileRecord {
  id: string;
  fullName: string;
  phone: string;
  emergencyPhone: string;
  enrolledClasses: string[];
  licenseClass: string;
  lLicenseStart: string;
  lLicenseEnd: string;
  lLicenseDatesByClass: Record<string, { start: string; end: string }>;
  hasTransport: boolean;
  kpp03ApprovedByStaff: boolean;
  kpp03ApprovalRequested: boolean;
}
interface BookingCandidateMeta {
  fullName: string;
  phone: string;
  emergencyPhone?: string;
  licenseClass: string;
  hasTransport: boolean;
  candidateKey: string;
}
interface LastBookedReminderContext {
  bookingId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  instructorName: string;
  candidateName: string;
  candidatePhone: string;
  kind: string;
  isTransport: boolean;
}
interface McSubmissionRecord {
  id: string;
  bookingId: string;
  submittedAt: string;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  note: string;
}
interface PersistedScheduleState {
  localBookings: BookingRow[];
  bookingMetaById: Record<string, BookingCandidateMeta>;
  candidateProfiles: Record<string, CandidateProfileRecord>;
  cancelledBookingIds: string[];
  pendingMcBookingIds: Record<string, boolean>;
  mcDocsByBookingId: Record<string, string>;
  mcNotesByBookingId: Record<string, string>;
  mcSubmissionsByBookingId: Record<string, McSubmissionRecord[]>;
  transportBookingIds: Record<string, boolean>;
  transportContactName: string;
  transportContactPhone: string;
  blockRules: ScheduleBlockRule[];
  openSpecialSlots: OpenSpecialSlot[];
  customBlockReasons: string[];
  removedInstructorIds: string[];
  addedInstructorRecords: InstructorRecord[];
}
interface ClassHourQuota {
  totalHours: number;
  kpp02Hours: number;
  kpp03Hours: number;
}
const CLASS_HOUR_QUOTAS: Record<string, ClassHourQuota> = {
  BFULL: { totalHours: 15, kpp02Hours: 10, kpp03Hours: 5 },
  B2: { totalHours: 16, kpp02Hours: 10, kpp03Hours: 6 },
  D: { totalHours: 16, kpp02Hours: 6, kpp03Hours: 10 },
  DA: { totalHours: 16, kpp02Hours: 6, kpp03Hours: 10 },
  LORI: { totalHours: 12, kpp02Hours: 3, kpp03Hours: 9 },
};
const DEFAULT_TRANSPORT_NAME = "En Zamri";
const DEFAULT_TRANSPORT_PHONE = "0196181897";
const STORAGE_KEY = "plmr4u_schedule_sync_v8";
const DEFAULT_BLOCK_REASONS: string[] = [
  "Event Syarikat",
  "MC",
  "Cuti",
  "Slot Sekolah Vela",
  "Ceramah",
  "Ceramah KPP",
  "Ceramah PSV",
  "Ceramah Ehailing",
  "Ceramah GDL",
];
const SPECIAL_CLASSES = ["B2", "BFULL", "LORI", "D", "DA"];
const SPECIAL_KINDS = ["KPP02", "KPP03"];
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function resolveDbUuid(
  rawId: string | null | undefined,
  dbInstructors: Instructor[],
  localRecords: InstructorRecord[]
): string | null {
  if (!rawId) return null;
  if (UUID_REGEX.test(rawId)) return rawId;
  const localRec = localRecords.find((r) => r.id === rawId);
  if (localRec) {
    const matchedByName = dbInstructors.find(
      (d) =>
        String(d.display_name || "").trim().toUpperCase() ===
          localRec.name.trim().toUpperCase() && UUID_REGEX.test(d.id)
    );
    if (matchedByName) return matchedByName.id;
  }
  return null;
}
const TRAINING_KINDS = [
  { value: "KPP02", labelBm: "KPP02 (Litar)", labelEn: "KPP02 (Circuit)" },
  { value: "KPP03", labelBm: "KPP03 (Jalan Raya)", labelEn: "KPP03 (Road)" },
  { value: "QTI", labelBm: "QTI (Pra-Ujian)", labelEn: "QTI (Pre-Test)" },
  { value: "TAMBAH JAM", labelBm: "TAMBAH JAM", labelEn: "ADD HOURS" },
  { value: "REFRESHMENT", labelBm: "REFRESHMENT", labelEn: "REFRESHMENT" },
];
const LICENSE_CLASSES = [
  "B2",
  "BFULL",
  "D",
  "DA",
  "LORI",
  "B",
  "E",
  "GDL",
  "PSV",
  "EHAILING",
];
const ALL_SLOTS: TimeSlotItem[] = [
  {
    start: "08:00",
    end: "09:00",
    hourNum: 8,
    labelBm: "08:00-09:00",
    labelEn: "08:00-09:00",
    subBm: "8:00 PG-9:00 PG",
    subEn: "8:00 AM-9:00 AM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "09:00",
    end: "10:00",
    hourNum: 9,
    labelBm: "09:00-10:00",
    labelEn: "09:00-10:00",
    subBm: "9:00 PG-10:00 PG",
    subEn: "9:00 AM-10:00 AM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "10:00",
    end: "11:00",
    hourNum: 10,
    labelBm: "10:00-11:00",
    labelEn: "10:00-11:00",
    subBm: "10:00 PG-11:00 PG",
    subEn: "10:00 AM-11:00 AM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "11:00",
    end: "12:00",
    hourNum: 11,
    labelBm: "11:00-12:00",
    labelEn: "11:00-12:00",
    subBm: "11:00 PG-12:00 TGH",
    subEn: "11:00 AM-12:00 PM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "12:00",
    end: "13:00",
    hourNum: 12,
    labelBm: "12:00-13:00",
    labelEn: "12:00-13:00",
    subBm: "12:00 TGH-1:00 PTG",
    subEn: "12:00 PM-1:00 PM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "13:00",
    end: "14:00",
    hourNum: 13,
    labelBm: "13:00-14:00",
    labelEn: "13:00-14:00",
    subBm: "1:00 PTG-2:00 PTG (Rehat)",
    subEn: "1:00 PM-2:00 PM (Break)",
    isBreak: true,
    isOt: false,
  },
  {
    start: "14:00",
    end: "15:00",
    hourNum: 14,
    labelBm: "14:00-15:00",
    labelEn: "14:00-15:00",
    subBm: "2:00 PTG-3:00 PTG",
    subEn: "2:00 PM-3:00 PM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "15:00",
    end: "16:00",
    hourNum: 15,
    labelBm: "15:00-16:00",
    labelEn: "15:00-16:00",
    subBm: "3:00 PTG-4:00 PTG",
    subEn: "3:00 PM-4:00 PM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "16:00",
    end: "17:00",
    hourNum: 16,
    labelBm: "16:00-17:00",
    labelEn: "16:00-17:00",
    subBm: "4:00 PTG-5:00 PTG",
    subEn: "4:00 PM-5:00 PM",
    isBreak: false,
    isOt: false,
  },
  {
    start: "17:00",
    end: "18:00",
    hourNum: 17,
    labelBm: "17:00-18:00",
    labelEn: "17:00-18:00",
    subBm: "5:00 PTG-6:00 PTG (OT)",
    subEn: "5:00 PM-6:00 PM (OT)",
    isBreak: false,
    isOt: true,
  },
  {
    start: "18:00",
    end: "19:00",
    hourNum: 18,
    labelBm: "18:00-19:00",
    labelEn: "18:00-19:00",
    subBm: "6:00 PTG-7:00 PTG (OT)",
    subEn: "6:00 PM-7:00 PM (OT)",
    isBreak: false,
    isOt: true,
  },
];
const HOUR_OPTIONS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
function formatHourLabel(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}
function parseCsvTags(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}
function normalizeClassCode(raw?: string | null): string {
  if (!raw) return "";
  const clean = String(raw).trim().toUpperCase().replace(/\s+/g, "");
  if (clean.includes("FULL")) return "BFULL";
  return clean;
}
function formatDateLocal(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function getTodayIso(): string {
  return formatDateLocal(new Date());
}
function parseIsoDate(iso: string): Date {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
}
function addDaysIso(baseIso: string, daysToAdd: number): string {
  const dt = parseIsoDate(baseIso);
  dt.setDate(dt.getDate() + daysToAdd);
  return formatDateLocal(dt);
}
function daysUntilBookingDate(bookingDateIso: string): number {
  const todayStr = getTodayIso();
  const todayMs = parseIsoDate(todayStr).getTime();
  const targetMs = parseIsoDate(bookingDateIso).getTime();
  return Math.floor((targetMs - todayMs) / (1000 * 60 * 60 * 24));
}
function getScopeRange(
  anchorIso: string,
  scope: InstructorPeriodScope
): { startIso: string; endIso: string } {
  if (scope === "DATE") {
    return { startIso: anchorIso, endIso: anchorIso };
  }
  const base = parseIsoDate(anchorIso);
  if (scope === "WEEK") {
    const dayOfWeek = base.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + diffToMonday
    );
    const sunday = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + 6
    );
    return { startIso: formatDateLocal(monday), endIso: formatDateLocal(sunday) };
  }
  if (scope === "MONTH") {
    const firstDay = new Date(base.getFullYear(), base.getMonth(), 1);
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    return { startIso: formatDateLocal(firstDay), endIso: formatDateLocal(lastDay) };
  }
  const firstOfYear = new Date(base.getFullYear(), 0, 1);
  const lastOfYear = new Date(base.getFullYear(), 11, 31);
  return { startIso: formatDateLocal(firstOfYear), endIso: formatDateLocal(lastOfYear) };
}
function getDatesInRange(startIso: string, daysCount: number): string[] {
  const arr: string[] = [];
  for (let i = 0; i < daysCount; i++) {
    arr.push(addDaysIso(startIso, i));
  }
  return arr;
}
function normalizePhoneForWa(phoneRaw: string, fallback = "60196181897"): string {
  const cleaned = phoneRaw.replace(/[^0-9]/g, "");
  if (!cleaned) return fallback;
  return cleaned.startsWith("0") ? `6${cleaned}` : cleaned;
}
function formatWhatsAppUrl(phoneRaw: string, message: string): string {
  const normalized = normalizePhoneForWa(phoneRaw);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
function deduplicateInstructorsByName(list: InstructorRecord[]): InstructorRecord[] {
  const map = new Map<string, InstructorRecord>();
  for (const rec of list) {
    const normName = rec.name.trim().toUpperCase();
    const existing = map.get(normName);
    if (!existing) {
      map.set(normName, rec);
    } else if ((rec.rating || 0) > (existing.rating || 0)) {
      map.set(normName, { ...existing, rating: rec.rating });
    }
  }
  return Array.from(map.values());
}
function getQuotaForClass(rawClass: string): ClassHourQuota {
  const clean = normalizeClassCode(rawClass);
  if (CLASS_HOUR_QUOTAS[clean]) return CLASS_HOUR_QUOTAS[clean];
  if (clean.includes("FULL")) return CLASS_HOUR_QUOTAS.BFULL;
  if (clean.includes("B2")) return CLASS_HOUR_QUOTAS.B2;
  if (clean.includes("LORI")) return CLASS_HOUR_QUOTAS.LORI;
  if (clean.includes("DA")) return CLASS_HOUR_QUOTAS.DA;
  return CLASS_HOUR_QUOTAS.D;
}
function getLLicenseAlertStatus(
  endDateIso: string,
  classLabel: string,
  isBm: boolean
): {
  level: "EXPIRED" | "EXPIRING_SOON" | "VALID" | "MISSING";
  text: string;
} {
  const prefix = classLabel ? `[${classLabel}] ` : "";
  if (!endDateIso) {
    return {
      level: "MISSING",
      text: isBm
        ? `${prefix}Tarikh tamat Lesen L belum diisi - sila masukkan tarikh awal & akhir Lesen L.`
        : `${prefix}L-License expiry date not set - please enter L-License start & expiry dates.`,
    };
  }
  const todayIso = getTodayIso();
  const daysLeft = daysUntilBookingDate(endDateIso);
  if (endDateIso < todayIso || daysLeft < 0) {
    return {
      level: "EXPIRED",
      text: isBm
        ? `${prefix}Amaran Lesen L tamat tempoh (${endDateIso})! Pembaharuan Lesen L diperlukan segera sebelum meneruskan latihan.`
        : `${prefix}L-License expired (${endDateIso})! Renewal is required before continuing training.`,
    };
  }
  if (daysLeft <= 14) {
    return {
      level: "EXPIRING_SOON",
      text: isBm
        ? `${prefix}Peringatan Lesen L hampir tamat (${endDateIso} - ${daysLeft} hari lagi). Sila rancang pembaharuan Lesen L.`
        : `${prefix}L-License expiring soon (${endDateIso} - ${daysLeft} days left). Plan renewal soon.`,
    };
  }
  return {
    level: "VALID",
    text: isBm
      ? `${prefix}Lesen L aktif sehingga ${endDateIso} (${daysLeft} hari lagi).`
      : `${prefix}L-License active until ${endDateIso} (${daysLeft} days left).`,
  };
}
interface InstructorScheduleReadOnlyProps {
  isBm: boolean;
  selectedDate: string;
  period: InstructorPeriodScope;
  selectedInstructorId: string;
  instructors: InstructorRecord[];
  bookings: BookingRow[];
  blockRules: ScheduleBlockRule[];
  openSpecialSlots: OpenSpecialSlot[];
  resolveInstructorDisplay: (rawInstructorId: string | null | undefined) => string;
  matchesInstructorId: (
    rowInstructorId: string | null | undefined,
    targetInst: InstructorRecord
  ) => boolean;
  resolveCandidateMeta: (booking: BookingRow) => BookingCandidateMeta;
  transportContactName: string;
}
function InstructorScheduleReadOnly({
  isBm,
  selectedDate,
  period,
  selectedInstructorId,
  instructors,
  bookings,
  blockRules,
  openSpecialSlots,
  resolveInstructorDisplay,
  matchesInstructorId,
  resolveCandidateMeta,
  transportContactName,
}: InstructorScheduleReadOnlyProps) {
  const targetInstructors = useMemo(() => {
    if (!selectedInstructorId) return instructors;
    const exactMatch = instructors.filter((inst) => inst.id === selectedInstructorId);
    if (exactMatch.length > 0) return exactMatch;
    const cleanQuery = selectedInstructorId.trim().toLowerCase();
    const matchedByIcOrName = instructors.filter(
      (inst) =>
        (inst.ic && inst.ic.trim().toLowerCase() === cleanQuery) ||
        inst.name.trim().toLowerCase().includes(cleanQuery)
    );
    return matchedByIcOrName.length > 0 ? matchedByIcOrName : instructors;
  }, [instructors, selectedInstructorId]);
  const { startIso, endIso } = useMemo(
    () => getScopeRange(selectedDate, period),
    [selectedDate, period]
  );
  const weekDates = useMemo(() => {
    if (period !== "WEEK") return [];
    return getDatesInRange(startIso, 7);
  }, [period, startIso]);
  const monthDates = useMemo(() => {
    if (period !== "MONTH") return [];
    const startDt = parseIsoDate(startIso);
    const endDt = parseIsoDate(endIso);
    const totalDays =
      Math.floor((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return getDatesInRange(startIso, Math.max(1, totalDays));
  }, [period, startIso, endIso]);
  const periodTitle = useMemo(() => {
    if (period === "DATE") {
      return isBm ? `Tarikh: ${selectedDate}` : `Date: ${selectedDate}`;
    }
    if (period === "WEEK") {
      return isBm
        ? `Minggu: ${startIso} hingga ${endIso}`
        : `Week: ${startIso} to ${endIso}`;
    }
    if (period === "MONTH") {
      return isBm
        ? `Bulan: ${startIso} hingga ${endIso}`
        : `Month: ${startIso} to ${endIso}`;
    }
    return isBm
      ? `Tahun: ${startIso} hingga ${endIso}`
      : `Year: ${startIso} to ${endIso}`;
  }, [period, selectedDate, startIso, endIso, isBm]);
  function getBookingsForSlot(
    inst: InstructorRecord,
    dateStr: string,
    slot: TimeSlotItem
  ): BookingRow[] {
    return bookings.filter((b) => {
      if (b.status === "CANCELLED") return false;
      if (b.booking_date !== dateStr) return false;
      if (!matchesInstructorId(b.instructor_id, inst)) return false;
      const startH = Number(b.start_time.slice(0, 2));
      const endH = Number(b.end_time.slice(0, 2));
      if (!Number.isNaN(startH) && !Number.isNaN(endH) && endH > startH) {
        return slot.hourNum >= startH && slot.hourNum < endH;
      }
      return b.start_time.slice(0, 5) === slot.start;
    });
  }
  function getBlockForHour(
    inst: InstructorRecord,
    dateStr: string,
    hourNum: number
  ): ScheduleBlockRule | null {
    const specific = blockRules.find(
      (r) =>
        r.date === dateStr &&
        r.instructorId === inst.id &&
        hourNum >= r.startHour &&
        hourNum < r.endHour
    );
    if (specific) return specific;
    return (
      blockRules.find(
        (r) =>
          r.date === dateStr &&
          r.instructorId === "" &&
          hourNum >= r.startHour &&
          hourNum < r.endHour
      ) || null
    );
  }
  function getOpenSlotForHour(
    inst: InstructorRecord,
    dateStr: string,
    hourNum: number
  ): OpenSpecialSlot | null {
    return (
      openSpecialSlots.find(
        (s) =>
          s.date === dateStr &&
          s.instructorId === inst.id &&
          hourNum >= s.startHour &&
          hourNum < s.endHour
      ) || null
    );
  }
  function renderReadOnlyDayGrid(inst: InstructorRecord, dateStr: string) {
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
        {ALL_SLOTS.map((slot) => {
          const slotLabel = isBm ? slot.labelBm : slot.labelEn;
          const slotSub = isBm ? slot.subBm : slot.subEn;
          const slotBookings = getBookingsForSlot(inst, dateStr, slot);
          const blockRule = getBlockForHour(inst, dateStr, slot.hourNum);
          const openSlot = getOpenSlotForHour(inst, dateStr, slot.hourNum);
          if (slot.isBreak) {
            return (
              <div
                key={slot.start}
                className="select-none rounded-xl border border-rose-200 bg-rose-50 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-rose-900">
                  {slotLabel}
                </div>
                <div className="text-xs text-rose-700">{slotSub}</div>
                <div className="mt-1 text-xs font-bold text-rose-700">
                  {isBm ? "Waktu rehat" : "Break time"}
                </div>
              </div>
            );
          }
          if (blockRule) {
            return (
              <div
                key={slot.start}
                className="select-none rounded-xl border border-rose-300 bg-rose-100 p-3 text-center text-rose-950"
              >
                <div className="text-xs font-extrabold">{slotLabel}</div>
                <div className="text-xs opacity-85">{slotSub}</div>
                <div className="mt-1 inline-block rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                  {isBm
                    ? `Disekat: ${blockRule.reason}`
                    : `Blocked: ${blockRule.reason}`}
                </div>
                {blockRule.note && (
                  <div className="mt-0.5 text-[10px] font-semibold text-rose-900">
                    {blockRule.note}
                  </div>
                )}
              </div>
            );
          }
          if (slotBookings.length > 0) {
            const firstBooking = slotBookings[0];
            const firstMeta = resolveCandidateMeta(firstBooking);
            return (
              <div
                key={slot.start}
                className={`select-none rounded-xl border p-3 text-center ${
                  firstMeta.hasTransport
                    ? "border-yellow-400 bg-yellow-100 text-yellow-950"
                    : "border-indigo-200 bg-indigo-50 text-indigo-950"
                }`}
              >
                <div className="text-xs font-extrabold">{slotLabel}</div>
                <div className="text-xs opacity-80">{slotSub}</div>
                <div className="mt-1 inline-block rounded bg-indigo-700 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                  {openSlot
                    ? `${slotBookings.length}/${openSlot.maxCapacity} ${
                        isBm ? "Calon" : "Candidates"
                      }`
                    : isBm
                    ? "Kelas Dijadualkan"
                    : "Scheduled Class"}
                </div>
                <div className="mt-1 truncate text-[11px] font-extrabold">
                  {firstMeta.fullName}
                </div>
                <div className="text-[10px] font-semibold opacity-90">
                  {firstBooking.booking_kind}
                </div>
                {firstMeta.hasTransport && (
                  <div className="mt-0.5 inline-block rounded bg-yellow-300 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-yellow-950">
                    Transport ({transportContactName})
                  </div>
                )}
              </div>
            );
          }
          const inShift =
            openSlot !== null ||
            (slot.isOt
              ? Boolean(inst.otEnabledByAdmin)
              : slot.hourNum >= inst.startHour && slot.hourNum < inst.endHour);
          return (
            <div
              key={slot.start}
              className={`select-none rounded-xl border p-3 text-center ${
                inShift
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                  : "border-slate-200 bg-slate-100 text-slate-500 opacity-75"
              }`}
            >
              <div className="text-xs font-extrabold">{slotLabel}</div>
              <div className="text-xs opacity-80">{slotSub}</div>
              <div className="mt-1 text-xs font-bold">
                {openSlot
                  ? `${openSlot.licenseClass} ${openSlot.trainingKind} (0/${openSlot.maxCapacity})`
                  : inShift
                  ? isBm
                    ? "Kosong (Read-Only)"
                    : "Open (Read-Only)"
                  : isBm
                  ? "Di luar waktu kerja"
                  : "Off shift"}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  if (targetInstructors.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-600">
        {isBm
          ? "Tiada rekod pengajar ditemui untuk paparan jadual."
          : "No instructor records found for schedule view."}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
        <div className="font-bold text-slate-800">
          {periodTitle} •{" "}
          <span className="font-extrabold text-indigo-800">
            {isBm ? "MOD SEMAKAN SAHAJA (READ-ONLY)" : "READ-ONLY VIEW MODE"}
          </span>
        </div>
        <div className="text-[11px] font-semibold text-slate-600">
          {isBm
            ? "Tempahan & perubahan slot diuruskan oleh Staf / Calon."
            : "Bookings and slot edits are managed by Staff / Candidates."}
        </div>
      </div>
      {targetInstructors.map((inst) => {
        const periodBookings = bookings
          .filter(
            (b) =>
              b.status !== "CANCELLED" &&
              b.booking_date >= startIso &&
              b.booking_date <= endIso &&
              matchesInstructorId(b.instructor_id, inst)
          )
          .sort((a, b) =>
            `${a.booking_date} ${a.start_time}`.localeCompare(
              `${b.booking_date} ${b.start_time}`
            )
          );
        const totalHoursInPeriod = periodBookings.reduce(
          (sum, row) => sum + Number(row.duration_hours || 1),
          0
        );
        return (
          <div
            key={inst.id}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold uppercase text-slate-900">
                  {resolveInstructorDisplay(inst.id) || inst.name}
                </h3>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                  ★ {inst.rating.toFixed(1)}/5.0
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                  {isBm
                    ? `${periodBookings.length} sesi • ${totalHoursInPeriod} jam`
                    : `${periodBookings.length} sessions • ${totalHoursInPeriod} hrs`}
                </span>
              </div>
              <span className="text-xs font-bold text-slate-500">
                {periodTitle}
              </span>
            </div>
            {period === "DATE" && renderReadOnlyDayGrid(inst, selectedDate)}
            {period === "WEEK" && (
              <div className="space-y-4">
                {weekDates.map((dayStr) => {
                  const dayCount = periodBookings.filter(
                    (b) => b.booking_date === dayStr
                  ).length;
                  return (
                    <div
                      key={dayStr}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-slate-900">
                        <span>{dayStr}</span>
                        <span className="text-slate-600">
                          {dayCount > 0
                            ? isBm
                              ? `${dayCount} tempahan`
                              : `${dayCount} bookings`
                            : isBm
                            ? "Tiada tempahan"
                            : "No bookings"}
                        </span>
                      </div>
                      {renderReadOnlyDayGrid(inst, dayStr)}
                    </div>
                  );
                })}
              </div>
            )}
            {period === "MONTH" && (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {isBm
                    ? `Ringkasan jadual bulanan (${startIso} hingga ${endIso}): ${periodBookings.length} sesi dijadualkan (${totalHoursInPeriod} jam).`
                    : `Monthly schedule summary (${startIso} to ${endIso}): ${periodBookings.length} scheduled sessions (${totalHoursInPeriod} hours).`}
                </div>
                {periodBookings.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "TARIKH" : "DATE"}
                          </th>
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "MASA" : "TIME"}
                          </th>
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "CALON" : "CANDIDATE"}
                          </th>
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "JENIS LATIHAN" : "TRAINING TYPE"}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {periodBookings.map((b) => {
                          const meta = resolveCandidateMeta(b);
                          return (
                            <tr
                              key={b.id}
                              className="border-b border-slate-100 last:border-b-0"
                            >
                              <td className="py-2 px-3 font-mono font-semibold">
                                {b.booking_date}
                              </td>
                              <td className="py-2 px-3 font-mono">
                                {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} (
                                {b.duration_hours}
                                {isBm ? "j" : "h"})
                              </td>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {meta.fullName}
                              </td>
                              <td className="py-2 px-3">{b.booking_kind}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <details className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <summary className="cursor-pointer text-xs font-extrabold text-slate-800">
                    {isBm
                      ? `Papar grid slot harian sepanjang bulan (${monthDates.length} hari)`
                      : `Show daily slot grids across the month (${monthDates.length} days)`}
                  </summary>
                  <div className="mt-3 space-y-3">
                    {monthDates.map((dStr) => (
                      <div
                        key={dStr}
                        className="rounded-lg border border-slate-200 bg-white p-3"
                      >
                        <div className="mb-2 text-xs font-extrabold text-slate-800">
                          {dStr}
                        </div>
                        {renderReadOnlyDayGrid(inst, dStr)}
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}
            {period === "YEAR" && (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {isBm
                    ? `Ringkasan jadual tahunan (${startIso} hingga ${endIso}): ${periodBookings.length} sesi dijadualkan (${totalHoursInPeriod} jam).`
                    : `Yearly schedule summary (${startIso} to ${endIso}): ${periodBookings.length} scheduled sessions (${totalHoursInPeriod} hours).`}
                </div>
                {periodBookings.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isBm
                      ? "Tiada tempahan direkodkan pada tahun yang dipilih."
                      : "No bookings recorded for the selected year."}
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "TARIKH" : "DATE"}
                          </th>
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "MASA" : "TIME"}
                          </th>
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "CALON" : "CANDIDATE"}
                          </th>
                          <th className="py-2 px-3 font-bold uppercase">
                            {isBm ? "JENIS LATIHAN" : "TRAINING TYPE"}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {periodBookings.map((b) => {
                          const meta = resolveCandidateMeta(b);
                          return (
                            <tr
                              key={b.id}
                              className="border-b border-slate-100 last:border-b-0"
                            >
                              <td className="py-2 px-3 font-mono font-semibold">
                                {b.booking_date}
                              </td>
                              <td className="py-2 px-3 font-mono">
                                {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} (
                                {b.duration_hours}
                                {isBm ? "j" : "h"})
                              </td>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {meta.fullName}
                              </td>
                              <td className="py-2 px-3">{b.booking_kind}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
function loadPersistedScheduleState(): PersistedScheduleState {
  const todayIso = getTodayIso();
  const fallback: PersistedScheduleState = {
    localBookings: [],
    bookingMetaById: {},
    candidateProfiles: {
      "CALON-001": {
        id: "CALON-001",
        fullName: "CALON A (CONTOH)",
        phone: "0123456789",
        emergencyPhone: "0123456000",
        enrolledClasses: ["B2"],
        licenseClass: "B2",
        lLicenseStart: addDaysIso(todayIso, -60),
        lLicenseEnd: addDaysIso(todayIso, 30),
        lLicenseDatesByClass: {
          B2: {
            start: addDaysIso(todayIso, -60),
            end: addDaysIso(todayIso, 30),
          },
        },
        hasTransport: false,
        kpp03ApprovedByStaff: false,
        kpp03ApprovalRequested: false,
      },
      "CALON-002": {
        id: "CALON-002",
        fullName: "CALON B (CONTOH)",
        phone: "0198765432",
        emergencyPhone: "0198765000",
        enrolledClasses: ["B2", "D"],
        licenseClass: "B2",
        lLicenseStart: addDaysIso(todayIso, -90),
        lLicenseEnd: addDaysIso(todayIso, 25),
        lLicenseDatesByClass: {
          B2: {
            start: addDaysIso(todayIso, -90),
            end: addDaysIso(todayIso, 25),
          },
          D: {
            start: addDaysIso(todayIso, -45),
            end: addDaysIso(todayIso, 55),
          },
        },
        hasTransport: true,
        kpp03ApprovedByStaff: false,
        kpp03ApprovalRequested: false,
      },
    },
    cancelledBookingIds: [],
    pendingMcBookingIds: {},
    mcDocsByBookingId: {},
    mcNotesByBookingId: {},
    mcSubmissionsByBookingId: {},
    transportBookingIds: {},
    transportContactName: DEFAULT_TRANSPORT_NAME,
    transportContactPhone: DEFAULT_TRANSPORT_PHONE,
    blockRules: [],
    openSpecialSlots: [],
    customBlockReasons: [],
    removedInstructorIds: [],
    addedInstructorRecords: [],
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedScheduleState>;
    return {
      localBookings: Array.isArray(parsed.localBookings) ? parsed.localBookings : [],
      bookingMetaById:
        parsed.bookingMetaById && typeof parsed.bookingMetaById === "object"
          ? parsed.bookingMetaById
          : {},
      candidateProfiles:
        parsed.candidateProfiles && typeof parsed.candidateProfiles === "object"
          ? { ...fallback.candidateProfiles, ...parsed.candidateProfiles }
          : fallback.candidateProfiles,
      cancelledBookingIds: Array.isArray(parsed.cancelledBookingIds)
        ? parsed.cancelledBookingIds
        : [],
      pendingMcBookingIds:
        parsed.pendingMcBookingIds && typeof parsed.pendingMcBookingIds === "object"
          ? parsed.pendingMcBookingIds
          : {},
      mcDocsByBookingId:
        parsed.mcDocsByBookingId && typeof parsed.mcDocsByBookingId === "object"
          ? parsed.mcDocsByBookingId
          : {},
      mcNotesByBookingId:
        parsed.mcNotesByBookingId && typeof parsed.mcNotesByBookingId === "object"
          ? parsed.mcNotesByBookingId
          : {},
      mcSubmissionsByBookingId:
        parsed.mcSubmissionsByBookingId &&
        typeof parsed.mcSubmissionsByBookingId === "object"
          ? parsed.mcSubmissionsByBookingId
          : {},
      transportBookingIds:
        parsed.transportBookingIds && typeof parsed.transportBookingIds === "object"
          ? parsed.transportBookingIds
          : {},
      transportContactName:
        typeof parsed.transportContactName === "string" &&
        parsed.transportContactName.trim()
          ? parsed.transportContactName
          : DEFAULT_TRANSPORT_NAME,
      transportContactPhone:
        typeof parsed.transportContactPhone === "string" &&
        parsed.transportContactPhone.trim()
          ? parsed.transportContactPhone
          : DEFAULT_TRANSPORT_PHONE,
      blockRules: Array.isArray(parsed.blockRules) ? parsed.blockRules : [],
      openSpecialSlots: Array.isArray(parsed.openSpecialSlots)
        ? parsed.openSpecialSlots
        : [],
      customBlockReasons: Array.isArray(parsed.customBlockReasons)
        ? parsed.customBlockReasons
        : [],
      removedInstructorIds: Array.isArray(parsed.removedInstructorIds)
        ? parsed.removedInstructorIds
        : [],
      addedInstructorRecords: Array.isArray(parsed.addedInstructorRecords)
        ? parsed.addedInstructorRecords
        : [],
    };
  } catch {
    return fallback;
  }
}
export function ScheduleSection({
  lang,
  candidateCategory,
  role,
  mode,
  instructors,
  enrollments,
  bookings,
  loading,
  loggedInInstructorId,
  enrollmentId,
  setEnrollmentId,
  candidateId,
  setCandidateId,
  registeredCandidate,
  onBookingCreated,
  onUpdateInstructorRating,
  onAddReviewToSuperadmin,
  onAddComplaintToSuperadmin,
}: ScheduleSectionProps) {
  const isBm = lang === "BM";
  const isInstructorView = mode === "INSTRUCTOR_VIEW";
  const isStaff = role === "ADMIN1" || role === "SUPERADMIN";
  const isSuperadmin = role === "SUPERADMIN";
  const canUseWhatsApp = isStaff && !isInstructorView;
  const initialPersisted = useMemo(() => loadPersistedScheduleState(), []);
  const [selectedPortalCategory, setSelectedPortalCategory] =
    useState<PortalLoginCategory>(() => {
      if (isInstructorView) return "PENGAJAR";
      if (role === "ADMIN1" || role === "SUPERADMIN") return "STAF";
      const catUpper = String(candidateCategory || "").toUpperCase();
      if (catUpper.includes("RAKAN") || catUpper.includes("PARTNER")) {
        return "RAKAN_NIAGA";
      }
      return "CALON_PLMR";
    });
  useEffect(() => {
    if (isInstructorView) {
      setSelectedPortalCategory("PENGAJAR");
      return;
    }
    if (role === "ADMIN1" || role === "SUPERADMIN") {
      setSelectedPortalCategory("STAF");
      return;
    }
    const catUpper = String(candidateCategory || "").toUpperCase();
    if (catUpper.includes("RAKAN") || catUpper.includes("PARTNER")) {
      setSelectedPortalCategory("RAKAN_NIAGA");
    } else {
      setSelectedPortalCategory("CALON_PLMR");
    }
  }, [isInstructorView, role, candidateCategory]);
  const [candidateProfiles, setCandidateProfiles] = useState<
    Record<string, CandidateProfileRecord>
  >(initialPersisted.candidateProfiles);
  const activeCandidateKey = useMemo(() => {
    return (
      registeredCandidate?.candidateId ||
      registeredCandidate?.id ||
      candidateId ||
      registeredCandidate?.enrollmentId ||
      enrollmentId ||
      "CALON-001"
    ).trim();
  }, [
    registeredCandidate?.candidateId,
    registeredCandidate?.id,
    registeredCandidate?.enrollmentId,
    candidateId,
    enrollmentId,
  ]);
  const activeProfile = useMemo<CandidateProfileRecord>(() => {
    const existing = candidateProfiles[activeCandidateKey];
    if (existing) return existing;
    return {
      id: activeCandidateKey,
      fullName: "",
      phone: "",
      emergencyPhone: "",
      enrolledClasses: ["B2"],
      licenseClass: "B2",
      lLicenseStart: "",
      lLicenseEnd: "",
      lLicenseDatesByClass: {},
      hasTransport: false,
      kpp03ApprovedByStaff: false,
      kpp03ApprovalRequested: false,
    };
  }, [candidateProfiles, activeCandidateKey]);
  const [candidateFullNameInput, setCandidateFullNameInput] = useState<string>(
    activeProfile.fullName
  );
  const [candidatePhoneInput, setCandidatePhoneInput] = useState<string>(
    activeProfile.phone
  );
  const [emergencyPhoneInput, setEmergencyPhoneInput] = useState<string>(
    activeProfile.emergencyPhone || ""
  );
  const [enrolledClasses, setEnrolledClasses] = useState<string[]>(
    activeProfile.enrolledClasses?.length ? activeProfile.enrolledClasses : ["B2"]
  );
  const [lLicenseStartInput, setLLicenseStartInput] = useState<string>(
    activeProfile.lLicenseStart
  );
  const [lLicenseEndInput, setLLicenseEndInput] = useState<string>(
    activeProfile.lLicenseEnd
  );
  const [lLicenseDatesByClass, setLLicenseDatesByClass] = useState<
    Record<string, { start: string; end: string }>
  >(activeProfile.lLicenseDatesByClass || {});
  const [licenseClass, setLicenseClass] = useState<string>(
    activeProfile.licenseClass || "B2"
  );
  const [isTransportCandidate, setIsTransportCandidate] = useState<boolean>(
    activeProfile.hasTransport
  );
  useEffect(() => {
    const matchedEnrollment = enrollments.find((enr) => {
      const rec = enr as unknown as Record<string, unknown>;
      const targetId =
        registeredCandidate?.candidateId || registeredCandidate?.id || candidateId;
      const targetEnr = registeredCandidate?.enrollmentId || enrollmentId;
      return (
        (targetId && (enr.candidate_id === targetId || rec.id === targetId)) ||
        (targetEnr && enr.id === targetEnr)
      );
    });
    const enrRec = matchedEnrollment
      ? (matchedEnrollment as unknown as Record<string, unknown>)
      : {};
    const syncKey = (
      registeredCandidate?.candidateId ||
      registeredCandidate?.id ||
      candidateId ||
      registeredCandidate?.enrollmentId ||
      enrollmentId ||
      activeCandidateKey
    ).trim();
    if (!syncKey) return;
    const syncedName = String(
      registeredCandidate?.fullName ||
        enrRec.candidate_name ||
        enrRec.full_name ||
        enrRec.name ||
        enrRec.student_name ||
        ""
    ).trim();
    const syncedPhone = String(
      registeredCandidate?.phone ||
        enrRec.phone ||
        enrRec.candidate_phone ||
        enrRec.no_tel ||
        ""
    ).trim();
    const syncedEmergencyPhone = String(
      registeredCandidate?.emergencyPhone ||
        enrRec.emergency_phone ||
        enrRec.emergencyPhone ||
        enrRec.no_tel_kecemasan ||
        ""
    ).trim();
    const rawClassList: string[] = [];
    if (Array.isArray(registeredCandidate?.licenseClasses)) {
      rawClassList.push(...registeredCandidate.licenseClasses);
    }
    if (registeredCandidate?.licenseClass) {
      rawClassList.push(registeredCandidate.licenseClass);
    }
    if (registeredCandidate?.secondaryLicenseClass) {
      rawClassList.push(registeredCandidate.secondaryLicenseClass);
    }
    if (Array.isArray(enrRec.license_classes)) {
      for (const item of enrRec.license_classes) {
        if (typeof item === "string") rawClassList.push(item);
      }
    }
    if (typeof enrRec.license_class === "string") {
      rawClassList.push(enrRec.license_class);
    }
    if (typeof enrRec.secondary_license_class === "string") {
      rawClassList.push(enrRec.secondary_license_class);
    }
    const cleanedClasses = Array.from(
      new Set(
        rawClassList
          .flatMap((c) => String(c).split(/[,+/&]+/))
          .map(normalizeClassCode)
          .filter(Boolean)
      )
    );
    const baseStart = String(
      registeredCandidate?.lLicenseStart ||
        enrRec.l_license_start ||
        enrRec.license_l_start ||
        enrRec.lLicenseStart ||
        ""
    ).trim();
    const baseEnd = String(
      registeredCandidate?.lLicenseEnd ||
        enrRec.l_license_end ||
        enrRec.license_l_end ||
        enrRec.lLicenseEnd ||
        ""
    ).trim();
    const hasIncomingSync = Boolean(
      registeredCandidate ||
        matchedEnrollment ||
        syncedName ||
        syncedPhone ||
        syncedEmergencyPhone ||
        cleanedClasses.length > 0 ||
        baseStart ||
        baseEnd
    );
    if (!hasIncomingSync) return;
    setCandidateProfiles((prev) => {
      const current = prev[syncKey] || {
        id: syncKey,
        fullName: "",
        phone: "",
        emergencyPhone: "",
        enrolledClasses: ["B2"],
        licenseClass: "B2",
        lLicenseStart: "",
        lLicenseEnd: "",
        lLicenseDatesByClass: {},
        hasTransport: false,
        kpp03ApprovedByStaff: false,
        kpp03ApprovalRequested: false,
      };
      const nextClasses =
        cleanedClasses.length > 0
          ? cleanedClasses.slice(0, 2)
          : current.enrolledClasses?.length
          ? current.enrolledClasses.slice(0, 2)
          : [normalizeClassCode(current.licenseClass) || "B2"];
      const activeCls =
        normalizeClassCode(registeredCandidate?.licenseClass) ||
        (nextClasses.includes(normalizeClassCode(current.licenseClass))
          ? normalizeClassCode(current.licenseClass)
          : nextClasses[0] || "B2");
      const mergedDatesByClass: Record<string, { start: string; end: string }> = {
        ...(current.lLicenseDatesByClass || {}),
      };
      for (const clsCode of nextClasses) {
        const existingClsDates = mergedDatesByClass[clsCode] || {
          start: current.lLicenseStart || "",
          end: current.lLicenseEnd || "",
        };
        const incomingStart =
          registeredCandidate?.lLicenseStartByClass?.[clsCode] || baseStart;
        const incomingEnd =
          registeredCandidate?.lLicenseEndByClass?.[clsCode] || baseEnd;
        mergedDatesByClass[clsCode] = {
          start: incomingStart || existingClsDates.start || "",
          end: incomingEnd || existingClsDates.end || "",
        };
      }
      const activeDates = mergedDatesByClass[activeCls] || {
        start: baseStart || current.lLicenseStart || "",
        end: baseEnd || current.lLicenseEnd || "",
      };
      const updatedProfile: CandidateProfileRecord = {
        ...current,
        id: syncKey,
        fullName: syncedName || current.fullName,
        phone: syncedPhone || current.phone,
        emergencyPhone: syncedEmergencyPhone || current.emergencyPhone,
        enrolledClasses: nextClasses,
        licenseClass: activeCls,
        lLicenseStart: activeDates.start,
        lLicenseEnd: activeDates.end,
        lLicenseDatesByClass: mergedDatesByClass,
        hasTransport:
          typeof registeredCandidate?.hasTransport === "boolean"
            ? registeredCandidate.hasTransport
            : current.hasTransport,
        kpp03ApprovedByStaff:
          typeof registeredCandidate?.kpp03ApprovedByStaff === "boolean"
            ? registeredCandidate.kpp03ApprovedByStaff
            : current.kpp03ApprovedByStaff,
        kpp03ApprovalRequested:
          typeof registeredCandidate?.kpp03ApprovalRequested === "boolean"
            ? registeredCandidate.kpp03ApprovalRequested
            : current.kpp03ApprovalRequested,
      };
      return {
        ...prev,
        [syncKey]: updatedProfile,
      };
    });
  }, [
    registeredCandidate,
    enrollments,
    candidateId,
    enrollmentId,
    activeCandidateKey,
  ]);
  useEffect(() => {
    const prof = candidateProfiles[activeCandidateKey];
    if (prof) {
      const clsList =
        prof.enrolledClasses && prof.enrolledClasses.length > 0
          ? prof.enrolledClasses.slice(0, 2)
          : [normalizeClassCode(prof.licenseClass) || "B2"];
      const currentCls = clsList.includes(normalizeClassCode(prof.licenseClass))
        ? normalizeClassCode(prof.licenseClass)
        : clsList[0] || "B2";
      const clsDates = prof.lLicenseDatesByClass?.[currentCls] || {
        start: prof.lLicenseStart || "",
        end: prof.lLicenseEnd || "",
      };
      setCandidateFullNameInput(prof.fullName || "");
      setCandidatePhoneInput(prof.phone || "");
      setEmergencyPhoneInput(prof.emergencyPhone || "");
      setEnrolledClasses(clsList);
      setLicenseClass(currentCls);
      setLLicenseDatesByClass(prof.lLicenseDatesByClass || {});
      setLLicenseStartInput(clsDates.start || prof.lLicenseStart || "");
      setLLicenseEndInput(clsDates.end || prof.lLicenseEnd || "");
      setIsTransportCandidate(Boolean(prof.hasTransport));
    }
  }, [activeCandidateKey, candidateProfiles]);
  function syncCurrentCandidateProfile(patch?: Partial<CandidateProfileRecord>) {
    const key = activeCandidateKey || "CALON-001";
    setCandidateProfiles((prev) => {
      const current = prev[key] || {
        id: key,
        fullName: "",
        phone: "",
        emergencyPhone: "",
        enrolledClasses: ["B2"],
        licenseClass: "B2",
        lLicenseStart: "",
        lLicenseEnd: "",
        lLicenseDatesByClass: {},
        hasTransport: false,
        kpp03ApprovedByStaff: false,
        kpp03ApprovalRequested: false,
      };
      const nextSelectedClass = normalizeClassCode(
        patch?.licenseClass || licenseClass || current.licenseClass || "B2"
      );
      const baseClassList =
        patch?.enrolledClasses ||
        enrolledClasses ||
        current.enrolledClasses || [nextSelectedClass];
      const nextEnrolledClasses = Array.from(
        new Set(
          [...baseClassList, nextSelectedClass]
            .map(normalizeClassCode)
            .filter(Boolean)
        )
      ).slice(0, 2);
      const nextStart =
        patch?.lLicenseStart !== undefined
          ? patch.lLicenseStart
          : lLicenseStartInput;
      const nextEnd =
        patch?.lLicenseEnd !== undefined ? patch.lLicenseEnd : lLicenseEndInput;
      const nextDatesByClass: Record<string, { start: string; end: string }> = {
        ...(current.lLicenseDatesByClass || {}),
        ...(lLicenseDatesByClass || {}),
        ...(patch?.lLicenseDatesByClass || {}),
        [nextSelectedClass]: {
          start:
            patch?.lLicenseDatesByClass?.[nextSelectedClass]?.start ??
            nextStart ??
            current.lLicenseDatesByClass?.[nextSelectedClass]?.start ??
            "",
          end:
            patch?.lLicenseDatesByClass?.[nextSelectedClass]?.end ??
            nextEnd ??
            current.lLicenseDatesByClass?.[nextSelectedClass]?.end ??
            "",
        },
      };
      return {
        ...prev,
        [key]: {
          ...current,
          fullName: candidateFullNameInput.trim() || current.fullName,
          phone: candidatePhoneInput.trim() || current.phone,
          emergencyPhone: emergencyPhoneInput.trim() || current.emergencyPhone || "",
          enrolledClasses:
            nextEnrolledClasses.length > 0 ? nextEnrolledClasses : ["B2"],
          licenseClass: nextSelectedClass,
          lLicenseStart: nextDatesByClass[nextSelectedClass]?.start ?? nextStart,
          lLicenseEnd: nextDatesByClass[nextSelectedClass]?.end ?? nextEnd,
          lLicenseDatesByClass: nextDatesByClass,
          hasTransport: isTransportCandidate,
          ...patch,
        },
      };
    });
  }
  function handleSelectActiveClass(nextClsRaw: string) {
    const nextCls = normalizeClassCode(nextClsRaw) || "B2";
    const updatedList = Array.from(
      new Set([...enrolledClasses, nextCls].map(normalizeClassCode).filter(Boolean))
    ).slice(0, 2);
    const existingDates = lLicenseDatesByClass[nextCls] || {
      start: lLicenseStartInput,
      end: lLicenseEndInput,
    };
    const nextDatesMap = {
      ...lLicenseDatesByClass,
      [nextCls]: existingDates,
    };
    setEnrolledClasses(updatedList);
    setLicenseClass(nextCls);
    setLLicenseDatesByClass(nextDatesMap);
    setLLicenseStartInput(existingDates.start || "");
    setLLicenseEndInput(existingDates.end || "");
    setSelectedInstructorId("");
    setSelectedSlotStart("");
    syncCurrentCandidateProfile({
      enrolledClasses: updatedList,
      licenseClass: nextCls,
      lLicenseStart: existingDates.start || "",
      lLicenseEnd: existingDates.end || "",
      lLicenseDatesByClass: nextDatesMap,
    });
  }
  const [bookingMetaById, setBookingMetaById] = useState<
    Record<string, BookingCandidateMeta>
  >(initialPersisted.bookingMetaById);
  const [removedInstructorIds, setRemovedInstructorIds] = useState<string[]>(
    initialPersisted.removedInstructorIds
  );
  const [addedInstructorRecords, setAddedInstructorRecords] = useState<
    InstructorRecord[]
  >(initialPersisted.addedInstructorRecords);
  const [instructorRecords, setInstructorRecords] = useState<InstructorRecord[]>(() => {
    const baseClean = deduplicateInstructorsByName(INITIAL_INSTRUCTORS);
    const byName = new Map<string, InstructorRecord>();
    for (const rec of baseClean) {
      byName.set(rec.name.trim().toUpperCase(), rec);
    }
    for (const dbInst of instructors) {
      const upperName = String(dbInst.display_name || "PENGAJAR")
        .trim()
        .toUpperCase();
      const existing = byName.get(upperName);
      if (existing) {
        byName.set(upperName, {
          ...existing,
          rating:
            dbInst.rating_avg !== undefined && dbInst.rating_avg !== null
              ? Math.max(existing.rating, Number(dbInst.rating_avg))
              : existing.rating,
        });
      } else {
        byName.set(upperName, {
          id: dbInst.id,
          name: upperName,
          ic: "",
          spim: ["D", "DA"],
          qti: [],
          kpp: [],
          vocational: [],
          rating:
            dbInst.rating_avg !== undefined && dbInst.rating_avg !== null
              ? Number(dbInst.rating_avg)
              : 5.0,
          startHour: 8,
          endHour: 17,
          breakStartHour: 13,
          breakEndHour: 14,
          otEnabledByAdmin: false,
          isActive: true,
        });
      }
    }
    for (const added of initialPersisted.addedInstructorRecords) {
      byName.set(added.name.trim().toUpperCase(), added);
    }
    return Array.from(byName.values()).filter(
      (rec) => !initialPersisted.removedInstructorIds.includes(rec.id)
    );
  });
  const [newInstName, setNewInstName] = useState<string>("");
  const [newInstIc, setNewInstIc] = useState<string>("");
  const [newInstSpim, setNewInstSpim] = useState<string>("D, DA");
  const [newInstQti, setNewInstQti] = useState<string>("");
  const [newInstKpp, setNewInstKpp] = useState<string>("");
  const [newInstVocational, setNewInstVocational] = useState<string>("");
  const [newInstStartHour, setNewInstStartHour] = useState<number>(8);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso());
  const [filterListBySelectedDate, setFilterListBySelectedDate] =
    useState<boolean>(false);
  const [instructorPeriod, setInstructorPeriod] =
    useState<InstructorPeriodScope>("DATE");
  const [durationHours, setDurationHours] = useState<number>(1);
  const [selectedInstructorId, setSelectedInstructorId] = useState<string>("");
  const [hasInitializedInstructor, setHasInitializedInstructor] =
    useState<boolean>(false);
  const [selectedSlotStart, setSelectedSlotStart] = useState<string>("");
  const [trainingKind, setTrainingKind] = useState<string>("KPP02");
  const [showKpp03ApprovalModal, setShowKpp03ApprovalModal] =
    useState<boolean>(false);
  const [blockRules, setBlockRules] = useState<ScheduleBlockRule[]>(
    initialPersisted.blockRules
  );
  const [customBlockReasons, setCustomBlockReasons] = useState<string[]>(
    initialPersisted.customBlockReasons
  );
  const [newReasonInput, setNewReasonInput] = useState<string>("");
  const [editingReasonOriginal, setEditingReasonOriginal] = useState<string | null>(
    null
  );
  const [editingReasonValue, setEditingReasonValue] = useState<string>("");
  const [blockDate, setBlockDate] = useState<string>(getTodayIso());
  const [blockInstructorId, setBlockInstructorId] = useState<string>("");
  const [blockReason, setBlockReason] = useState<string>("Event Syarikat");
  const [blockStartHour, setBlockStartHour] = useState<number>(8);
  const [blockEndHour, setBlockEndHour] = useState<number>(13);
  const [blockNote, setBlockNote] = useState<string>("");
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editBlockDate, setEditBlockDate] = useState<string>("");
  const [editBlockInstructorId, setEditBlockInstructorId] = useState<string>("");
  const [editBlockReason, setEditBlockReason] = useState<string>("");
  const [editBlockStartHour, setEditBlockStartHour] = useState<number>(8);
  const [editBlockEndHour, setEditBlockEndHour] = useState<number>(13);
  const [editBlockNote, setEditBlockNote] = useState<string>("");
  const [openSpecialSlots, setOpenSpecialSlots] = useState<OpenSpecialSlot[]>(
    initialPersisted.openSpecialSlots
  );
  const [openDate, setOpenDate] = useState<string>(getTodayIso());
  const [openInstructorId, setOpenInstructorId] = useState<string>("");
  const [openLicenseClass, setOpenLicenseClass] = useState<string>("B2");
  const [openTrainingKind, setOpenTrainingKind] = useState<string>("KPP02");
  const [openStartHour, setOpenStartHour] = useState<number>(8);
  const [openEndHour, setOpenEndHour] = useState<number>(13);
  const [openMaxCapacity, setOpenMaxCapacity] = useState<number>(20);
  const [openNote, setOpenNote] = useState<string>("");
  const [editingOpenSlotId, setEditingOpenSlotId] = useState<string | null>(null);
  const [editOpenDate, setEditOpenDate] = useState<string>("");
  const [editOpenInstructorId, setEditOpenInstructorId] = useState<string>("");
  const [editOpenLicenseClass, setEditOpenLicenseClass] = useState<string>("B2");
  const [editOpenTrainingKind, setEditOpenTrainingKind] = useState<string>("KPP02");
  const [editOpenStartHour, setEditOpenStartHour] = useState<number>(8);
  const [editOpenEndHour, setEditOpenEndHour] = useState<number>(13);
  const [editOpenMaxCapacity, setEditOpenMaxCapacity] = useState<number>(20);
  const [editOpenNote, setEditOpenNote] = useState<string>("");
  const [localBookings, setLocalBookings] = useState<BookingRow[]>(
    initialPersisted.localBookings
  );
  const [cancelledBookingIds, setCancelledBookingIds] = useState<string[]>(
    initialPersisted.cancelledBookingIds
  );
  const [transportBookingIds, setTransportBookingIds] = useState<
    Record<string, boolean>
  >(initialPersisted.transportBookingIds);
  const [transportContactName, setTransportContactName] = useState<string>(
    initialPersisted.transportContactName
  );
  const [transportContactPhone, setTransportContactPhone] = useState<string>(
    initialPersisted.transportContactPhone
  );
  const [isEditingTransportContact, setIsEditingTransportContact] =
    useState<boolean>(false);
  const [pendingMcBookingIds, setPendingMcBookingIds] = useState<
    Record<string, boolean>
  >(initialPersisted.pendingMcBookingIds);
  const [mcDocsByBookingId, setMcDocsByBookingId] = useState<
    Record<string, string>
  >(initialPersisted.mcDocsByBookingId);
  const [mcNotesByBookingId, setMcNotesByBookingId] = useState<
    Record<string, string>
  >(initialPersisted.mcNotesByBookingId);
  const [mcSubmissionsByBookingId, setMcSubmissionsByBookingId] = useState<
    Record<string, McSubmissionRecord[]>
  >(initialPersisted.mcSubmissionsByBookingId);
  const [selectedMcSubmissionId, setSelectedMcSubmissionId] = useState<string>("");
  const [showDocPreview, setShowDocPreview] = useState<boolean>(true);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(
    null
  );
  const [lastBookedReminder, setLastBookedReminder] =
    useState<LastBookedReminderContext | null>(null);
  const [cancelTargetBooking, setCancelTargetBooking] = useState<BookingRow | null>(
    null
  );
  const [cancelMode, setCancelMode] = useState<"MC" | "DIRECT_CANCEL">("MC");
  const [mcDocName, setMcDocName] = useState<string>("");
  const [mcDocPreviewUrl, setMcDocPreviewUrl] = useState<string>("");
  const [mcDocMimeType, setMcDocMimeType] = useState<string>("");
  const [mcNote, setMcNote] = useState<string>("");
  const [adminSelectedBookingId, setAdminSelectedBookingId] = useState<string>("");
  const [activeSubTab, setActiveSubTab] = useState<
    "BOOK" | "LIST" | "FEEDBACK" | "CONTROL"
  >("BOOK");
  useEffect(() => {
    if (isInstructorView && activeSubTab === "FEEDBACK") {
      setActiveSubTab("BOOK");
    }
    if (role === "ADMIN1" && activeSubTab === "FEEDBACK") {
      setActiveSubTab("BOOK");
    }
    if ((!isStaff || isInstructorView) && activeSubTab === "CONTROL") {
      setActiveSubTab("BOOK");
    }
  }, [isInstructorView, isStaff, role, activeSubTab]);
  const [waPhone, setWaPhone] = useState<string>(
    activeProfile.phone || "0123456789"
  );
  const [waTargetMode, setWaTargetMode] = useState<"CANDIDATE" | "TRANSPORT">(
    "CANDIDATE"
  );
  const [waMessage, setWaMessage] = useState<string>("");
  const [reviewInstructorId, setReviewInstructorId] = useState<string>("");
  const [reviewStars, setReviewStars] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [complaintTitle, setComplaintTitle] = useState<string>("");
  const [complaintDetails, setComplaintDetails] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const payload: PersistedScheduleState = {
        localBookings,
        bookingMetaById,
        candidateProfiles,
        cancelledBookingIds,
        pendingMcBookingIds,
        mcDocsByBookingId,
        mcNotesByBookingId,
        mcSubmissionsByBookingId,
        transportBookingIds,
        transportContactName: transportContactName.trim() || DEFAULT_TRANSPORT_NAME,
        transportContactPhone:
          transportContactPhone.trim() || DEFAULT_TRANSPORT_PHONE,
        blockRules,
        openSpecialSlots,
        customBlockReasons,
        removedInstructorIds,
        addedInstructorRecords,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Abaikan ralat kuota storage
    }
  }, [
    localBookings,
    bookingMetaById,
    candidateProfiles,
    cancelledBookingIds,
    pendingMcBookingIds,
    mcDocsByBookingId,
    mcNotesByBookingId,
    mcSubmissionsByBookingId,
    transportBookingIds,
    transportContactName,
    transportContactPhone,
    blockRules,
    openSpecialSlots,
    customBlockReasons,
    removedInstructorIds,
    addedInstructorRecords,
  ]);
  const allBlockReasons = useMemo(() => {
    const set = new Set<string>([...DEFAULT_BLOCK_REASONS, ...customBlockReasons]);
    return Array.from(set);
  }, [customBlockReasons]);
  const activeTransportName = useMemo(() => {
    return transportContactName.trim() || DEFAULT_TRANSPORT_NAME;
  }, [transportContactName]);
  const activeTransportPhoneRaw = useMemo(() => {
    return transportContactPhone.trim() || DEFAULT_TRANSPORT_PHONE;
  }, [transportContactPhone]);
  const activeTransportPhoneNormalized = useMemo(() => {
    return normalizePhoneForWa(activeTransportPhoneRaw, "60196181897");
  }, [activeTransportPhoneRaw]);
  const combinedBookings = useMemo<BookingRow[]>(() => {
    const map = new Map<string, BookingRow>();
    for (const b of bookings) {
      map.set(b.id, b);
    }
    for (const lb of localBookings) {
      map.set(lb.id, lb);
    }
    return Array.from(map.values()).map((row) =>
      cancelledBookingIds.includes(row.id) ? { ...row, status: "CANCELLED" } : row
    );
  }, [bookings, localBookings, cancelledBookingIds]);
  const activeBookingsList = useMemo<BookingRow[]>(() => {
    return combinedBookings.filter((b) => b.status !== "CANCELLED");
  }, [combinedBookings]);
  const pendingMcBookingsList = useMemo<BookingRow[]>(() => {
    return combinedBookings.filter(
      (b) => b.status !== "CANCELLED" && Boolean(pendingMcBookingIds[b.id])
    );
  }, [combinedBookings, pendingMcBookingIds]);
  const allMcSubmissions = useMemo<McSubmissionRecord[]>(() => {
    const list: McSubmissionRecord[] = [];
    for (const arr of Object.values(mcSubmissionsByBookingId)) {
      if (Array.isArray(arr)) {
        list.push(...arr);
      }
    }
    return list;
  }, [mcSubmissionsByBookingId]);
  const sortedBookingsForView = useMemo<BookingRow[]>(() => {
    return [...combinedBookings].sort((a, b) => {
      const aFlag =
        pendingMcBookingIds[a.id] && a.status !== "CANCELLED" ? 1 : 0;
      const bFlag =
        pendingMcBookingIds[b.id] && b.status !== "CANCELLED" ? 1 : 0;
      if (isStaff && aFlag !== bFlag) return bFlag - aFlag;
      return 0;
    });
  }, [combinedBookings, pendingMcBookingIds, isStaff]);
  const sortedActiveInstructors = useMemo(() => {
    const activeOnly = deduplicateInstructorsByName(
      instructorRecords.filter(
        (item) => item.isActive && !removedInstructorIds.includes(item.id)
      )
    );
    return sortInstructorsByRatingDescThenNameAsc(activeOnly);
  }, [instructorRecords, removedInstructorIds]);
  useEffect(() => {
    if (sortedActiveInstructors.length > 0 && !openInstructorId) {
      setOpenInstructorId(sortedActiveInstructors[0].id);
    }
  }, [sortedActiveInstructors, openInstructorId]);
  const instructorRecordMap = useMemo(() => {
    const map = new Map<string, InstructorRecord>();
    for (const rec of instructorRecords) {
      map.set(rec.id, rec);
    }
    return map;
  }, [instructorRecords]);
  const instructorNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const inst of instructorRecords) {
      map.set(inst.id, inst.name);
      map.set(inst.name.trim().toUpperCase(), inst.name);
    }
    for (const dbInst of instructors) {
      if (dbInst.id && dbInst.display_name) {
        const upper = String(dbInst.display_name).trim().toUpperCase();
        map.set(dbInst.id, upper);
        map.set(upper, upper);
      }
    }
    return map;
  }, [instructorRecords, instructors]);
  const enrollmentNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const enr of enrollments) {
      const rec = enr as unknown as Record<string, unknown>;
      const maybeName =
        rec.candidate_name || rec.full_name || rec.name || rec.student_name || "";
      if (enr.id && typeof maybeName === "string" && maybeName.trim()) {
        map.set(enr.id, maybeName.trim());
      }
      if (enr.candidate_id && typeof maybeName === "string" && maybeName.trim()) {
        map.set(enr.candidate_id, maybeName.trim());
      }
    }
    return map;
  }, [enrollments]);
  function resolveCandidateMeta(b: BookingRow): BookingCandidateMeta {
    const saved = bookingMetaById[b.id];
    if (saved) return saved;
    const key = b.candidate_id || b.enrollment_id || activeCandidateKey;
    const prof = key ? candidateProfiles[key] : undefined;
    const fullName =
      prof?.fullName ||
      (b.enrollment_id && enrollmentNameMap.get(b.enrollment_id)) ||
      (b.candidate_id && enrollmentNameMap.get(b.candidate_id)) ||
      (b.candidate_id === candidateId && candidateFullNameInput.trim()) ||
      b.candidate_id ||
      b.enrollment_id ||
      (isBm ? "Calon berdaftar" : "Registered candidate");
    const phone =
      prof?.phone ||
      (b.candidate_id === candidateId && candidatePhoneInput.trim()) ||
      "-";
    const cls = prof?.licenseClass || licenseClass || "B2";
    const hasTransport = Boolean(transportBookingIds[b.id] || prof?.hasTransport);
    return {
      fullName,
      phone,
      emergencyPhone: prof?.emergencyPhone || "",
      licenseClass: cls,
      hasTransport,
      candidateKey: key || activeCandidateKey,
    };
  }
  function resolveInstructorDisplay(
    rawInstructorId: string | null | undefined
  ): string {
    if (!rawInstructorId) return "-";
    if (instructorNameMap.get(rawInstructorId)) {
      return instructorNameMap.get(rawInstructorId) || rawInstructorId;
    }
    const upper = String(rawInstructorId).trim().toUpperCase();
    if (instructorNameMap.get(upper)) {
      return instructorNameMap.get(upper) || upper;
    }
    return rawInstructorId.length > 12
      ? rawInstructorId.slice(0, 8)
      : rawInstructorId;
  }
  function matchesInstructorId(
    rowInstructorId: string | null | undefined,
    targetInst: InstructorRecord
  ): boolean {
    if (!rowInstructorId) return false;
    if (rowInstructorId === targetInst.id) return true;
    const resolvedRowName = resolveInstructorDisplay(rowInstructorId)
      .trim()
      .toUpperCase();
    return resolvedRowName === targetInst.name.trim().toUpperCase();
  }
  const activeQuota = useMemo(
    () => getQuotaForClass(licenseClass),
    [licenseClass]
  );
  const candidateHoursSummary = useMemo(() => {
    const selectedClsNorm = normalizeClassCode(licenseClass);
    const relevantBookings = combinedBookings.filter((b) => {
      if (b.status === "CANCELLED") return false;
      const meta = bookingMetaById[b.id];
      const matchesCandidate =
        (meta?.candidateKey && meta.candidateKey === activeCandidateKey) ||
        (b.candidate_id && b.candidate_id === candidateId) ||
        (b.enrollment_id && b.enrollment_id === enrollmentId) ||
        (!b.candidate_id && !b.enrollment_id && !isStaff);
      if (!matchesCandidate) return false;
      const kindUpper = String(b.booking_kind || "").toUpperCase();
      const metaClsNorm = normalizeClassCode(meta?.licenseClass);
      const hasExplicitClassInKind =
        kindUpper.includes("(B2)") ||
        kindUpper.includes("(D)") ||
        kindUpper.includes("(DA)") ||
        kindUpper.includes("(BFULL)") ||
        kindUpper.includes("(LORI)");
      if (metaClsNorm && selectedClsNorm && metaClsNorm !== selectedClsNorm) {
        return false;
      }
      if (hasExplicitClassInKind && selectedClsNorm) {
        const matchesKindClass =
          (selectedClsNorm === "B2" && kindUpper.includes("(B2)")) ||
          (selectedClsNorm === "D" && kindUpper.includes("(D)")) ||
          (selectedClsNorm === "DA" && kindUpper.includes("(DA)")) ||
          (selectedClsNorm === "BFULL" && kindUpper.includes("(BFULL)")) ||
          (selectedClsNorm === "LORI" && kindUpper.includes("(LORI)"));
        if (!matchesKindClass) return false;
      }
      return true;
    });
    let rawKpp02Used = 0;
    let rawKpp03Used = 0;
    let otherUsed = 0;
    for (const row of relevantBookings) {
      const hrs = Number(row.duration_hours || 1);
      const kindUpper = String(row.booking_kind || "").toUpperCase();
      if (kindUpper.includes("KPP02")) {
        rawKpp02Used += hrs;
      } else if (kindUpper.includes("KPP03")) {
        rawKpp03Used += hrs;
      } else {
        otherUsed += hrs;
      }
    }
    const cappedKpp02Used = Math.min(activeQuota.kpp02Hours, rawKpp02Used);
    const cappedKpp03Used = Math.min(activeQuota.kpp03Hours, rawKpp03Used);
    const isKpp02QuotaExhausted = cappedKpp02Used >= activeQuota.kpp02Hours;
    const totalLearned = cappedKpp02Used + cappedKpp03Used + otherUsed;
    const remainingTotal = Math.max(0, activeQuota.totalHours - totalLearned);
    const remainingKpp02 = Math.max(0, activeQuota.kpp02Hours - cappedKpp02Used);
    const remainingKpp03 = Math.max(0, activeQuota.kpp03Hours - cappedKpp03Used);
    return {
      totalHours: activeQuota.totalHours,
      kpp02Quota: activeQuota.kpp02Hours,
      kpp03Quota: activeQuota.kpp03Hours,
      kpp02Used: cappedKpp02Used,
      kpp03Used: cappedKpp03Used,
      rawKpp02Used,
      isKpp02QuotaExhausted,
      totalLearned,
      remainingTotal,
      remainingKpp02,
      remainingKpp03,
    };
  }, [
    combinedBookings,
    bookingMetaById,
    activeCandidateKey,
    candidateId,
    enrollmentId,
    isStaff,
    activeQuota,
    licenseClass,
  ]);
  useEffect(() => {
    if (isInstructorView || isStaff) return;
    if (
      candidateHoursSummary.isKpp02QuotaExhausted &&
      trainingKind.toUpperCase() === "KPP02"
    ) {
      setTrainingKind("KPP03");
      if (candidateHoursSummary.remainingKpp03 > 0) {
        setDurationHours((prev) =>
          Math.max(1, Math.min(prev, candidateHoursSummary.remainingKpp03))
        );
      }
    }
  }, [
    isInstructorView,
    isStaff,
    candidateHoursSummary.isKpp02QuotaExhausted,
    candidateHoursSummary.remainingKpp03,
    trainingKind,
  ]);
  const lLicenseAlert = useMemo(
    () => getLLicenseAlertStatus(lLicenseEndInput, licenseClass, isBm),
    [lLicenseEndInput, licenseClass, isBm]
  );
  const candidatesWithKpp03Request = useMemo(() => {
    return Object.values(candidateProfiles).filter(
      (p) => p.kpp03ApprovalRequested
    );
  }, [candidateProfiles]);
  useEffect(() => {
    if (pendingMcBookingsList.length > 0) {
      const currentIsPending = pendingMcBookingsList.some(
        (x) => x.id === adminSelectedBookingId
      );
      if (!currentIsPending) {
        setAdminSelectedBookingId(pendingMcBookingsList[0].id);
      }
      return;
    }
    if (!adminSelectedBookingId && activeBookingsList.length > 0) {
      setAdminSelectedBookingId(activeBookingsList[0].id);
    }
  }, [pendingMcBookingsList, activeBookingsList, adminSelectedBookingId]);
  useEffect(() => {
    if (isInstructorView && !hasInitializedInstructor) {
      if (loggedInInstructorId) {
        const cleanQuery = loggedInInstructorId.trim().toLowerCase();
        const foundByIdOrIcOrName = sortedActiveInstructors.find(
          (inst) =>
            inst.id === loggedInInstructorId ||
            (inst.ic && inst.ic.trim().toLowerCase() === cleanQuery) ||
            inst.name.trim().toLowerCase().includes(cleanQuery)
        );
        setSelectedInstructorId(
          foundByIdOrIcOrName ? foundByIdOrIcOrName.id : loggedInInstructorId
        );
        setHasInitializedInstructor(true);
      } else if (sortedActiveInstructors.length > 0) {
        setSelectedInstructorId("");
        setHasInitializedInstructor(true);
      }
    }
  }, [
    isInstructorView,
    loggedInInstructorId,
    sortedActiveInstructors,
    hasInitializedInstructor,
  ]);
  useEffect(() => {
    if (!reviewInstructorId && sortedActiveInstructors.length > 0) {
      setReviewInstructorId(sortedActiveInstructors[0].id);
    }
  }, [reviewInstructorId, sortedActiveInstructors]);
  useEffect(() => {
    if (!waMessage && canUseWhatsApp) {
      const instName =
        instructorRecordMap.get(selectedInstructorId)?.name ||
        (isBm ? "Pengajar PLMR" : "PLMR Instructor");
      setWaMessage(
        isBm
          ? `Peringatan Jadual PLMR4U: Kelas ${trainingKind} (${licenseClass}) bersama ${instName} pada ${selectedDate}.`
          : `PLMR4U Schedule Reminder: ${trainingKind} (${licenseClass}) with ${instName} on ${selectedDate}.`
      );
    }
  }, [
    waMessage,
    canUseWhatsApp,
    instructorRecordMap,
    selectedInstructorId,
    trainingKind,
    licenseClass,
    selectedDate,
    isBm,
  ]);
  const { startIso: effectiveStartDate, endIso: effectiveEndDate } = useMemo(
    () => getScopeRange(selectedDate, instructorPeriod),
    [selectedDate, instructorPeriod]
  );
  const hasSpecialSlotRestrictionOnDate = useMemo(() => {
    if (isInstructorView || isStaff) return false;
    const clsUpper = licenseClass.trim().toUpperCase();
    const kindUpper = trainingKind.trim().toUpperCase();
    const isSpecialSelection =
      SPECIAL_CLASSES.includes(clsUpper) && SPECIAL_KINDS.includes(kindUpper);
    if (!isSpecialSelection) return false;
    const anyOpenSlotForClassOnDate = openSpecialSlots.some(
      (s) =>
        s.date === selectedDate && s.licenseClass.trim().toUpperCase() === clsUpper
    );
    const anyOpenSlotForExact = openSpecialSlots.some(
      (s) =>
        s.date === selectedDate &&
        s.licenseClass.trim().toUpperCase() === clsUpper &&
        s.trainingKind.trim().toUpperCase() === kindUpper
    );
    return anyOpenSlotForClassOnDate || anyOpenSlotForExact;
  }, [
    isInstructorView,
    isStaff,
    licenseClass,
    trainingKind,
    openSpecialSlots,
    selectedDate,
  ]);
  const candidateEligibleInstructors = useMemo(() => {
    if (isInstructorView || isStaff) return sortedActiveInstructors;
    const clsUpper = licenseClass.trim().toUpperCase();
    const kindUpper = trainingKind.trim().toUpperCase();
    const isSpecialSelection =
      SPECIAL_CLASSES.includes(clsUpper) && SPECIAL_KINDS.includes(kindUpper);
    if (!isSpecialSelection) return sortedActiveInstructors;
    const slotsForExactCombo = openSpecialSlots.filter(
      (s) =>
        s.date === selectedDate &&
        s.licenseClass.trim().toUpperCase() === clsUpper &&
        s.trainingKind.trim().toUpperCase() === kindUpper
    );
    if (slotsForExactCombo.length > 0) {
      const allowedIds = new Set(slotsForExactCombo.map((s) => s.instructorId));
      return sortedActiveInstructors.filter((inst) => allowedIds.has(inst.id));
    }
    const slotsForClassOnly = openSpecialSlots.filter(
      (s) =>
        s.date === selectedDate && s.licenseClass.trim().toUpperCase() === clsUpper
    );
    if (slotsForClassOnly.length > 0) {
      return [];
    }
    return sortedActiveInstructors;
  }, [
    isInstructorView,
    isStaff,
    sortedActiveInstructors,
    licenseClass,
    trainingKind,
    openSpecialSlots,
    selectedDate,
  ]);
  const displayedInstructors = useMemo(() => {
    const baseList = isInstructorView
      ? sortedActiveInstructors
      : candidateEligibleInstructors;
    if (!selectedInstructorId) return baseList;
    return baseList.filter((inst) => inst.id === selectedInstructorId);
  }, [
    isInstructorView,
    sortedActiveInstructors,
    candidateEligibleInstructors,
    selectedInstructorId,
  ]);
  const filteredBookings = useMemo(() => {
    return sortedBookingsForView.filter((b) => {
      if (isInstructorView) {
        if (b.booking_date < effectiveStartDate || b.booking_date > effectiveEndDate) {
          return false;
        }
        if (selectedInstructorId) {
          const targetInst = instructorRecordMap.get(selectedInstructorId);
          if (targetInst) {
            if (!matchesInstructorId(b.instructor_id, targetInst)) return false;
          } else {
            const cleanQuery = selectedInstructorId.trim().toLowerCase();
            const instNameMatch = resolveInstructorDisplay(b.instructor_id)
              .trim()
              .toLowerCase()
              .includes(cleanQuery);
            if (b.instructor_id !== selectedInstructorId && !instNameMatch) {
              return false;
            }
          }
        }
        return true;
      }
      if (
        filterListBySelectedDate &&
        selectedDate &&
        b.booking_date !== selectedDate
      ) {
        return false;
      }
      if (
        candidateId &&
        role === "CANDIDATE" &&
        b.candidate_id &&
        b.candidate_id !== candidateId
      ) {
        return false;
      }
      return true;
    });
  }, [
    sortedBookingsForView,
    isInstructorView,
    effectiveStartDate,
    effectiveEndDate,
    selectedInstructorId,
    instructorRecordMap,
    filterListBySelectedDate,
    selectedDate,
    candidateId,
    role,
  ]);
  const periodLabelText = useMemo(() => {
    if (instructorPeriod === "DATE") {
      return isBm ? `Ikut Tarikh (${selectedDate})` : `By Date (${selectedDate})`;
    }
    if (instructorPeriod === "WEEK") {
      return isBm
        ? `Minggu (${effectiveStartDate} - ${effectiveEndDate})`
        : `Week (${effectiveStartDate} - ${effectiveEndDate})`;
    }
    if (instructorPeriod === "MONTH") {
      return isBm
        ? `Bulan (${effectiveStartDate} - ${effectiveEndDate})`
        : `Month (${effectiveStartDate} - ${effectiveEndDate})`;
    }
    return isBm
      ? `Tahun (${effectiveStartDate} - ${effectiveEndDate})`
      : `Year (${effectiveStartDate} - ${effectiveEndDate})`;
  }, [instructorPeriod, selectedDate, effectiveStartDate, effectiveEndDate, isBm]);
  function findBlockRuleForSlot(
    inst: InstructorRecord,
    targetDate: string,
    hourNum: number
  ): ScheduleBlockRule | null {
    const specific = blockRules.find(
      (r) =>
        r.date === targetDate &&
        r.instructorId === inst.id &&
        hourNum >= r.startHour &&
        hourNum < r.endHour
    );
    if (specific) return specific;
    const allInstRule = blockRules.find(
      (r) =>
        r.date === targetDate &&
        r.instructorId === "" &&
        hourNum >= r.startHour &&
        hourNum < r.endHour
    );
    return allInstRule || null;
  }
  function findOpenSlotForHour(
    inst: InstructorRecord,
    targetDate: string,
    hourNum: number
  ): OpenSpecialSlot | null {
    const matched = openSpecialSlots.find(
      (s) =>
        s.date === targetDate &&
        s.instructorId === inst.id &&
        hourNum >= s.startHour &&
        hourNum < s.endHour
    );
    return matched || null;
  }
  function findBookingsInSlot(
    inst: InstructorRecord,
    targetDate: string,
    slot: TimeSlotItem
  ) {
    return combinedBookings.filter((b) => {
      if (!matchesInstructorId(b.instructor_id, inst)) return false;
      if (b.booking_date !== targetDate) return false;
      if (b.status === "CANCELLED") return false;
      const startH = Number(b.start_time.slice(0, 2));
      const endH = Number(b.end_time.slice(0, 2));
      if (!Number.isNaN(startH) && !Number.isNaN(endH) && endH > startH) {
        return slot.hourNum >= startH && slot.hourNum < endH;
      }
      return b.start_time.slice(0, 5) === slot.start;
    });
  }
  function getSlotCapacity(
    inst: InstructorRecord,
    targetDate: string,
    slot: TimeSlotItem
  ): number {
    const blockRule = findBlockRuleForSlot(inst, targetDate, slot.hourNum);
    if (blockRule) return 0;
    const openSlot = findOpenSlotForHour(inst, targetDate, slot.hourNum);
    if (openSlot) {
      return Math.max(1, Math.min(20, openSlot.maxCapacity || 20));
    }
    return 1;
  }
  function handleAddCustomReason() {
    if (!isStaff) return;
    const cleaned = newReasonInput.trim();
    if (!cleaned) return;
    const exists = allBlockReasons.some(
      (item) => item.toLowerCase() === cleaned.toLowerCase()
    );
    if (!exists) {
      setCustomBlockReasons((prev) => [...prev, cleaned]);
    }
    setBlockReason(cleaned);
    setNewReasonInput("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Jenis sekatan "${cleaned}" berjaya ditambah.`
        : `Block reason "${cleaned}" added.`,
    });
  }
  function handleSaveEditedReason(oldReason: string) {
    if (!isStaff) return;
    const cleaned = editingReasonValue.trim();
    if (!cleaned) return;
    setCustomBlockReasons((prev) =>
      prev.map((item) => (item === oldReason ? cleaned : item))
    );
    setBlockRules((prev) =>
      prev.map((r) => (r.reason === oldReason ? { ...r, reason: cleaned } : r))
    );
    if (blockReason === oldReason) {
      setBlockReason(cleaned);
    }
    setEditingReasonOriginal(null);
    setEditingReasonValue("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Jenis sekatan dikemaskini kepada "${cleaned}".`
        : `Block reason updated to "${cleaned}".`,
    });
  }
  function handleRemoveCustomReason(reasonToRemove: string) {
    if (!isStaff) return;
    setCustomBlockReasons((prev) =>
      prev.filter((item) => item !== reasonToRemove)
    );
    if (blockReason === reasonToRemove) {
      setBlockReason(DEFAULT_BLOCK_REASONS[0]);
    }
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Jenis sekatan "${reasonToRemove}" dibuang.`
        : `Block reason "${reasonToRemove}" removed.`,
    });
  }
  function handleAddBlockRule(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!isStaff) return;
    if (!blockDate || blockEndHour <= blockStartHour) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila pilih tarikh dan pastikan jam tamat lebih besar daripada jam mula."
          : "Select a valid date and ensure end hour is after start hour.",
      });
      return;
    }
    const created: ScheduleBlockRule = {
      id: `blk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: blockDate,
      instructorId: blockInstructorId,
      startHour: blockStartHour,
      endHour: blockEndHour,
      reason: blockReason,
      note: blockNote.trim() || undefined,
    };
    setBlockRules((prev) => [created, ...prev]);
    setSelectedDate(blockDate);
    setBlockNote("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Sekatan (${blockReason}) disimpan untuk ${blockDate} (${formatHourLabel(
            blockStartHour
          )}-${formatHourLabel(
            blockEndHour
          )}). Tiada calon boleh menempah pada waktu ini.`
        : `Block (${blockReason}) saved for ${blockDate} (${formatHourLabel(
            blockStartHour
          )}-${formatHourLabel(blockEndHour)}).`,
    });
  }
  function handleStartEditBlockRule(rule: ScheduleBlockRule) {
    if (!isStaff) return;
    setEditingBlockId(rule.id);
    setEditBlockDate(rule.date);
    setEditBlockInstructorId(rule.instructorId);
    setEditBlockReason(rule.reason);
    setEditBlockStartHour(rule.startHour);
    setEditBlockEndHour(rule.endHour);
    setEditBlockNote(rule.note || "");
  }
  function handleSaveEditedBlockRule(ruleId: string) {
    if (!isStaff) return;
    if (!editBlockDate || editBlockEndHour <= editBlockStartHour) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila pastikan tarikh sah dan jam tamat lebih besar daripada jam mula."
          : "Ensure valid date and end hour greater than start hour.",
      });
      return;
    }
    setBlockRules((prev) =>
      prev.map((item) =>
        item.id === ruleId
          ? {
              ...item,
              date: editBlockDate,
              instructorId: editBlockInstructorId,
              reason: editBlockReason,
              startHour: editBlockStartHour,
              endHour: editBlockEndHour,
              note: editBlockNote.trim() || undefined,
            }
          : item
      )
    );
    setEditingBlockId(null);
    setStatusMsg({
      type: "ok",
      text: isBm ? "Sekatan jadual berjaya dikemaskini." : "Schedule block updated.",
    });
  }
  function handleRemoveBlockRule(ruleId: string) {
    if (!isStaff) return;
    if (editingBlockId === ruleId) setEditingBlockId(null);
    setBlockRules((prev) => prev.filter((r) => r.id !== ruleId));
  }
  function handleAddOpenSpecialSlot(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!isStaff) return;
    const targetInst = openInstructorId || sortedActiveInstructors[0]?.id || "";
    if (!openDate || !targetInst || openEndHour <= openStartHour) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila pilih tarikh, pengajar, dan julat jam yang sah."
          : "Select valid date, instructor, and time range.",
      });
      return;
    }
    const cap = Math.min(20, Math.max(1, Number(openMaxCapacity) || 20));
    const spanHours = openEndHour - openStartHour;
    const created: OpenSpecialSlot = {
      id: `open-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: openDate,
      instructorId: targetInst,
      licenseClass: openLicenseClass,
      trainingKind: openTrainingKind,
      startHour: openStartHour,
      endHour: openEndHour,
      maxCapacity: cap,
      note: openNote.trim() || undefined,
    };
    setOpenSpecialSlots((prev) => [created, ...prev]);
    setSelectedDate(openDate);
    setLicenseClass(openLicenseClass);
    setTrainingKind(openTrainingKind);
    setDurationHours(Math.min(6, Math.max(1, spanHours)));
    setOpenNote("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Slot khas ${openLicenseClass} (${openTrainingKind}) dibuka untuk ${resolveInstructorDisplay(
            targetInst
          )} pada ${openDate} (${formatHourLabel(openStartHour)}-${formatHourLabel(
            openEndHour
          )}, Maks ${cap} calon).`
        : `Special slot ${openLicenseClass} (${openTrainingKind}) opened for ${resolveInstructorDisplay(
            targetInst
          )} on ${openDate} (${formatHourLabel(openStartHour)}-${formatHourLabel(
            openEndHour
          )}, Max ${cap} candidates).`,
    });
  }
  function handleStartEditOpenSlot(slotItem: OpenSpecialSlot) {
    if (!isStaff) return;
    setEditingOpenSlotId(slotItem.id);
    setEditOpenDate(slotItem.date);
    setEditOpenInstructorId(slotItem.instructorId);
    setEditOpenLicenseClass(slotItem.licenseClass);
    setEditOpenTrainingKind(slotItem.trainingKind);
    setEditOpenStartHour(slotItem.startHour);
    setEditOpenEndHour(slotItem.endHour);
    setEditOpenMaxCapacity(slotItem.maxCapacity || 20);
    setEditOpenNote(slotItem.note || "");
  }
  function handleSaveEditedOpenSlot(slotId: string) {
    if (!isStaff) return;
    if (
      !editOpenDate ||
      !editOpenInstructorId ||
      editOpenEndHour <= editOpenStartHour
    ) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila pastikan tarikh, pengajar, dan julat jam sah."
          : "Ensure valid date, instructor, and time range.",
      });
      return;
    }
    const nextCap = Math.min(20, Math.max(1, Number(editOpenMaxCapacity) || 20));
    setOpenSpecialSlots((prev) =>
      prev.map((item) =>
        item.id === slotId
          ? {
              ...item,
              date: editOpenDate,
              instructorId: editOpenInstructorId,
              licenseClass: editOpenLicenseClass,
              trainingKind: editOpenTrainingKind,
              startHour: editOpenStartHour,
              endHour: editOpenEndHour,
              maxCapacity: nextCap,
              note: editOpenNote.trim() || undefined,
            }
          : item
      )
    );
    setEditingOpenSlotId(null);
    setStatusMsg({
      type: "ok",
      text: isBm ? "Slot khas berjaya dikemaskini." : "Special open slot updated.",
    });
  }
  function handleRemoveOpenSlot(slotId: string) {
    if (!isStaff) return;
    if (editingOpenSlotId === slotId) setEditingOpenSlotId(null);
    setOpenSpecialSlots((prev) => prev.filter((s) => s.id !== slotId));
  }
  function handleRequestKpp03Approval() {
    syncCurrentCandidateProfile({ kpp03ApprovalRequested: true });
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Permohonan pengesahan KPP03 dihantar kepada Staf (semakan baki pembayaran) bagi ${
            candidateFullNameInput.trim() || activeCandidateKey
          }. Tempahan KPP03 akan berjaya selepas Staf sahkan.`
        : `KPP03 approval request sent to Staff (payment balance check) for ${
            candidateFullNameInput.trim() || activeCandidateKey
          }. KPP03 booking succeeds once Staff approves.`,
    });
  }
  function handleApproveKpp03ForCandidate(targetKey: string) {
    if (!isStaff) return;
    setCandidateProfiles((prev) => {
      const existing = prev[targetKey] || {
        id: targetKey,
        fullName: targetKey,
        phone: "-",
        emergencyPhone: "",
        enrolledClasses: ["B2"],
        licenseClass: "B2",
        lLicenseStart: "",
        lLicenseEnd: "",
        lLicenseDatesByClass: {},
        hasTransport: false,
        kpp03ApprovedByStaff: false,
        kpp03ApprovalRequested: false,
      };
      return {
        ...prev,
        [targetKey]: {
          ...existing,
          kpp03ApprovedByStaff: true,
          kpp03ApprovalRequested: false,
        },
      };
    });
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Tempahan KPP03 disahkan oleh Staf untuk calon ${targetKey}. Permohonan tempahan KPP03 kini boleh diteruskan & berjaya.`
        : `KPP03 booking approved by Staff for candidate ${targetKey}. KPP03 booking can now proceed.`,
    });
  }
  function handlePrepareBookingReminder(info: {
    bookingId: string;
    date: string;
    startTime: string;
    endTime: string;
    durationHours: number;
    instructorName: string;
    candidateName: string;
    candidatePhone: string;
    kind: string;
    isTransport: boolean;
  }) {
    if (info.candidatePhone && info.candidatePhone !== "-") {
      setWaPhone(info.candidatePhone);
    }
    if (info.isTransport) {
      setWaTargetMode("TRANSPORT");
      const transportText = isBm
        ? `Peringatan Pengangkutan PLMR4U (${activeTransportName} ${activeTransportPhoneRaw}): Pengambilan calon ${
            info.candidateName
          } (Tel: ${info.candidatePhone || "-"}) bagi ${info.kind} (${
            info.instructorName
          }) pada ${info.date} jam ${info.startTime}-${info.endTime} (${
            info.durationHours
          }j).`
        : `PLMR4U Transport Reminder (${activeTransportName} ${activeTransportPhoneRaw}): Candidate ${
            info.candidateName
          } (Tel: ${info.candidatePhone || "-"}) pickup for ${info.kind} (${
            info.instructorName
          }) on ${info.date} at ${info.startTime}-${info.endTime} (${
            info.durationHours
          }h).`;
      setWaMessage(transportText);
    } else {
      setWaTargetMode("CANDIDATE");
      const candText = isBm
        ? `Peringatan Jadual Calon PLMR4U (${info.candidateName} • ${
            info.candidatePhone || "-"
          }): Kelas ${info.kind} bersama ${info.instructorName} pada ${
            info.date
          } jam ${info.startTime}-${info.endTime} (${info.durationHours}j).`
        : `PLMR4U Candidate Reminder (${info.candidateName} • ${
            info.candidatePhone || "-"
          }): ${info.kind} class with ${info.instructorName} on ${
            info.date
          } at ${info.startTime}-${info.endTime} (${info.durationHours}h).`;
      setWaMessage(candText);
    }
    setLastBookedReminder({
      bookingId: info.bookingId,
      date: info.date,
      startTime: info.startTime,
      endTime: info.endTime,
      durationHours: info.durationHours,
      instructorName: info.instructorName,
      candidateName: info.candidateName,
      candidatePhone: info.candidatePhone,
      kind: info.kind,
      isTransport: info.isTransport,
    });
  }
  function openMcAndCancelPopup(
    booking: BookingRow,
    _defaultTab: "MC" | "DIRECT_CANCEL" = "MC"
  ) {
    setStatusMsg(null);
    setCancelTargetBooking(booking);
    setAdminSelectedBookingId(booking.id);
    setCancelMode("MC");
    setShowDocPreview(true);
    const existingSubs = mcSubmissionsByBookingId[booking.id] || [];
    const latestSub = existingSubs[0] || null;
    setSelectedMcSubmissionId(latestSub?.id || "");
    setMcDocName(latestSub?.fileName || mcDocsByBookingId[booking.id] || "");
    setMcDocPreviewUrl(latestSub?.fileUrl || "");
    setMcDocMimeType(latestSub?.mimeType || "");
    setMcNote(latestSub?.note || mcNotesByBookingId[booking.id] || "");
  }
  function handleAddInstructor(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!isSuperadmin) return;
    const cleanName = newInstName.trim().toUpperCase();
    const cleanIc = newInstIc.trim();
    if (!cleanName || !cleanIc) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila masukkan nama cikgu dan no. IC pengajar."
          : "Please enter instructor name and IC number.",
      });
      return;
    }
    const created: InstructorRecord = {
      id: `inst-${Date.now()}`,
      name: cleanName,
      ic: cleanIc,
      spim: parseCsvTags(newInstSpim),
      qti: parseCsvTags(newInstQti),
      kpp: parseCsvTags(newInstKpp),
      vocational: parseCsvTags(newInstVocational),
      rating: 5.0,
      startHour: newInstStartHour,
      endHour: 17,
      breakStartHour: 13,
      breakEndHour: 14,
      otEnabledByAdmin: false,
      isActive: true,
    };
    setInstructorRecords((prev) =>
      deduplicateInstructorsByName([
        ...prev.filter((item) => item.name.toUpperCase() !== cleanName),
        created,
      ])
    );
    setAddedInstructorRecords((prev) => [
      ...prev.filter((item) => item.name.toUpperCase() !== cleanName),
      created,
    ]);
    setRemovedInstructorIds((prev) => prev.filter((id) => id !== created.id));
    setNewInstName("");
    setNewInstIc("");
    setNewInstQti("");
    setNewInstKpp("");
    setNewInstVocational("");
    setNewInstStartHour(8);
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Pengajar "${created.name}" berjaya ditambah & disimpan.`
        : `Instructor "${created.name}" added and saved.`,
    });
  }
  function handleRemoveInstructor(instId: string) {
    if (!isSuperadmin) return;
    const target = instructorRecordMap.get(instId);
    const matchingIds = instructorRecords
      .filter(
        (rec) =>
          rec.id === instId ||
          (target &&
            rec.name.trim().toUpperCase() === target.name.trim().toUpperCase())
      )
      .map((rec) => rec.id);
    setRemovedInstructorIds((prev) =>
      Array.from(new Set([...prev, instId, ...matchingIds]))
    );
    setAddedInstructorRecords((prev) =>
      prev.filter(
        (rec) =>
          rec.id !== instId &&
          !matchingIds.includes(rec.id) &&
          (!target ||
            rec.name.trim().toUpperCase() !== target.name.trim().toUpperCase())
      )
    );
    setInstructorRecords((prev) =>
      prev.map((item) =>
        item.id === instId || matchingIds.includes(item.id)
          ? { ...item, isActive: false }
          : item
      )
    );
    if (
      selectedInstructorId === instId ||
      matchingIds.includes(selectedInstructorId)
    ) {
      setSelectedInstructorId("");
      setSelectedSlotStart("");
    }
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Pengajar "${target?.name || instId}" telah dibuang secara kekal.`
        : `Instructor "${target?.name || instId}" permanently removed.`,
    });
  }
  function handleToggleInstructorOt(instId: string) {
    if (!isStaff) return;
    setInstructorRecords((prev) =>
      prev.map((item) =>
        item.id === instId
          ? { ...item, otEnabledByAdmin: !item.otEnabledByAdmin }
          : item
      )
    );
  }
  function isSlotAvailableForInstructor(
    inst: InstructorRecord,
    targetDate: string,
    slot: TimeSlotItem
  ): boolean {
    if (slot.isBreak) return false;
    const blockRule = findBlockRuleForSlot(inst, targetDate, slot.hourNum);
    if (blockRule) return false;
    const openSlot = findOpenSlotForHour(inst, targetDate, slot.hourNum);
    if (!isInstructorView && !isStaff && hasSpecialSlotRestrictionOnDate) {
      const clsUpper = licenseClass.trim().toUpperCase();
      const kindUpper = trainingKind.trim().toUpperCase();
      const matchesSelectedSpecial =
        openSlot &&
        openSlot.licenseClass.trim().toUpperCase() === clsUpper &&
        openSlot.trainingKind.trim().toUpperCase() === kindUpper;
      if (!matchesSelectedSpecial) return false;
    }
    const bookedCount = findBookingsInSlot(inst, targetDate, slot).length;
    const cap = getSlotCapacity(inst, targetDate, slot);
    if (openSlot) {
      return bookedCount < cap;
    }
    if (bookedCount >= cap) return false;
    if (slot.isOt) return Boolean(inst.otEnabledByAdmin);
    const inShift =
      slot.hourNum >= inst.startHour && slot.hourNum < inst.endHour;
    return inShift;
  }
  function hasEnoughHoursFromSlot(
    inst: InstructorRecord,
    targetDate: string,
    slotIndex: number,
    overrideDuration?: number
  ): boolean {
    const reqDuration = overrideDuration || durationHours;
    if (reqDuration <= 1) {
      const firstSlot = ALL_SLOTS[slotIndex];
      return Boolean(
        firstSlot && isSlotAvailableForInstructor(inst, targetDate, firstSlot)
      );
    }
    for (let offset = 0; offset < reqDuration; offset++) {
      const target = ALL_SLOTS[slotIndex + offset];
      if (!target || !isSlotAvailableForInstructor(inst, targetDate, target)) {
        return false;
      }
    }
    return true;
  }
  function handleSelectSlotFromGrid(
    inst: InstructorRecord,
    _targetDate: string,
    slot: TimeSlotItem,
    openSlot: OpenSpecialSlot | null
  ) {
    setSelectedInstructorId(inst.id);
    setSelectedSlotStart(slot.start);
    if (openSlot) {
      const nextCls = normalizeClassCode(openSlot.licenseClass) || "B2";
      setLicenseClass(nextCls);
      setEnrolledClasses((prev) =>
        Array.from(new Set([...prev, nextCls])).slice(0, 2)
      );
      const nextKind =
        !isStaff &&
        openSlot.trainingKind.toUpperCase() === "KPP02" &&
        candidateHoursSummary.isKpp02QuotaExhausted
          ? "KPP03"
          : openSlot.trainingKind;
      setTrainingKind(nextKind);
      const spanFromStart = Math.max(1, openSlot.endHour - slot.hourNum);
      setDurationHours(Math.min(6, spanFromStart));
    }
  }
  async function finalizeCancelBooking(booking: BookingRow) {
    setCancellingBookingId(booking.id);
    setStatusMsg(null);
    let dbWarning = "";
    if (UUID_REGEX.test(booking.id)) {
      try {
        const { error } = await supabase
          .from("bookings")
          .update({ status: "CANCELLED" })
          .eq("id", booking.id);
        if (error) {
          dbWarning = error.message;
        }
      } catch (err) {
        dbWarning =
          err instanceof Error ? err.message : "RLS update blocked";
      }
    }
    setCancelledBookingIds((prev) =>
      prev.includes(booking.id) ? prev : [...prev, booking.id]
    );
    setLocalBookings((prev) => {
      const exists = prev.some((item) => item.id === booking.id);
      if (exists) {
        return prev.map((item) =>
          item.id === booking.id ? { ...item, status: "CANCELLED" } : item
        );
      }
      return [{ ...booking, status: "CANCELLED" }, ...prev];
    });
    setPendingMcBookingIds((prev) => {
      const copy = { ...prev };
      delete copy[booking.id];
      return copy;
    });
    setCancellingBookingId(null);
    setCancelTargetBooking(null);
    setMcDocName("");
    setMcDocPreviewUrl("");
    setMcDocMimeType("");
    setMcNote("");
    const baseOkText = isBm
      ? `Tempahan kelas pada ${booking.booking_date} (${booking.start_time.slice(
          0,
          5
        )}) telah dibatalkan & jam belajar dikemaskini.`
      : `Class booking on ${booking.booking_date} (${booking.start_time.slice(
          0,
          5
        )}) has been cancelled & learning hours updated.`;
    setStatusMsg({
      type: "ok",
      text: dbWarning
        ? `${baseOkText} (Dikemaskini dalam portal semasa; nota DB: ${dbWarning})`
        : baseOkText,
    });
    onBookingCreated();
  }
  function handleInitiateCancelBooking(booking: BookingRow) {
    setStatusMsg(null);
    openMcAndCancelPopup(booking, "MC");
  }
  function handleMcFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setMcDocName(f.name);
    setMcDocMimeType(f.type || "application/octet-stream");
    try {
      const objectUrl = URL.createObjectURL(f);
      setMcDocPreviewUrl(objectUrl);
      setShowDocPreview(true);
    } catch {
      setMcDocPreviewUrl("");
    }
  }
  function handleSubmitMcRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTargetBooking) return;
    const docLabel =
      mcDocName.trim() ||
      mcNote.trim() ||
      (isBm
        ? "Permohonan Batal / MC / Surat Khas"
        : "Cancel / MC / Special Letter Request");
    const noteTrim = mcNote.trim();
    const newSub: McSubmissionRecord = {
      id: `mc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      bookingId: cancelTargetBooking.id,
      submittedAt: new Date().toLocaleTimeString("ms-MY", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      fileName: docLabel,
      fileUrl: mcDocPreviewUrl,
      mimeType: mcDocMimeType,
      note: noteTrim,
    };
    setMcSubmissionsByBookingId((prev) => {
      const existing = prev[cancelTargetBooking.id] || [];
      return {
        ...prev,
        [cancelTargetBooking.id]: [newSub, ...existing],
      };
    });
    setSelectedMcSubmissionId(newSub.id);
    setMcDocsByBookingId((prev) => ({
      ...prev,
      [cancelTargetBooking.id]: docLabel,
    }));
    if (noteTrim) {
      setMcNotesByBookingId((prev) => ({
        ...prev,
        [cancelTargetBooking.id]: noteTrim,
      }));
    }
    setPendingMcBookingIds((prev) => ({
      ...prev,
      [cancelTargetBooking.id]: true,
    }));
    setAdminSelectedBookingId(cancelTargetBooking.id);
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Permohonan batal / MC (${docLabel}) disimpan & dihantar ke Staf.`
        : `Cancel / MC request (${docLabel}) saved & sent to Staff.`,
    });
    setCancelTargetBooking(null);
  }
  function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!reviewInstructorId) return;
    if (onUpdateInstructorRating) {
      onUpdateInstructorRating(reviewInstructorId, reviewStars);
    }
    setInstructorRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== reviewInstructorId) return rec;
        const nextAvg = Number(((rec.rating + reviewStars) / 2).toFixed(1));
        return { ...rec, rating: nextAvg };
      })
    );
    if (onAddReviewToSuperadmin) {
      onAddReviewToSuperadmin({
        instructorId: reviewInstructorId,
        instructorName: resolveInstructorDisplay(reviewInstructorId),
        candidateId: candidateFullNameInput.trim() || candidateId || "",
        stars: reviewStars,
        comment: reviewComment.trim(),
      });
    }
    setReviewComment("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? "Penilaian / ulasan berjaya dihantar."
        : "Review submitted successfully.",
    });
  }
  function handleSubmitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!complaintTitle.trim() && !complaintDetails.trim()) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila isi tajuk atau butiran aduan."
          : "Please enter complaint title or details.",
      });
      return;
    }
    const combinedMessage =
      [complaintTitle.trim(), complaintDetails.trim()]
        .filter(Boolean)
        .join(" - ") ||
      (isBm ? "Aduan Jadual / Perkhidmatan" : "Schedule / Service Complaint");
    if (onAddComplaintToSuperadmin) {
      const payload = {
        candidateId: candidateFullNameInput.trim() || candidateId || "",
        message: combinedMessage,
        complaint: combinedMessage,
        description: combinedMessage,
        notes: combinedMessage,
        text: combinedMessage,
        body: combinedMessage,
      } as unknown as Omit<CandidateComplaintItem, "id" | "createdAt">;
      onAddComplaintToSuperadmin(payload);
    }
    setComplaintTitle("");
    setComplaintDetails("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? "Aduan berjaya dihantar ke ruang aduan."
        : "Complaint submitted.",
    });
  }
  function getActiveReminderPhone(): string {
    if (waTargetMode === "TRANSPORT") {
      return activeTransportPhoneNormalized;
    }
    return normalizePhoneForWa(waPhone || candidatePhoneInput);
  }
  function buildWhatsAppHref(
    customPhone?: string,
    customMessage?: string
  ): string {
    const targetPhone = customPhone || getActiveReminderPhone();
    const targetMsg = customMessage || waMessage;
    return formatWhatsAppUrl(targetPhone, targetMsg);
  }
  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!selectedInstructorId || !selectedSlotStart || !selectedDate) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila pilih tarikh, pengajar, dan slot masa dahulu."
          : "Please select date, instructor, and time slot first.",
      });
      return;
    }
    const activeTrainingKind =
      !isStaff &&
      !isInstructorView &&
      trainingKind.toUpperCase() === "KPP02" &&
      candidateHoursSummary.isKpp02QuotaExhausted
        ? "KPP03"
        : trainingKind;
    if (activeTrainingKind !== trainingKind) {
      setTrainingKind(activeTrainingKind);
    }
    if (
      !isStaff &&
      !isInstructorView &&
      activeTrainingKind.toUpperCase() === "KPP03" &&
      !activeProfile.kpp03ApprovedByStaff
    ) {
      syncCurrentCandidateProfile({ kpp03ApprovalRequested: true });
      setShowKpp03ApprovalModal(true);
      return;
    }
    const startHourNum = Number(selectedSlotStart.split(":")[0]);
    const slotObj = ALL_SLOTS.find((s) => s.start === selectedSlotStart);
    const instObj = instructorRecordMap.get(selectedInstructorId);
    const matchingOpenSlot = instObj
      ? findOpenSlotForHour(instObj, selectedDate, startHourNum)
      : null;
    const effectiveDuration = matchingOpenSlot
      ? Math.max(1, matchingOpenSlot.endHour - startHourNum)
      : durationHours;
    const endHourNum = startHourNum + effectiveDuration;
    if (endHourNum > 19) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? `Tempoh ${effectiveDuration} jam melebihi had slot harian.`
          : `${effectiveDuration}-hour session exceeds daily slot limit.`,
      });
      return;
    }
    if (
      slotObj &&
      instObj &&
      !isSlotAvailableForInstructor(instObj, selectedDate, slotObj)
    ) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Slot ini telah penuh / ditempah, disekat oleh Staf, atau tidak dibuka untuk kelas ini."
          : "This slot is already booked/full, blocked by Staff, or not open for this class.",
      });
      return;
    }
    const endHourStr = `${String(endHourNum).padStart(2, "0")}:00`;
    const effectiveKindTag = matchingOpenSlot
      ? `${matchingOpenSlot.licenseClass} ${activeTrainingKind}`
      : activeTrainingKind;
    const combinedKind = `${effectiveKindTag} (${licenseClass})`;
    const resolvedInstructorUuid = resolveDbUuid(
      selectedInstructorId,
      instructors,
      instructorRecords
    );
    const effectiveEnrollmentId =
      enrollmentId ||
      enrollments.find((x) => x.candidate_id === candidateId)?.id ||
      null;
    const effectiveCandidateId =
      candidateId ||
      enrollments.find((x) => x.id === effectiveEnrollmentId)?.candidate_id ||
      null;
    const recordedCandidateName =
      candidateFullNameInput.trim() ||
      activeProfile.fullName ||
      (effectiveCandidateId && enrollmentNameMap.get(effectiveCandidateId)) ||
      (effectiveEnrollmentId && enrollmentNameMap.get(effectiveEnrollmentId)) ||
      effectiveCandidateId ||
      (isBm ? "Calon berdaftar" : "Registered candidate");
    const recordedCandidatePhone =
      candidatePhoneInput.trim() || activeProfile.phone || "-";
    const newLocalId = `local-bk-${selectedDate}-${selectedSlotStart}-${Date.now()}`;
    const hasTransportFlag = Boolean(
      isTransportCandidate || activeProfile.hasTransport
    );
    const optimisticRow: BookingRow = {
      id: newLocalId,
      enrollment_id: effectiveEnrollmentId || "",
      candidate_id: effectiveCandidateId || "",
      instructor_id: selectedInstructorId,
      booking_kind: combinedKind,
      booking_date: selectedDate,
      start_time: `${selectedSlotStart}:00`,
      end_time: `${endHourStr}:00`,
      duration_hours: effectiveDuration,
      status: "CONFIRMED",
    };
    const canInsertToDb =
      Boolean(
        effectiveEnrollmentId && UUID_REGEX.test(String(effectiveEnrollmentId))
      ) &&
      Boolean(
        effectiveCandidateId && UUID_REGEX.test(String(effectiveCandidateId))
      );
    setLocalBookings((prev) => [optimisticRow, ...prev]);
    setBookingMetaById((prev) => ({
      ...prev,
      [newLocalId]: {
        fullName: recordedCandidateName,
        phone: recordedCandidatePhone,
        emergencyPhone:
          emergencyPhoneInput.trim() || activeProfile.emergencyPhone || "",
        licenseClass,
        hasTransport: hasTransportFlag,
        candidateKey: activeCandidateKey,
      },
    }));
    syncCurrentCandidateProfile({
      fullName: recordedCandidateName,
      phone:
        recordedCandidatePhone !== "-"
          ? recordedCandidatePhone
          : activeProfile.phone,
      emergencyPhone:
        emergencyPhoneInput.trim() || activeProfile.emergencyPhone || "",
      licenseClass,
      lLicenseStart: lLicenseStartInput,
      lLicenseEnd: lLicenseEndInput,
      hasTransport: hasTransportFlag,
    });
    if (hasTransportFlag) {
      setTransportBookingIds((prev) => ({ ...prev, [newLocalId]: true }));
    }
    const instDisplayName = resolveInstructorDisplay(selectedInstructorId);
    handlePrepareBookingReminder({
      bookingId: newLocalId,
      date: selectedDate,
      startTime: selectedSlotStart,
      endTime: endHourStr,
      durationHours: effectiveDuration,
      instructorName: instDisplayName,
      candidateName: recordedCandidateName,
      candidatePhone: recordedCandidatePhone,
      kind: combinedKind,
      isTransport: hasTransportFlag,
    });
    if (!canInsertToDb) {
      setStatusMsg({
        type: "ok",
        text: isBm
          ? `Tempahan berjaya direkodkan untuk ${recordedCandidateName} (${recordedCandidatePhone}) • ${selectedDate} ${selectedSlotStart}-${endHourStr} (${effectiveDuration}j ${combinedKind}${
              hasTransportFlag ? ` • TRANSPORT (${activeTransportName})` : ""
            }).`
          : `Booking recorded for ${recordedCandidateName} (${recordedCandidatePhone}) • ${selectedDate} ${selectedSlotStart}-${endHourStr} (${effectiveDuration}h ${combinedKind}${
              hasTransportFlag ? ` • TRANSPORT (${activeTransportName})` : ""
            }).`,
      });
      setSelectedSlotStart("");
      return;
    }
    setSubmitting(true);
    let savedId = newLocalId;
    let savedInstId = selectedInstructorId;
    try {
      const { data, error } = await supabase
        .from("bookings")
        .insert({
          enrollment_id: effectiveEnrollmentId,
          candidate_id: effectiveCandidateId,
          instructor_id: resolvedInstructorUuid,
          booking_kind: combinedKind,
          booking_date: selectedDate,
          start_time: `${selectedSlotStart}:00`,
          end_time: `${endHourStr}:00`,
          duration_hours: effectiveDuration,
          status: "CONFIRMED",
        })
        .select()
        .single();
      if (!error && data?.id) {
        savedId = data.id;
        savedInstId = data.instructor_id || selectedInstructorId;
      }
    } catch {
      // Kekalkan rekod lokal jika jadual DB disekat RLS
    }
    setSubmitting(false);
    setLocalBookings((prev) =>
      prev.map((row) =>
        row.id === newLocalId
          ? { ...row, id: savedId, instructor_id: savedInstId }
          : row
      )
    );
    if (savedId !== newLocalId) {
      setBookingMetaById((prev) => {
        const copy = {
          ...prev,
          [savedId]: {
            fullName: recordedCandidateName,
            phone: recordedCandidatePhone,
            emergencyPhone:
              emergencyPhoneInput.trim() || activeProfile.emergencyPhone || "",
            licenseClass,
            hasTransport: hasTransportFlag,
            candidateKey: activeCandidateKey,
          },
        };
        delete copy[newLocalId];
        return copy;
      });
      if (hasTransportFlag) {
        setTransportBookingIds((prev) => {
          const copy = { ...prev, [savedId]: true };
          delete copy[newLocalId];
          return copy;
        });
      }
    }
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Tempahan berjaya direkodkan untuk ${recordedCandidateName} (${recordedCandidatePhone}) • ${selectedDate} ${selectedSlotStart}-${endHourStr} (${effectiveDuration}j ${combinedKind}${
            hasTransportFlag ? ` • TRANSPORT (${activeTransportName})` : ""
          }).`
        : `Booking recorded for ${recordedCandidateName} (${recordedCandidatePhone}) • ${selectedDate} ${selectedSlotStart}-${endHourStr} (${effectiveDuration}h ${combinedKind}${
            hasTransportFlag ? ` • TRANSPORT (${activeTransportName})` : ""
          }).`,
    });
    setSelectedSlotStart("");
    onBookingCreated();
  }
  function renderSlotGridForDate(inst: InstructorRecord, targetDate: string) {
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
        {ALL_SLOTS.map((slot, idx) => {
          const bookedRows = findBookingsInSlot(inst, targetDate, slot);
          const bookedCount = bookedRows.length;
          const blockRule = findBlockRuleForSlot(inst, targetDate, slot.hourNum);
          const openSlot = findOpenSlotForHour(inst, targetDate, slot.hourNum);
          const slotAllowed = isSlotAvailableForInstructor(inst, targetDate, slot);
          const enoughHours = hasEnoughHoursFromSlot(inst, targetDate, idx);
          const capacity = getSlotCapacity(inst, targetDate, slot);
          const isMulti = Boolean(openSlot) || capacity > 1;
          const isSelected =
            !isInstructorView &&
            selectedInstructorId === inst.id &&
            selectedSlotStart === slot.start;
          const firstMeta =
            bookedRows.length > 0 ? resolveCandidateMeta(bookedRows[0]) : null;
          const slotHasTransport =
            bookedRows.some((r) =>
              Boolean(
                transportBookingIds[r.id] || resolveCandidateMeta(r).hasTransport
              )
            ) ||
            (!isInstructorView && isTransportCandidate && slotAllowed);
          const slotLabel = isBm ? slot.labelBm : slot.labelEn;
          const slotSub = isBm ? slot.subBm : slot.subEn;
          if (slot.isBreak) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-rose-900">
                  {slotLabel}
                </div>
                <div className="text-xs text-rose-700">{slotSub}</div>
                <div className="mt-1 text-xs font-bold text-rose-700">
                  {isBm ? "Waktu rehat" : "Break time"}
                </div>
              </div>
            );
          }
          if (blockRule) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-rose-300 bg-rose-100 p-3 text-center text-rose-950"
              >
                <div className="text-xs font-extrabold">{slotLabel}</div>
                <div className="text-xs opacity-85">{slotSub}</div>
                <div className="mt-1 inline-block rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                  {isBm
                    ? `Disekat: ${blockRule.reason}`
                    : `Blocked: ${blockRule.reason}`}
                </div>
                {blockRule.note && (
                  <div className="mt-0.5 text-[10px] font-bold text-rose-900">
                    {blockRule.note}
                  </div>
                )}
              </div>
            );
          }
          if (!isMulti && bookedCount > 0) {
            const isRowTransport = bookedRows.some((r) =>
              Boolean(
                transportBookingIds[r.id] || resolveCandidateMeta(r).hasTransport
              )
            );
            return (
              <div
                key={slot.start}
                className={`rounded-xl border p-3 text-center ${
                  isRowTransport
                    ? "border-yellow-500 bg-yellow-100 text-yellow-950"
                    : "border-rose-300 bg-rose-50 text-rose-950"
                }`}
              >
                <div className="text-xs font-extrabold">{slotLabel}</div>
                <div className="text-xs opacity-85">{slotSub}</div>
                <div className="mt-1 inline-block rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                  {isBm
                    ? `Ditempah (${bookedRows[0]?.duration_hours || 1}j)`
                    : `Booked (${bookedRows[0]?.duration_hours || 1}h)`}
                </div>
                <div className="mt-0.5 text-[11px] font-bold opacity-90">
                  {bookedRows[0]?.booking_kind}
                </div>
                {firstMeta && (
                  <div className="mt-1 space-y-0.5 text-[10px] font-extrabold text-indigo-950">
                    <div className="truncate">{firstMeta.fullName}</div>
                    {firstMeta.phone && firstMeta.phone !== "-" && (
                      <div className="font-mono text-slate-700">
                        {firstMeta.phone}
                      </div>
                    )}
                  </div>
                )}
                {isRowTransport && (
                  <div className="mt-0.5 inline-block rounded bg-yellow-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-yellow-950">
                    Transport
                  </div>
                )}
              </div>
            );
          }
          if (isMulti && bookedCount >= capacity) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-center text-rose-950"
              >
                <div className="text-xs font-extrabold">{slotLabel}</div>
                <div className="text-xs opacity-85">{slotSub}</div>
                <div className="mt-1 inline-block rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                  {isBm
                    ? `Penuh (${bookedCount}/${capacity})`
                    : `Full (${bookedCount}/${capacity})`}
                </div>
                <div className="mt-0.5 text-[11px] font-bold opacity-90">
                  {openSlot
                    ? `${openSlot.licenseClass} ${openSlot.trainingKind}`
                    : ""}
                </div>
              </div>
            );
          }
          if (!slotAllowed && bookedCount === 0) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-slate-200 bg-slate-100 p-3 text-center opacity-75"
              >
                <div className="text-xs font-bold text-slate-500">
                  {slotLabel}
                </div>
                <div className="text-xs text-slate-400">{slotSub}</div>
                <div className="mt-1 text-xs font-semibold text-slate-500">
                  {openSlot
                    ? `${openSlot.licenseClass} ${openSlot.trainingKind}`
                    : slot.isOt
                    ? isBm
                      ? "OT ditutup"
                      : "OT closed"
                    : isBm
                    ? "Di luar waktu kerja atau slot tidak dibuka"
                    : "Outside shift or slot not open"}
                </div>
              </div>
            );
          }
          if (!enoughHours) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50 p-3 text-center opacity-70"
              >
                <div className="text-xs font-bold text-slate-400">
                  {slotLabel}
                </div>
                <div className="text-xs text-slate-400">{slotSub}</div>
                <div className="mt-1 text-xs font-semibold text-slate-400">
                  {isBm ? "Jam tidak mencukupi" : "Not enough hours"}
                </div>
              </div>
            );
          }
          const specialSpanFromStart = openSlot
            ? Math.max(1, openSlot.endHour - slot.hourNum)
            : durationHours;
          return (
            <button
              key={slot.start}
              type="button"
              onClick={() =>
                handleSelectSlotFromGrid(inst, targetDate, slot, openSlot)
              }
              className={`rounded-xl border p-3 text-center ${
                isSelected
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : slotHasTransport
                  ? "border-yellow-400 bg-yellow-100 text-yellow-950"
                  : openSlot
                  ? "border-sky-400 bg-sky-50 text-sky-950"
                  : "border-emerald-300 bg-emerald-50 text-emerald-950"
              }`}
            >
              <div className="text-xs font-extrabold">{slotLabel}</div>
              <div className="text-xs opacity-85">{slotSub}</div>
              <div className="mt-1 text-xs font-bold">
                {openSlot
                  ? isBm
                    ? `${openSlot.licenseClass} ${openSlot.trainingKind} • ${bookedCount}/${capacity} calon (${specialSpanFromStart}j)`
                    : `${openSlot.licenseClass} ${openSlot.trainingKind} • ${bookedCount}/${capacity} candidates (${specialSpanFromStart}h)`
                  : isBm
                  ? `Tempah (${durationHours}j)`
                  : `Book (${durationHours}h)`}
              </div>
              {slotHasTransport && !isSelected && (
                <div className="mt-0.5 text-[10px] font-extrabold uppercase text-amber-900">
                  {isBm ? "Calon transport" : "Transport candidate"}
                </div>
              )}
            </button>
          );
        })}
      </div>
    );
  }
  const popupBookingObj =
    cancelTargetBooking ||
    activeBookingsList.find((b) => b.id === adminSelectedBookingId) ||
    activeBookingsList[0] ||
    null;
  const popupBookingSubmissions = popupBookingObj
    ? mcSubmissionsByBookingId[popupBookingObj.id] || []
    : [];
  const activeMcSubmission =
    popupBookingSubmissions.find((s) => s.id === selectedMcSubmissionId) ||
    popupBookingSubmissions[0] ||
    null;
  const displayedDocName =
    activeMcSubmission?.fileName ||
    mcDocName.trim() ||
    (popupBookingObj ? mcDocsByBookingId[popupBookingObj.id] : "") ||
    "";
  const displayedDocUrl = activeMcSubmission?.fileUrl || mcDocPreviewUrl || "";
  const displayedDocMime =
    activeMcSubmission?.mimeType || mcDocMimeType || "";
  const displayedDocNote =
    activeMcSubmission?.note ||
    mcNote.trim() ||
    (popupBookingObj ? mcNotesByBookingId[popupBookingObj.id] : "") ||
    "";
  const portalCategories: {
    id: PortalLoginCategory;
    labelBm: string;
    labelEn: string;
  }[] = [
    { id: "CALON_PLMR", labelBm: "Calon PLMR", labelEn: "PLMR Candidate" },
    { id: "RAKAN_NIAGA", labelBm: "Rakan Niaga", labelEn: "Business Partner" },
    { id: "PENGAJAR", labelBm: "Pengajar", labelEn: "Instructor" },
    { id: "STAF", labelBm: "Staf", labelEn: "Staff" },
  ];
  const availableClassChoices = useMemo(() => {
    const base = enrolledClasses.length > 0 ? enrolledClasses : [licenseClass];
    return Array.from(new Set(base.map(normalizeClassCode).filter(Boolean))).slice(
      0,
      2
    );
  }, [enrolledClasses, licenseClass]);
  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            {isBm ? "KATEGORI AKSES PORTAL:" : "PORTAL ACCESS CATEGORY:"}
          </span>
          {portalCategories.map((cat) => {
            const active = selectedPortalCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedPortalCategory(cat.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
              >
                {isBm ? cat.labelBm : cat.labelEn}
              </button>
            );
          })}
        </div>
        {!isInstructorView && (
          <button
            type="button"
            onClick={() => {
              const nextTransport = !isTransportCandidate;
              setIsTransportCandidate(nextTransport);
              syncCurrentCandidateProfile({ hasTransport: nextTransport });
              if (nextTransport) {
                setWaTargetMode("TRANSPORT");
              } else {
                setWaTargetMode("CANDIDATE");
              }
            }}
            className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold ${
              isTransportCandidate
                ? "border-yellow-500 bg-yellow-300 text-yellow-950"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {isTransportCandidate
              ? isBm
                ? `CALON TRANSPORT (AKTIF • ${activeTransportName.toUpperCase()})`
                : `TRANSPORT CANDIDATE (ACTIVE • ${activeTransportName.toUpperCase()})`
              : isBm
              ? "Pilihan transport (tidak aktif)"
              : "Transport option (off)"}
          </button>
        )}
      </div>
      {!isInstructorView && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            lLicenseAlert.level === "EXPIRED"
              ? "border-rose-400 bg-rose-100 text-rose-950"
              : lLicenseAlert.level === "EXPIRING_SOON"
              ? "border-amber-400 bg-amber-100 text-amber-950"
              : lLicenseAlert.level === "VALID"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : "border-slate-300 bg-slate-100 text-slate-800"
          }`}
        >
          {lLicenseAlert.text}
        </div>
      )}
      {!isInstructorView && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-950">
                {isBm
                  ? "MAKLUMAT CALON, TEMPOH LESEN L & RINGKASAN JAM BELAJAR"
                  : "CANDIDATE INFO, L-LICENSE DATES & LEARNING HOURS SUMMARY"}
              </h2>
              <p className="mt-1 text-xs font-normal text-slate-600">
                {isBm
                  ? "Kuota: B FULL 15j (KPP02 10j, KPP03 5j) • B2 16j (KPP02 10j, KPP03 6j) • D & DA 16j (KPP02 6j, KPP03 10j) • LORI 12j (KPP02 3j, KPP03 9j)."
                  : "Quotas: B FULL 15h (KPP02 10h, KPP03 5h) • B2 16h (KPP02 10h, KPP03 6h) • D & DA 16h (KPP02 6h, KPP03 10h) • LORI 12h (KPP02 3h, KPP03 9h)."}
              </p>
            </div>
            {isStaff && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-extrabold uppercase text-indigo-950">
                  {isBm ? "BUKA PORTAL CALON:" : "OPEN CANDIDATE PORTAL:"}
                </label>
                <select
                  value={activeCandidateKey}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setCandidateId(nextKey);
                    setEnrollmentId(nextKey);
                  }}
                  className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-950"
                >
                  {Object.values(candidateProfiles).map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.fullName || prof.id} (
                      {(prof.enrolledClasses && prof.enrolledClasses.length > 0
                        ? prof.enrolledClasses.join(" + ")
                        : prof.licenseClass) || "B2"}
                      )
                    </option>
                  ))}
                  {!candidateProfiles[activeCandidateKey] && (
                    <option value={activeCandidateKey}>{activeCandidateKey}</option>
                  )}
                </select>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wide text-indigo-950">
                {isBm
                  ? "PILIH KELAS AKTIF (1 ATAU 2 KELAS DIDAFTAR)"
                  : "SELECT ACTIVE CLASS (1 OR 2 ENROLLED CLASSES)"}
              </div>
              <div className="mt-0.5 text-xs font-normal text-indigo-900">
                {isBm
                  ? availableClassChoices.length > 1
                    ? `Calon berdaftar 2 kelas (${availableClassChoices.join(
                        " & "
                      )}). Pilih kelas aktif untuk menyemak tempoh Lesen L dan jam KPP02 & KPP03.`
                    : "Pilih kelas aktif untuk memaparkan tarikh Lesen L dan kiraan jam belajar mengikut kelas."
                  : availableClassChoices.length > 1
                  ? `Candidate enrolled in 2 classes (${availableClassChoices.join(
                      " & "
                    )}). Choose active class to inspect L-License dates and KPP02/KPP03 hours.`
                  : "Choose active class to display L-License dates and class-specific learning hours."}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {availableClassChoices.map((clsCode) => {
                const isActiveCls = normalizeClassCode(licenseClass) === clsCode;
                return (
                  <button
                    key={clsCode}
                    type="button"
                    onClick={() => handleSelectActiveClass(clsCode)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold uppercase ${
                      isActiveCls
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "border border-indigo-300 bg-white text-indigo-950 hover:bg-indigo-100"
                    }`}
                  >
                    {isBm ? `Kelas ${clsCode}` : `Class ${clsCode}`}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "NAMA PENUH CALON" : "CANDIDATE FULL NAME"}
              </label>
              <input
                type="text"
                value={candidateFullNameInput}
                onChange={(e) => setCandidateFullNameInput(e.target.value)}
                onBlur={() => syncCurrentCandidateProfile()}
                placeholder={
                  isBm ? "cth: Nurul Aina Binti Ali" : "e.g. Nurul Aina Binti Ali"
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "NO. TELEFON" : "PHONE NUMBER"}
              </label>
              <input
                type="text"
                value={candidatePhoneInput}
                onChange={(e) => {
                  setCandidatePhoneInput(e.target.value);
                  setWaPhone(e.target.value);
                }}
                onBlur={() => syncCurrentCandidateProfile()}
                placeholder="cth: 0123456789"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "NO. TELEFON KECEMASAN" : "EMERGENCY PHONE NO."}
              </label>
              <input
                type="text"
                value={emergencyPhoneInput}
                onChange={(e) => setEmergencyPhoneInput(e.target.value)}
                onBlur={() => syncCurrentCandidateProfile()}
                placeholder="cth: 0198765432"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "KELAS DIAMBIL" : "SELECTED CLASS"}
              </label>
              <select
                value={licenseClass}
                onChange={(e) => handleSelectActiveClass(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
              >
                {LICENSE_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "TARIKH AWAL LESEN L" : "L-LICENSE START DATE"}
              </label>
              <input
                type="date"
                value={lLicenseStartInput}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  const nextMap = {
                    ...lLicenseDatesByClass,
                    [licenseClass]: {
                      start: nextStart,
                      end: lLicenseEndInput,
                    },
                  };
                  setLLicenseStartInput(nextStart);
                  setLLicenseDatesByClass(nextMap);
                  syncCurrentCandidateProfile({
                    lLicenseStart: nextStart,
                    lLicenseDatesByClass: nextMap,
                  });
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "TARIKH AKHIR LESEN L" : "L-LICENSE EXPIRY DATE"}
              </label>
              <input
                type="date"
                value={lLicenseEndInput}
                onChange={(e) => {
                  const nextEnd = e.target.value;
                  const nextMap = {
                    ...lLicenseDatesByClass,
                    [licenseClass]: {
                      start: lLicenseStartInput,
                      end: nextEnd,
                    },
                  };
                  setLLicenseEndInput(nextEnd);
                  setLLicenseDatesByClass(nextMap);
                  syncCurrentCandidateProfile({
                    lLicenseEnd: nextEnd,
                    lLicenseDatesByClass: nextMap,
                  });
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-bold uppercase text-slate-500">
                {isBm ? "NAMA PENUH & NO. TELEFON" : "FULL NAME & PHONE"}
              </div>
              <div className="mt-1 truncate text-xs font-extrabold text-slate-950">
                {candidateFullNameInput.trim() ||
                  activeProfile.fullName ||
                  (isBm ? "Belum diisi" : "Not set")}
              </div>
              <div className="mt-0.5 font-mono text-xs font-bold text-slate-700">
                {candidatePhoneInput.trim() || activeProfile.phone || "-"}
              </div>
              <div className="mt-1 text-[11px] font-normal text-slate-600">
                {isBm ? "Kecemasan:" : "Emergency:"}{" "}
                <span className="font-mono font-semibold text-slate-800">
                  {emergencyPhoneInput.trim() ||
                    activeProfile.emergencyPhone ||
                    "-"}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
              <div className="text-[11px] font-bold uppercase text-indigo-900">
                {isBm ? "KELAS DIAMBIL & LESEN L" : "ENROLLED CLASS & L-LICENSE"}
              </div>
              <div className="mt-1 text-sm font-extrabold text-indigo-950">
                {availableClassChoices.length > 1
                  ? `${availableClassChoices.join(" + ")} (Aktif: ${licenseClass})`
                  : licenseClass}
              </div>
              <div className="mt-0.5 text-[11px] font-normal text-indigo-900">
                {isBm ? "Lesen L:" : "L-License:"}{" "}
                <span className="font-mono font-semibold">
                  {lLicenseStartInput || "-"} hingga {lLicenseEndInput || "-"}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] font-normal text-indigo-800">
                KPP02: {candidateHoursSummary.kpp02Quota}j • KPP03:{" "}
                {candidateHoursSummary.kpp03Quota}j
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-bold uppercase text-slate-600">
                {isBm ? "JAM KESELURUHAN" : "TOTAL LEARNING HOURS"}
              </div>
              <div className="mt-1 text-sm font-extrabold text-slate-950">
                {isBm
                  ? `${candidateHoursSummary.totalHours} Jam (${licenseClass})`
                  : `${candidateHoursSummary.totalHours} Hours (${licenseClass})`}
              </div>
              <div className="mt-0.5 text-[11px] font-normal text-slate-600">
                {isBm
                  ? "Kuota penuh mengikut kelas dipilih"
                  : "Full quota for selected class"}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="text-[11px] font-bold uppercase text-emerald-900">
                {isBm ? "JAM TELAH BELAJAR" : "HOURS COMPLETED"}
              </div>
              <div className="mt-1 text-sm font-extrabold text-emerald-800">
                {isBm
                  ? `${candidateHoursSummary.totalLearned} Jam`
                  : `${candidateHoursSummary.totalLearned} Hours`}
              </div>
              <div className="mt-0.5 text-[11px] font-normal text-emerald-800">
                KPP02: {candidateHoursSummary.kpp02Used}j • KPP03:{" "}
                {candidateHoursSummary.kpp03Used}j
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="text-[11px] font-bold uppercase text-amber-900">
                {isBm ? "BAKI JAM BELAJAR" : "REMAINING HOURS"}
              </div>
              <div className="mt-1 text-sm font-extrabold text-amber-900">
                {isBm
                  ? `${candidateHoursSummary.remainingTotal} Jam`
                  : `${candidateHoursSummary.remainingTotal} Hours`}
              </div>
              <div className="mt-0.5 text-[11px] font-normal text-amber-900">
                KPP02: {candidateHoursSummary.remainingKpp02}j • KPP03:{" "}
                {candidateHoursSummary.remainingKpp03}j
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <div className="text-[11px] font-bold uppercase text-sky-900">
                {isBm ? "STATUS KPP03" : "KPP03 STATUS"}
              </div>
              <div className="mt-1 text-xs font-extrabold uppercase text-sky-950">
                {activeProfile.kpp03ApprovedByStaff
                  ? isBm
                    ? "DISAHKAN STAF (BOLEH TEMPAH)"
                    : "APPROVED BY STAFF"
                  : isBm
                  ? "PERLU PENGESAHAN STAF"
                  : "NEEDS STAFF APPROVAL"}
              </div>
              {!isStaff && !activeProfile.kpp03ApprovedByStaff && (
                <button
                  type="button"
                  onClick={handleRequestKpp03Approval}
                  className="mt-1.5 rounded-lg bg-sky-600 px-2.5 py-1 text-[10px] font-extrabold text-white"
                >
                  {activeProfile.kpp03ApprovalRequested
                    ? isBm
                      ? "Alert telah dihantar"
                      : "Alert sent"
                    : isBm
                    ? "Hantar alert ke staf (semak bayaran KPP03)"
                    : "Send alert to staff (KPP03 check)"}
                </button>
              )}
            </div>
          </div>
          {!isStaff && candidateHoursSummary.isKpp02QuotaExhausted && (
            <div className="rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-950">
              {isBm
                ? `Kuota KPP02 (${candidateHoursSummary.kpp02Quota}j) telah mencukupi/habis. Akses tempahan KPP02 ditutup dan sistem automatik beralih ke KPP03 (memerlukan pengesahan Staf semasa menempah).`
                : `KPP02 quota (${candidateHoursSummary.kpp02Quota}h) is completed. KPP02 booking is closed and automatically switched to KPP03 (requires Staff approval when booking).`}
            </div>
          )}
          {isStaff && candidatesWithKpp03Request.length > 0 && (
            <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5">
              <div className="text-xs font-extrabold uppercase text-amber-950">
                {isBm
                  ? `ALERT SEMAKAN BAKI PEMBAYARAN & KELULUSAN KPP03 (${candidatesWithKpp03Request.length} CALON):`
                  : `KPP03 PAYMENT BALANCE CHECK & APPROVAL ALERTS (${candidatesWithKpp03Request.length}):`}
              </div>
              <div className="flex flex-wrap gap-2">
                {candidatesWithKpp03Request.map((cProf) => (
                  <div
                    key={cProf.id}
                    className="flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-slate-900">
                      {cProf.fullName || cProf.id} ({cProf.phone || "-"}) •{" "}
                      {(cProf.enrolledClasses && cProf.enrolledClasses.length > 0
                        ? cProf.enrolledClasses.join(" + ")
                        : cProf.licenseClass) || "B2"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleApproveKpp03ForCandidate(cProf.id)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white"
                    >
                      {isBm
                        ? "Sahkan boleh tempah KPP03"
                        : "Approve KPP03 booking"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {showKpp03ApprovalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border-2 border-amber-400 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wide text-amber-950">
                  {isBm
                    ? "TEMPAHAN KPP03 PERLUKAN PENGESAHAN STAF"
                    : "KPP03 BOOKING REQUIRES STAFF APPROVAL"}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {isBm
                    ? "Kuota KPP02 telah selesai dan tempahan kini beralih ke KPP03. Permohonan tempahan KPP03 hanya akan berjaya selepas Staf mengesahkan baki pembayaran & kelulusan KPP03."
                    : "KPP02 quota is completed and switched to KPP03. KPP03 booking will only succeed after Staff approves payment balance & KPP03 access."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowKpp03ApprovalModal(false)}
                className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-extrabold text-slate-800"
              >
                X
              </button>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <div>
                <span className="font-bold">
                  {isBm ? "Calon:" : "Candidate:"}
                </span>{" "}
                {candidateFullNameInput.trim() || activeCandidateKey} (
                {candidatePhoneInput.trim() || "-"})
              </div>
              <div className="mt-1">
                <span className="font-bold">
                  {isBm ? "Kelas & Sesi:" : "Class & Session:"}
                </span>{" "}
                {licenseClass} • KPP03 ({selectedDate} {selectedSlotStart})
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowKpp03ApprovalModal(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
              >
                {isBm ? "Tutup" : "Close"}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRequestKpp03Approval();
                  setShowKpp03ApprovalModal(false);
                }}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold uppercase text-white"
              >
                {isBm
                  ? "Hantar Permohonan Pengesahan ke Staf"
                  : "Send Approval Request to Staff"}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab("BOOK")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase ${
              activeSubTab === "BOOK"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            {isInstructorView
              ? isBm
                ? "JADUAL SLOT PENGAJAR"
                : "INSTRUCTOR SLOT SCHEDULE"
              : isBm
              ? "TEMPAH JADUAL KELAS"
              : "BOOK CLASS SCHEDULE"}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("LIST")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase ${
              activeSubTab === "LIST"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            {isBm
              ? `SENARAI TEMPAHAN (${filteredBookings.length})`
              : `BOOKINGS LIST (${filteredBookings.length})`}
          </button>
          {isStaff && !isInstructorView && (
            <button
              type="button"
              onClick={() => setActiveSubTab("CONTROL")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase ${
                activeSubTab === "CONTROL"
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              {isBm ? "PANEL KAWALAN" : "CONTROL PANEL"}
            </button>
          )}
          {!isInstructorView && role !== "ADMIN1" && (
            <button
              type="button"
              onClick={() => setActiveSubTab("FEEDBACK")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase ${
                activeSubTab === "FEEDBACK"
                  ? "bg-amber-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              {canUseWhatsApp
                ? isBm
                  ? "RUANG ADUAN, PENILAIAN & WHATSAPP"
                  : "COMPLAINTS, REVIEW & WHATSAPP"
                : isBm
                ? "RUANG ADUAN & PENILAIAN"
                : "COMPLAINTS & REVIEW"}
            </button>
          )}
        </div>
      </div>
      {activeSubTab === "CONTROL" && isStaff && !isInstructorView && (
        <div className="space-y-6">
          <div className="space-y-4 rounded-2xl border-2 border-indigo-300 bg-indigo-50/50 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-indigo-950">
                  {isBm
                    ? "PANEL KAWALAN SEKATAN & BUKA SLOT KHAS (STAF SAHAJA)"
                    : "SCHEDULE BLOCK & OPEN SPECIAL SLOT CONTROL PANEL (STAFF ONLY)"}
                </h2>
                <p className="mt-1 text-xs font-normal text-indigo-900">
                  {isBm
                    ? "Sekatan bermaksud tiada calon boleh menempah pada tarikh, jam atau pengajar tersebut. Buka slot khas bermaksud slot dibuka untuk kelas & jenis latihan tertentu dengan kapasiti sehingga 20 calon."
                    : "Block means no candidate can book. Open special slot means dedicated to selected class & training kind with capacity up to 20 candidates."}
                </p>
              </div>
              <span className="rounded-lg bg-indigo-900 px-2.5 py-1 text-[11px] font-extrabold uppercase text-white">
                {isBm ? "STAF SAHAJA" : "STAFF ONLY"}
              </span>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <form
                onSubmit={handleAddBlockRule}
                className="space-y-3 rounded-xl border border-rose-200 bg-white p-4"
              >
                <div className="text-xs font-extrabold uppercase text-rose-950">
                  {isBm
                    ? "1. SEKATAN JADUAL (TIADA CALON BOLEH MENEMPAH)"
                    : "1. SCHEDULE BLOCK (NO CANDIDATE CAN BOOK)"}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "TARIKH SEKATAN" : "BLOCK DATE"}
                    </label>
                    <input
                      type="date"
                      value={blockDate}
                      onChange={(e) => setBlockDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "PENGAJAR" : "INSTRUCTOR"}
                    </label>
                    <select
                      value={blockInstructorId}
                      onChange={(e) => setBlockInstructorId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="">
                        {isBm ? "Semua pengajar" : "All instructors"}
                      </option>
                      {sortedActiveInstructors.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "JENIS SEKATAN" : "BLOCK REASON"}
                    </label>
                    <select
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {allBlockReasons.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "DARI JAM" : "FROM HOUR"}
                    </label>
                    <select
                      value={blockStartHour}
                      onChange={(e) => setBlockStartHour(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {HOUR_OPTIONS.filter((h) => h < 19).map((h) => (
                        <option key={h} value={h}>
                          {formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "KE JAM" : "TO HOUR"}
                    </label>
                    <select
                      value={blockEndHour}
                      onChange={(e) => setBlockEndHour(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {HOUR_OPTIONS.filter((h) => h > blockStartHour).map((h) => (
                        <option key={h} value={h}>
                          {formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700">
                    {isBm ? "CATATAN SEKATAN" : "BLOCK NOTE"}
                  </label>
                  <input
                    type="text"
                    value={blockNote}
                    onChange={(e) => setBlockNote(e.target.value)}
                    placeholder="cth: Event Syarikat / Cuti / MC / Slot Sekolah Vela"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold uppercase text-white"
                >
                  {isBm ? "+ Simpan sekatan jadual" : "+ Save schedule block"}
                </button>
              </form>
              <form
                onSubmit={handleAddOpenSpecialSlot}
                className="space-y-3 rounded-xl border border-sky-200 bg-white p-4"
              >
                <div className="text-xs font-extrabold uppercase text-sky-950">
                  {isBm
                    ? "2. BUKA SLOT KHAS (KAPASITI SEHINGGA 20 CALON)"
                    : "2. OPEN SPECIAL SLOT (CAPACITY UP TO 20 CANDIDATES)"}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "TARIKH BUKA SLOT" : "OPEN SLOT DATE"}
                    </label>
                    <input
                      type="date"
                      value={openDate}
                      onChange={(e) => setOpenDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "PENGAJAR" : "INSTRUCTOR"}
                    </label>
                    <select
                      value={openInstructorId}
                      onChange={(e) => setOpenInstructorId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {sortedActiveInstructors.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "KELAS LATIHAN" : "LICENSE CLASS"}
                    </label>
                    <select
                      value={openLicenseClass}
                      onChange={(e) => setOpenLicenseClass(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {LICENSE_CLASSES.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "JENIS LATIHAN" : "TRAINING KIND"}
                    </label>
                    <select
                      value={openTrainingKind}
                      onChange={(e) => setOpenTrainingKind(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {TRAINING_KINDS.map((tk) => (
                        <option key={tk.value} value={tk.value}>
                          {tk.value}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm
                        ? "KAPASITI CALON (1-20)"
                        : "CANDIDATE CAPACITY (1-20)"}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={openMaxCapacity}
                      onChange={(e) =>
                        setOpenMaxCapacity(
                          Math.min(20, Math.max(1, Number(e.target.value) || 20))
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "DARI JAM" : "FROM HOUR"}
                    </label>
                    <select
                      value={openStartHour}
                      onChange={(e) => setOpenStartHour(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {HOUR_OPTIONS.filter((h) => h < 19).map((h) => (
                        <option key={h} value={h}>
                          {formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "KE JAM" : "TO HOUR"}
                    </label>
                    <select
                      value={openEndHour}
                      onChange={(e) => setOpenEndHour(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {HOUR_OPTIONS.filter((h) => h > openStartHour).map((h) => (
                        <option key={h} value={h}>
                          {formatHourLabel(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700">
                      {isBm ? "CATATAN" : "NOTE"}
                    </label>
                    <input
                      type="text"
                      value={openNote}
                      onChange={(e) => setOpenNote(e.target.value)}
                      placeholder="cth: B2 KPP02 (20 calon)"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold uppercase text-white"
                >
                  {isBm ? "+ Buka slot khas" : "+ Open special slot"}
                </button>
              </form>
            </div>
            <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-white p-3.5">
              <div className="text-xs font-extrabold uppercase text-indigo-950">
                {isBm
                  ? "URUS JENIS SEKATAN (TAMBAH, EDIT & BUANG)"
                  : "MANAGE BLOCK REASONS (ADD, EDIT & REMOVE)"}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newReasonInput}
                  onChange={(e) => setNewReasonInput(e.target.value)}
                  placeholder={
                    isBm
                      ? "cth: Event Syarikat / Slot Sekolah Vela / Ceramah"
                      : "e.g. Company Event / Sekolah Vela Slot / Talk"
                  }
                  className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
                />
                <button
                  type="button"
                  onClick={handleAddCustomReason}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-extrabold text-white"
                >
                  {isBm ? "+ Tambah jenis sekatan" : "+ Add reason"}
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {allBlockReasons.map((item) => {
                  const isEditing = editingReasonOriginal === item;
                  const isCustom = customBlockReasons.includes(item);
                  return (
                    <div
                      key={item}
                      className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/50 px-2.5 py-1 text-xs"
                    >
                      {isEditing ? (
                        <>
                          <input
                            type="text"
                            value={editingReasonValue}
                            onChange={(e) => setEditingReasonValue(e.target.value)}
                            className="rounded border border-indigo-300 bg-white px-2 py-0.5 text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditedReason(item)}
                            className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white"
                          >
                            {isBm ? "Simpan" : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingReasonOriginal(null)}
                            className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700"
                          >
                            {isBm ? "Batal" : "Cancel"}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setBlockReason(item)}
                            className="font-extrabold text-indigo-950"
                          >
                            {item}
                          </button>
                          {isCustom && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReasonOriginal(item);
                                  setEditingReasonValue(item);
                                }}
                                className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900"
                              >
                                {isBm ? "Ubah" : "Edit"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomReason(item)}
                                className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-800"
                              >
                                X
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            {blockRules.length > 0 && (
              <div className="space-y-2 rounded-xl border border-rose-200 bg-white p-3.5">
                <div className="text-xs font-extrabold uppercase text-rose-950">
                  {isBm
                    ? `SENARAI SEKATAN AKTIF (${blockRules.length}):`
                    : `ACTIVE SCHEDULE BLOCKS (${blockRules.length}):`}
                </div>
                <div className="space-y-2">
                  {blockRules.map((r) => {
                    const isEditingThis = editingBlockId === r.id;
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 text-xs"
                      >
                        {isEditingThis ? (
                          <div className="space-y-2">
                            <div className="grid gap-2 sm:grid-cols-5">
                              <input
                                type="date"
                                value={editBlockDate}
                                onChange={(e) => setEditBlockDate(e.target.value)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              />
                              <select
                                value={editBlockInstructorId}
                                onChange={(e) =>
                                  setEditBlockInstructorId(e.target.value)
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                <option value="">
                                  {isBm ? "Semua pengajar" : "All instructors"}
                                </option>
                                {sortedActiveInstructors.map((inst) => (
                                  <option key={inst.id} value={inst.id}>
                                    {inst.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editBlockReason}
                                onChange={(e) => setEditBlockReason(e.target.value)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {allBlockReasons.map((reason) => (
                                  <option key={reason} value={reason}>
                                    {reason}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editBlockStartHour}
                                onChange={(e) =>
                                  setEditBlockStartHour(Number(e.target.value))
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {HOUR_OPTIONS.filter((h) => h < 19).map((h) => (
                                  <option key={h} value={h}>
                                    {formatHourLabel(h)}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editBlockEndHour}
                                onChange={(e) =>
                                  setEditBlockEndHour(Number(e.target.value))
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {HOUR_OPTIONS.filter(
                                  (h) => h > editBlockStartHour
                                ).map((h) => (
                                  <option key={h} value={h}>
                                    {formatHourLabel(h)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                value={editBlockNote}
                                onChange={(e) => setEditBlockNote(e.target.value)}
                                placeholder={isBm ? "Catatan..." : "Note..."}
                                className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditedBlockRule(r.id)}
                                className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white"
                              >
                                {isBm ? "Simpan" : "Save"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingBlockId(null)}
                                className="rounded-lg bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700"
                              >
                                {isBm ? "Batal" : "Cancel"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                                {isBm ? "Disekat" : "Blocked"}
                              </span>
                              <span className="font-extrabold text-rose-950">
                                {r.reason}
                              </span>
                              <span className="font-mono">{r.date}</span>
                              <span className="font-bold">
                                {formatHourLabel(r.startHour)}-
                                {formatHourLabel(r.endHour)}
                              </span>
                              <span className="text-slate-700">
                                •{" "}
                                {r.instructorId
                                  ? resolveInstructorDisplay(r.instructorId)
                                  : isBm
                                  ? "Semua pengajar"
                                  : "All instructors"}
                              </span>
                              {r.note && (
                                <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                                  {r.note}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditBlockRule(r)}
                                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-900"
                              >
                                {isBm ? "Ubah" : "Edit"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveBlockRule(r.id)}
                                className="rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-extrabold text-rose-800"
                              >
                                {isBm ? "Buang" : "Remove"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {openSpecialSlots.length > 0 && (
              <div className="space-y-2 rounded-xl border border-sky-200 bg-white p-3.5">
                <div className="text-xs font-extrabold uppercase text-sky-950">
                  {isBm
                    ? `SENARAI SLOT KHAS DIBUKA (${openSpecialSlots.length}):`
                    : `OPEN SPECIAL SLOTS (${openSpecialSlots.length}):`}
                </div>
                <div className="space-y-2">
                  {openSpecialSlots.map((s) => {
                    const isEditingThis = editingOpenSlotId === s.id;
                    return (
                      <div
                        key={s.id}
                        className="rounded-xl border border-sky-200 bg-sky-50/40 p-3 text-xs"
                      >
                        {isEditingThis ? (
                          <div className="space-y-2">
                            <div className="grid gap-2 sm:grid-cols-6">
                              <input
                                type="date"
                                value={editOpenDate}
                                onChange={(e) => setEditOpenDate(e.target.value)}
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              />
                              <select
                                value={editOpenInstructorId}
                                onChange={(e) =>
                                  setEditOpenInstructorId(e.target.value)
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {sortedActiveInstructors.map((inst) => (
                                  <option key={inst.id} value={inst.id}>
                                    {inst.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editOpenLicenseClass}
                                onChange={(e) =>
                                  setEditOpenLicenseClass(e.target.value)
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {LICENSE_CLASSES.map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editOpenTrainingKind}
                                onChange={(e) =>
                                  setEditOpenTrainingKind(e.target.value)
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {TRAINING_KINDS.map((tk) => (
                                  <option key={tk.value} value={tk.value}>
                                    {tk.value}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editOpenStartHour}
                                onChange={(e) =>
                                  setEditOpenStartHour(Number(e.target.value))
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {HOUR_OPTIONS.filter((h) => h < 19).map((h) => (
                                  <option key={h} value={h}>
                                    {formatHourLabel(h)}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editOpenEndHour}
                                onChange={(e) =>
                                  setEditOpenEndHour(Number(e.target.value))
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {HOUR_OPTIONS.filter(
                                  (h) => h > editOpenStartHour
                                ).map((h) => (
                                  <option key={h} value={h}>
                                    {formatHourLabel(h)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={editOpenMaxCapacity}
                                onChange={(e) =>
                                  setEditOpenMaxCapacity(
                                    Math.min(
                                      20,
                                      Math.max(1, Number(e.target.value) || 20)
                                    )
                                  )
                                }
                                className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                              />
                              <input
                                type="text"
                                value={editOpenNote}
                                onChange={(e) => setEditOpenNote(e.target.value)}
                                placeholder={isBm ? "Catatan..." : "Note..."}
                                className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditedOpenSlot(s.id)}
                                className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-extrabold text-white"
                              >
                                {isBm ? "Simpan" : "Save"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingOpenSlotId(null)}
                                className="rounded-lg bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700"
                              >
                                {isBm ? "Batal" : "Cancel"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-sky-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                                {isBm ? "Buka slot" : "Open slot"}
                              </span>
                              <span className="font-extrabold text-sky-950">
                                {s.licenseClass} {s.trainingKind}
                              </span>
                              <span className="font-mono">{s.date}</span>
                              <span className="font-bold">
                                {formatHourLabel(s.startHour)}-
                                {formatHourLabel(s.endHour)}
                              </span>
                              <span className="text-slate-700">
                                {resolveInstructorDisplay(s.instructorId)}
                              </span>
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-900">
                                {isBm
                                  ? `Maks ${s.maxCapacity} calon`
                                  : `Max ${s.maxCapacity}`}
                              </span>
                              {s.note && (
                                <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                                  {s.note}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditOpenSlot(s)}
                                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-900"
                              >
                                {isBm ? "Ubah" : "Edit"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveOpenSlot(s.id)}
                                className="rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-extrabold text-rose-800"
                              >
                                {isBm ? "Buang" : "Remove"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {isSuperadmin && (
            <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
                  {isBm
                    ? "PENGURUSAN SENARAI PENGAJAR (PORTAL STAF SAHAJA)"
                    : "INSTRUCTOR ROSTER MANAGEMENT (STAFF PORTAL ONLY)"}
                </h2>
                <p className="mt-1 text-xs font-normal text-slate-600">
                  {isBm
                    ? "Tambah pengajar baharu atau buang pengajar (disusun ikut rating tertinggi & A-Z)."
                    : "Add new instructors or remove instructors (sorted by highest rating then A-Z)."}
                </p>
              </div>
              <form onSubmit={handleAddInstructor} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      {isBm ? "NAMA PENGAJAR" : "INSTRUCTOR NAME"}
                    </label>
                    <input
                      type="text"
                      value={newInstName}
                      onChange={(e) => setNewInstName(e.target.value)}
                      placeholder="cth: FARAH"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      {isBm ? "NO. KP PENGAJAR" : "INSTRUCTOR IC NO."}
                    </label>
                    <input
                      type="text"
                      value={newInstIc}
                      onChange={(e) => setNewInstIc(e.target.value)}
                      placeholder="cth: 900101051234"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      {isBm ? "WAKTU MULA KERJA" : "SHIFT START HOUR"}
                    </label>
                    <select
                      value={newInstStartHour}
                      onChange={(e) => setNewInstStartHour(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value={8}>
                        {isBm ? "8:00 PG (Lalai)" : "8:00 AM (Default)"}
                      </option>
                      <option value={9}>{isBm ? "9:00 PG" : "9:00 AM"}</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      SPIM
                    </label>
                    <input
                      type="text"
                      value={newInstSpim}
                      onChange={(e) => setNewInstSpim(e.target.value)}
                      placeholder="D, DA, B2"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      QTI
                    </label>
                    <input
                      type="text"
                      value={newInstQti}
                      onChange={(e) => setNewInstQti(e.target.value)}
                      placeholder="B2, D, DA"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      KPP
                    </label>
                    <input
                      type="text"
                      value={newInstKpp}
                      onChange={(e) => setNewInstKpp(e.target.value)}
                      placeholder="MOTOR, KERETA"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700">
                      {isBm ? "VOKASIONAL" : "VOCATIONAL"}
                    </label>
                    <input
                      type="text"
                      value={newInstVocational}
                      onChange={(e) => setNewInstVocational(e.target.value)}
                      placeholder="TEKSI/EHAILING, BAS"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold uppercase text-white"
                >
                  {isBm ? "+ Tambah pengajar baharu" : "+ Add new instructor"}
                </button>
              </form>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {sortedActiveInstructors.map((inst) => (
                  <div
                    key={inst.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-extrabold text-slate-900">
                        {inst.name}{" "}
                        <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">
                          ★ {inst.rating.toFixed(1)}
                        </span>
                      </div>
                      <div className="text-slate-500">
                        SPIM: {inst.spim.join(", ") || "-"} • {inst.startHour}:00-
                        {inst.endHour}:00
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveInstructor(inst.id)}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-800"
                    >
                      {isBm ? "Buang" : "Remove"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {canUseWhatsApp && pendingMcBookingsList.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-400 bg-rose-50 px-4 py-3 text-xs text-rose-950 shadow-sm">
          <div>
            <span className="font-extrabold uppercase">
              {isBm
                ? `PERMOHONAN BATAL / MC CALON (${
                    allMcSubmissions.length || pendingMcBookingsList.length
                  }): `
                : `CANDIDATE CANCEL / MC REQUESTS (${
                    allMcSubmissions.length || pendingMcBookingsList.length
                  }): `}
            </span>
            <span className="font-bold">
              {pendingMcBookingsList
                .map((item) => {
                  const meta = resolveCandidateMeta(item);
                  const subs = mcSubmissionsByBookingId[item.id] || [];
                  const label =
                    subs.length > 1
                      ? `${subs.length} MC (${subs
                          .map((s) => s.fileName)
                          .join(", ")})`
                      : mcDocsByBookingId[item.id] ||
                        (isBm ? "Mohon batal" : "Cancel request");
                  return `${meta.fullName} (${meta.phone}) - ${
                    item.booking_date
                  } ${item.start_time.slice(0, 5)}-${item.end_time.slice(
                    0,
                    5
                  )} (${label})`;
                })
                .join(" • ")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => openMcAndCancelPopup(pendingMcBookingsList[0], "MC")}
            className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white"
          >
            {isBm ? "Buka tindakan staf" : "Open staff action"}
          </button>
        </div>
      )}
      {canUseWhatsApp && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-emerald-950">
                  {isBm
                    ? `PERINGATAN WHATSAPP - CALON ATAU ${activeTransportName.toUpperCase()} (TRANSPORT)`
                    : `WHATSAPP REMINDER - CANDIDATE OR ${activeTransportName.toUpperCase()} (TRANSPORT)`}
                </h3>
                <p className="mt-0.5 text-xs font-normal text-emerald-900">
                  {isBm
                    ? `Sasaran: ${
                        waTargetMode === "TRANSPORT"
                          ? `Transport ${activeTransportName} (${activeTransportPhoneNormalized})`
                          : `Calon (${normalizePhoneForWa(waPhone)})`
                      }`
                    : `Target: ${
                        waTargetMode === "TRANSPORT"
                          ? `Transport ${activeTransportName} (${activeTransportPhoneNormalized})`
                          : `Candidate (${normalizePhoneForWa(waPhone)})`
                      }`}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setWaTargetMode("CANDIDATE")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                    waTargetMode === "CANDIDATE"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  {isBm ? "Peringatan calon" : "Candidate reminder"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWaTargetMode("TRANSPORT");
                    const instName =
                      instructorRecordMap.get(selectedInstructorId)?.name ||
                      (isBm ? "Pengajar PLMR" : "PLMR Instructor");
                    setWaMessage(
                      isBm
                        ? `Peringatan Pengangkutan PLMR4U (${activeTransportName} ${activeTransportPhoneRaw}): Pengambilan calon ${
                            candidateFullNameInput.trim() || activeCandidateKey
                          } (Tel: ${
                            candidatePhoneInput.trim() || "-"
                          }) bagi ${trainingKind} (${licenseClass}) bersama ${instName} pada ${selectedDate}.`
                        : `PLMR4U Transport Reminder (${activeTransportName} ${activeTransportPhoneRaw}): Candidate ${
                            candidateFullNameInput.trim() || activeCandidateKey
                          } (Tel: ${
                            candidatePhoneInput.trim() || "-"
                          }) pickup for ${trainingKind} (${licenseClass}) with ${instName} on ${selectedDate}.`
                    );
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                    waTargetMode === "TRANSPORT"
                      ? "border border-yellow-500 bg-yellow-300 text-yellow-950"
                      : "border border-yellow-400 bg-yellow-100 text-yellow-950"
                  }`}
                >
                  {isBm
                    ? `Transport (${activeTransportName})`
                    : `Transport (${activeTransportName})`}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingTransportContact((prev) => !prev)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800"
                >
                  {isEditingTransportContact
                    ? isBm
                      ? "Simpan pemandu"
                      : "Done"
                    : isBm
                    ? "Ubah pemandu"
                    : "Edit driver"}
                </button>
              </div>
            </div>
            {isEditingTransportContact && (
              <div className="grid gap-2 rounded-xl border border-yellow-400 bg-yellow-50 p-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-yellow-950">
                    {isBm ? "NAMA PEMANDU TRANSPORT" : "TRANSPORT DRIVER NAME"}
                  </label>
                  <input
                    type="text"
                    value={transportContactName}
                    onChange={(e) => setTransportContactName(e.target.value)}
                    placeholder="cth: En Zamri"
                    className="mt-1 w-full rounded-lg border border-yellow-400 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-yellow-950">
                    {isBm
                      ? "NO. WHATSAPP TRANSPORT"
                      : "TRANSPORT WHATSAPP NO."}
                  </label>
                  <input
                    type="text"
                    value={transportContactPhone}
                    onChange={(e) => setTransportContactPhone(e.target.value)}
                    placeholder="cth: 0196181897"
                    className="mt-1 w-full rounded-lg border border-yellow-400 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold"
                  />
                </div>
              </div>
            )}
            {waTargetMode === "CANDIDATE" ? (
              <div>
                <label className="block text-xs font-bold uppercase text-slate-800">
                  {isBm ? "NO. WHATSAPP CALON" : "CANDIDATE WHATSAPP NO."}
                </label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="cth: 0123456789"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-yellow-400 bg-yellow-100/80 px-3 py-2 text-xs font-bold text-yellow-950">
                <span>
                  {isBm
                    ? `Penerima transport: ${activeTransportName} (${activeTransportPhoneRaw})`
                    : `Transport recipient: ${activeTransportName} (${activeTransportPhoneRaw})`}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingTransportContact(true)}
                  className="text-[11px] font-extrabold underline"
                >
                  {isBm ? "Tukar no. atau pemandu" : "Change contact"}
                </button>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold uppercase text-slate-800">
                {isBm
                  ? lastBookedReminder
                    ? `MESEJ PERINGATAN (${lastBookedReminder.candidateName} • ${lastBookedReminder.candidatePhone} • ${lastBookedReminder.date})`
                    : "MESEJ PERINGATAN WHATSAPP"
                  : "WHATSAPP REMINDER MESSAGE"}
              </label>
              <input
                type="text"
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildWhatsAppHref()}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
              >
                {waTargetMode === "TRANSPORT"
                  ? isBm
                    ? `Hantar peringatan ke ${activeTransportName} (${activeTransportPhoneRaw})`
                    : `Send reminder to ${activeTransportName} (${activeTransportPhoneRaw})`
                  : isBm
                  ? "Hantar peringatan ke calon"
                  : "Send reminder to candidate"}
              </a>
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-4 shadow-sm">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-amber-950">
                {isBm
                  ? "PENGESAHAN MC / SURAT KHAS & PEMBATALAN KELAS (STAF)"
                  : "MC / SPECIAL LETTER APPROVAL & CLASS CANCELLATION (STAFF)"}
              </h3>
              <p className="mt-0.5 text-xs font-normal text-amber-900">
                {isBm
                  ? `Permohonan batal atau MC menunggu: ${pendingMcBookingsList.length}`
                  : `Pending cancel or MC requests: ${pendingMcBookingsList.length}`}
              </p>
            </div>
            {activeBookingsList.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-white p-3">
                <label className="block text-xs font-bold uppercase text-slate-800">
                  {isBm ? "PILIH TEMPAHAN CALON:" : "SELECT CANDIDATE BOOKING:"}
                </label>
                <select
                  value={adminSelectedBookingId}
                  onChange={(e) => setAdminSelectedBookingId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  {activeBookingsList.map((ab) => {
                    const meta = resolveCandidateMeta(ab);
                    const subsCount = (
                      mcSubmissionsByBookingId[ab.id] || []
                    ).length;
                    const docTag =
                      subsCount > 1
                        ? `${subsCount} MC`
                        : mcDocsByBookingId[ab.id] || "MC/SURAT";
                    return (
                      <option key={ab.id} value={ab.id}>
                        {meta.fullName} ({meta.phone}) • {ab.booking_date}{" "}
                        {ab.start_time.slice(0, 5)}-{ab.end_time.slice(0, 5)} (
                        {ab.booking_kind})
                        {pendingMcBookingIds[ab.id]
                          ? ` [${isBm ? "MOHON BATAL" : "CANCEL REQ"}: ${docTag}]`
                          : ""}
                      </option>
                    );
                  })}
                </select>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const target =
                        activeBookingsList.find(
                          (x) => x.id === adminSelectedBookingId
                        ) ||
                        pendingMcBookingsList[0] ||
                        activeBookingsList[0];
                      if (target) {
                        openMcAndCancelPopup(target, "MC");
                      }
                    }}
                    className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-extrabold text-white"
                  >
                    {isBm ? "Semak MC atau batal kelas" : "Review MC or cancel class"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target =
                        activeBookingsList.find(
                          (x) => x.id === adminSelectedBookingId
                        ) ||
                        pendingMcBookingsList[0] ||
                        activeBookingsList[0];
                      if (target) {
                        void finalizeCancelBooking(target);
                      }
                    }}
                    className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white"
                  >
                    {isBm ? "Batalkan kelas" : "Cancel class"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-white p-3 text-xs text-slate-600">
                {isBm
                  ? "Tiada tempahan aktif buat masa ini."
                  : "No active bookings at this time."}
              </div>
            )}
          </div>
        </div>
      )}
      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            statusMsg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {statusMsg.text}
        </div>
      )}
      {cancelTargetBooking && popupBookingObj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border-2 border-amber-400 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-950">
                  {isBm
                    ? "PENGESAHAN MC / SURAT KHAS & PEMBATALAN KELAS"
                    : "MC / SPECIAL LETTER APPROVAL & CLASS CANCELLATION"}
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-slate-600">
                  {resolveCandidateMeta(popupBookingObj).fullName} (
                  {resolveCandidateMeta(popupBookingObj).phone}) •{" "}
                  {popupBookingObj.booking_date}{" "}
                  {popupBookingObj.start_time.slice(0, 5)}-
                  {popupBookingObj.end_time.slice(0, 5)} (
                  {popupBookingObj.booking_kind})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetBooking(null)}
                className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-extrabold text-slate-800"
              >
                X {isBm ? "Tutup" : "Close"}
              </button>
            </div>
            <form onSubmit={handleSubmitMcRequest} className="space-y-3">
              {popupBookingSubmissions.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
                  <div className="text-xs font-extrabold uppercase text-indigo-950">
                    {isBm
                      ? `SENARAI MC DIHANTAR (${popupBookingSubmissions.length}):`
                      : `SUBMITTED MC LIST (${popupBookingSubmissions.length}):`}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {popupBookingSubmissions.map((sub, index) => {
                      const isSelectedSub = activeMcSubmission?.id === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setSelectedMcSubmissionId(sub.id);
                            setMcDocName(sub.fileName);
                            setMcDocPreviewUrl(sub.fileUrl);
                            setMcDocMimeType(sub.mimeType);
                            setMcNote(sub.note);
                            setShowDocPreview(true);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-left text-xs font-bold ${
                            isSelectedSub
                              ? "border-indigo-700 bg-indigo-600 text-white"
                              : "border-indigo-200 bg-white text-indigo-950"
                          }`}
                        >
                          #{index + 1} {sub.fileName} ({sub.submittedAt})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold">
                    {isBm
                      ? "Dokumen MC atau surat khas:"
                      : "MC or special letter document:"}{" "}
                    {displayedDocName ||
                      (isBm ? "Tiada fail dimuat naik" : "No file uploaded")}
                  </div>
                  {displayedDocName && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowDocPreview((prev) => !prev)}
                        className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-extrabold text-white"
                      >
                        {showDocPreview
                          ? isBm
                            ? "Tutup dokumen"
                            : "Hide document"
                          : isBm
                          ? "Lihat dokumen"
                          : "View document"}
                      </button>
                      {displayedDocUrl && (
                        <a
                          href={displayedDocUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-amber-500 bg-white px-2.5 py-1 text-xs font-extrabold text-amber-950"
                        >
                          {isBm ? "Buka tab baharu" : "Open new tab"}
                        </a>
                      )}
                    </div>
                  )}
                </div>
                {displayedDocNote && (
                  <div className="text-[11px] font-semibold text-amber-900">
                    {isBm ? "Catatan:" : "Note:"} {displayedDocNote}
                  </div>
                )}
                {showDocPreview && displayedDocName && (
                  <div className="mt-2 rounded-xl border border-amber-300 bg-white p-3">
                    {displayedDocUrl && displayedDocMime.startsWith("image/") ? (
                      <img
                        src={displayedDocUrl}
                        alt={displayedDocName}
                        className="max-h-60 w-full rounded-lg object-contain"
                      />
                    ) : displayedDocUrl &&
                      displayedDocMime === "application/pdf" ? (
                      <iframe
                        src={displayedDocUrl}
                        title={displayedDocName}
                        className="h-56 w-full rounded-lg border border-slate-200"
                      />
                    ) : (
                      <div className="space-y-1 text-xs text-slate-700">
                        <div className="font-extrabold text-slate-900">
                          {isBm
                            ? "Maklumat fail dilampirkan:"
                            : "Attached file details:"}
                        </div>
                        <div>
                          {isBm ? "Nama fail:" : "File name:"}{" "}
                          <span className="font-mono font-bold">
                            {displayedDocName}
                          </span>
                        </div>
                        {displayedDocNote && (
                          <div>
                            {isBm ? "Catatan:" : "Notes:"} {displayedDocNote}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-800">
                    {isBm
                      ? "FAIL MC / SURAT KHAS"
                      : "MC / SPECIAL LETTER FILE"}
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleMcFileChange}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-800">
                    {isBm
                      ? "CATATAN / SEBAB BATAL"
                      : "NOTES / CANCELLATION REASON"}
                  </label>
                  <input
                    type="text"
                    value={mcNote}
                    onChange={(e) => setMcNote(e.target.value)}
                    placeholder={
                      isBm
                        ? "cth: Demam / MC / Surat Khas"
                        : "e.g. Fever / MC / Letter"
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {isStaff && (
                  <>
                    <button
                      type="button"
                      disabled={cancellingBookingId === popupBookingObj.id}
                      onClick={() => void finalizeCancelBooking(popupBookingObj)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
                    >
                      {isBm
                        ? "Sahkan MC & batalkan kelas"
                        : "Approve MC & cancel class"}
                    </button>
                    <button
                      type="button"
                      disabled={cancellingBookingId === popupBookingObj.id}
                      onClick={() => void finalizeCancelBooking(popupBookingObj)}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white"
                    >
                      {isBm ? "Batalkan kelas" : "Cancel class"}
                    </button>
                  </>
                )}
                {!isStaff && (
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white"
                  >
                    {isBm
                      ? "Hantar permohonan batal atau MC"
                      : "Submit cancel or MC request"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
      {activeSubTab === "BOOK" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              {isInstructorView
                ? isBm
                  ? "TAPIS JADUAL PENGAJAR (IKUT NAMA PENGAJAR, TEMPOH & TARIKH)"
                  : "FILTER INSTRUCTOR SCHEDULE (BY INSTRUCTOR, PERIOD & DATE)"
                : isBm
                ? "PILIH KRITERIA KELAS & SLOT MASA"
                : "SELECT CLASS CRITERIA & TIME SLOT"}
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700">
                  {isBm ? "1. TARIKH KELAS" : "1. CLASS DATE"}
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setSelectedSlotStart("");
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
              {isInstructorView ? (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    {isBm
                      ? "2. TEMPOH SEMAKAN JADUAL"
                      : "2. SCHEDULE VIEW PERIOD"}
                  </label>
                  <select
                    value={instructorPeriod}
                    onChange={(e) => {
                      setInstructorPeriod(
                        e.target.value as InstructorPeriodScope
                      );
                      setSelectedSlotStart("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="DATE">
                      {isBm ? "Ikut tarikh" : "By date"}
                    </option>
                    <option value="WEEK">{isBm ? "Minggu" : "Week"}</option>
                    <option value="MONTH">{isBm ? "Bulan" : "Month"}</option>
                    <option value="YEAR">{isBm ? "Tahun" : "Year"}</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    {isBm
                      ? "2. TEMPOH SESI (1-6 JAM)"
                      : "2. SESSION DURATION (1-6 HOURS)"}
                  </label>
                  <select
                    value={durationHours}
                    onChange={(e) => {
                      setDurationHours(Number(e.target.value));
                      setSelectedSlotStart("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value={1}>
                      {isBm ? "1 Jam (1j)" : "1 Hour (1h)"}
                    </option>
                    <option value={2}>
                      {isBm ? "2 Jam (2j)" : "2 Hours (2h)"}
                    </option>
                    <option value={3}>
                      {isBm ? "3 Jam (3j)" : "3 Hours (3h)"}
                    </option>
                    <option value={4}>
                      {isBm ? "4 Jam (4j)" : "4 Hours (4h)"}
                    </option>
                    <option value={5}>
                      {isBm ? "5 Jam (5j)" : "5 Hours (5h)"}
                    </option>
                    <option value={6}>
                      {isBm ? "6 Jam (6j)" : "6 Hours (6h)"}
                    </option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700">
                  {isInstructorView
                    ? isBm
                      ? "3. NAMA PENGAJAR"
                      : "3. INSTRUCTOR NAME"
                    : isBm
                    ? "3. PILIHAN PENGAJAR"
                    : "3. INSTRUCTOR SELECTION"}
                </label>
                <select
                  value={selectedInstructorId}
                  onChange={(e) => {
                    setSelectedInstructorId(e.target.value);
                    setSelectedSlotStart("");
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="">
                    {isBm ? "Semua pengajar" : "All instructors"}
                  </option>
                  {(isInstructorView
                    ? sortedActiveInstructors
                    : candidateEligibleInstructors
                  ).map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} ({inst.rating.toFixed(1)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {isInstructorView && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <div>
                  <span className="font-bold">
                    {isBm ? "Julat: " : "Range: "}
                  </span>
                  <span className="font-extrabold text-indigo-700">
                    {periodLabelText}
                  </span>
                </div>
                <span className="font-semibold text-slate-600">
                  {isBm
                    ? `Jumlah tempahan: ${filteredBookings.length}`
                    : `Bookings: ${filteredBookings.length}`}
                </span>
              </div>
            )}
            {!isInstructorView && (
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    {isBm ? "JENIS LATIHAN" : "TRAINING TYPE"}
                  </label>
                  <select
                    value={trainingKind}
                    onChange={(e) => {
                      const nextKind = e.target.value;
                      if (
                        !isStaff &&
                        nextKind === "KPP02" &&
                        candidateHoursSummary.isKpp02QuotaExhausted
                      ) {
                        setTrainingKind("KPP03");
                        return;
                      }
                      setTrainingKind(nextKind);
                      setSelectedInstructorId("");
                      setSelectedSlotStart("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {TRAINING_KINDS.map((tk) => {
                      const disableKpp02 =
                        !isStaff &&
                        tk.value === "KPP02" &&
                        candidateHoursSummary.isKpp02QuotaExhausted;
                      return (
                        <option
                          key={tk.value}
                          value={tk.value}
                          disabled={disableKpp02}
                        >
                          {disableKpp02
                            ? `${isBm ? tk.labelBm : tk.labelEn} (${
                                isBm
                                  ? "Kuota Habis -> Auto KPP03"
                                  : "Quota Full -> Auto KPP03"
                              })`
                            : isBm
                            ? tk.labelBm
                            : tk.labelEn}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700">
                    {isBm ? "KELAS LATIHAN" : "LICENSE CLASS"}
                  </label>
                  <select
                    value={licenseClass}
                    onChange={(e) => handleSelectActiveClass(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    {LICENSE_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end text-xs text-slate-600">
                  {isBm
                    ? `${trainingKind} Kelas ${licenseClass}${
                        hasSpecialSlotRestrictionOnDate
                          ? " • Tapis slot khas aktif"
                          : ""
                      }${
                        isTransportCandidate
                          ? ` • Calon transport (${activeTransportName})`
                          : ""
                      }`
                    : `${trainingKind} Class ${licenseClass}${
                        hasSpecialSlotRestrictionOnDate
                          ? " • Special slot filter active"
                          : ""
                      }${
                        isTransportCandidate
                          ? ` • Transport (${activeTransportName})`
                          : ""
                      }`}
                </div>
              </div>
            )}
          </div>
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              {isBm ? "Memuatkan jadual..." : "Loading schedule..."}
            </div>
          ) : isInstructorView ? (
            <InstructorScheduleReadOnly
              isBm={isBm}
              selectedDate={selectedDate}
              period={instructorPeriod}
              selectedInstructorId={selectedInstructorId}
              instructors={sortedActiveInstructors}
              bookings={combinedBookings}
              blockRules={blockRules}
              openSpecialSlots={openSpecialSlots}
              resolveInstructorDisplay={resolveInstructorDisplay}
              matchesInstructorId={matchesInstructorId}
              resolveCandidateMeta={resolveCandidateMeta}
              transportContactName={activeTransportName}
            />
          ) : displayedInstructors.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              {isBm
                ? `Tiada slot khas dibuka untuk kelas ${licenseClass} (${trainingKind}) pada ${selectedDate}.`
                : `No special slot opened for ${licenseClass} (${trainingKind}) on ${selectedDate}.`}
            </div>
          ) : (
            <div className="space-y-4">
              {displayedInstructors.map((inst) => (
                <div
                  key={inst.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold uppercase text-slate-900">
                        {inst.name}
                      </h3>
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                        ★ {inst.rating.toFixed(1)}/5.0
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        SPIM: {inst.spim.join(", ") || "-"}
                        {inst.qti.length > 0
                          ? ` • QTI: ${inst.qti.join(", ")}`
                          : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isStaff && !isInstructorView && (
                        <button
                          type="button"
                          onClick={() => handleToggleInstructorOt(inst.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                            inst.otEnabledByAdmin
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {inst.otEnabledByAdmin
                            ? isBm
                              ? "OT (5-7ptg): Buka"
                              : "OT (5-7pm): Open"
                            : isBm
                            ? "Buka OT (5-7ptg)"
                            : "Open OT (5-7pm)"}
                        </button>
                      )}
                      <span className="text-xs font-bold text-slate-500">
                        {isBm
                          ? `${durationHours} jam • ${selectedDate}`
                          : `${durationHours} hours • ${selectedDate}`}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4">
                    {renderSlotGridForDate(inst, selectedDate)}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!isInstructorView && selectedSlotStart && selectedInstructorId && (
            <form
              onSubmit={handleConfirmBooking}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4"
            >
              <div className="text-xs text-indigo-950">
                <span className="font-bold">
                  {isBm ? "Slot terpilih: " : "Selected: "}
                </span>
                <span className="font-extrabold">
                  {resolveInstructorDisplay(selectedInstructorId)} •{" "}
                  {selectedDate} • {selectedSlotStart} ({durationHours}
                  {isBm ? "j" : "h"} • {trainingKind}{" "}
                  {isBm ? "Kelas" : "Class"} {licenseClass}
                  {candidateFullNameInput.trim()
                    ? ` • ${candidateFullNameInput.trim()} (${
                        candidatePhoneInput.trim() || "-"
                      })`
                    : ""}
                  {isTransportCandidate ? " • TRANSPORT" : ""})
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold uppercase text-white"
              >
                {submitting
                  ? isBm
                    ? "Menyimpan..."
                    : "Saving..."
                  : isBm
                  ? "Sahkan tempahan"
                  : "Confirm booking"}
              </button>
            </form>
          )}
        </div>
      )}
      {activeSubTab === "LIST" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
              {isInstructorView
                ? isBm
                  ? `SENARAI TEMPAHAN PENGAJAR (${periodLabelText})`
                  : `INSTRUCTOR BOOKINGS (${periodLabelText})`
                : filterListBySelectedDate
                ? isBm
                  ? `SENARAI TEMPAHAN TARIKH (${selectedDate})`
                  : `BOOKINGS LIST (${selectedDate})`
                : isBm
                ? "SEMUA SENARAI TEMPAHAN AKTIF & REKOD"
                : "ALL ACTIVE BOOKINGS & RECORDS"}
            </h3>
            {!isInstructorView && (
              <button
                type="button"
                onClick={() => setFilterListBySelectedDate((prev) => !prev)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                  filterListBySelectedDate
                    ? "border-indigo-600 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                {filterListBySelectedDate
                  ? isBm
                    ? "Tapis tarikh sahaja (aktif)"
                    : "Date filter (active)"
                  : isBm
                  ? "Papar semua tarikh (aktif)"
                  : "Show all dates (active)"}
              </button>
            )}
          </div>
          {filteredBookings.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              {isBm
                ? "Tiada tempahan direkodkan pada tarikh atau tempoh ini."
                : "No bookings recorded for this date or period."}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3 font-bold uppercase">
                      {isBm ? "TARIKH" : "DATE"}
                    </th>
                    <th className="py-2 pr-3 font-bold uppercase">
                      {isBm ? "MASA" : "TIME"}
                    </th>
                    {!isInstructorView && (
                      <>
                        <th className="py-2 pr-3 font-bold uppercase">
                          {isBm ? "NAMA PENUH CALON" : "CANDIDATE FULL NAME"}
                        </th>
                        <th className="py-2 pr-3 font-bold uppercase">
                          {isBm ? "NO. TELEFON" : "PHONE NO."}
                        </th>
                      </>
                    )}
                    <th className="py-2 pr-3 font-bold uppercase">
                      {isBm ? "PENGAJAR" : "INSTRUCTOR"}
                    </th>
                    <th className="py-2 pr-3 font-bold uppercase">
                      {isBm ? "JENIS" : "TYPE"}
                    </th>
                    <th className="py-2 pr-3 font-bold uppercase">
                      {isBm ? "STATUS" : "STATUS"}
                    </th>
                    {!isInstructorView && (
                      <th className="py-2 font-bold uppercase">
                        {isBm ? "TINDAKAN" : "ACTION"}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b) => {
                    const meta = resolveCandidateMeta(b);
                    const isRowTransport = Boolean(
                      transportBookingIds[b.id] || meta.hasTransport
                    );
                    const isPendingMc = Boolean(pendingMcBookingIds[b.id]);
                    const subsList = mcSubmissionsByBookingId[b.id] || [];
                    const mcFileLabel =
                      subsList.length > 1
                        ? `${subsList.length} MC (${subsList
                            .map((s) => s.fileName)
                            .join(", ")})`
                        : mcDocsByBookingId[b.id];
                    const daysLeft = daysUntilBookingDate(b.booking_date);
                    const canCancelRow =
                      b.status !== "CANCELLED" && !isInstructorView;
                    const instLabel = resolveInstructorDisplay(b.instructor_id);
                    const statusText =
                      isPendingMc && b.status !== "CANCELLED"
                        ? isBm
                          ? "Mohon batal atau MC (staf)"
                          : "Pending cancel or MC"
                        : b.status === "CANCELLED"
                        ? isBm
                          ? "Dibatalkan"
                          : "Cancelled"
                        : isBm
                        ? "Disahkan"
                        : "Confirmed";
                    return (
                      <tr
                        key={b.id}
                        className={`border-b border-slate-100 ${
                          isPendingMc && b.status !== "CANCELLED"
                            ? "bg-rose-50/70"
                            : isRowTransport
                            ? "bg-yellow-50"
                            : ""
                        }`}
                      >
                        <td className="py-2 pr-3 font-mono">
                          {b.booking_date}
                        </td>
                        <td className="py-2 pr-3 font-mono">
                          {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} (
                          {b.duration_hours}
                          {isBm ? "j" : "h"})
                        </td>
                        {!isInstructorView && (
                          <>
                            <td className="py-2 pr-3 font-extrabold text-indigo-950">
                              {meta.fullName}
                            </td>
                            <td className="py-2 pr-3 font-mono font-bold text-slate-700">
                              {meta.phone}
                            </td>
                          </>
                        )}
                        <td className="py-2 pr-3 font-semibold">{instLabel}</td>
                        <td className="py-2 pr-3">
                          {b.booking_kind}
                          {isRowTransport && (
                            <span className="ml-2 rounded bg-yellow-300 px-1.5 py-0.5 text-xs font-extrabold uppercase text-yellow-950">
                              Transport ({activeTransportName})
                            </span>
                          )}
                          {mcFileLabel && b.status !== "CANCELLED" && (
                            <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-bold text-rose-900">
                              {isBm ? "Mohon batal:" : "Cancel req:"}{" "}
                              {mcFileLabel}
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                              b.status === "CANCELLED"
                                ? "bg-rose-100 text-rose-800"
                                : isPendingMc
                                ? "bg-amber-100 text-amber-900"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {statusText}
                          </span>
                        </td>
                        {!isInstructorView && (
                          <td className="py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {canCancelRow && (
                                <button
                                  type="button"
                                  disabled={cancellingBookingId === b.id}
                                  onClick={() => handleInitiateCancelBooking(b)}
                                  className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-800"
                                >
                                  {cancellingBookingId === b.id
                                    ? isBm
                                      ? "Membatalkan..."
                                      : "Cancelling..."
                                    : isStaff
                                    ? isBm
                                      ? "Sahkan MC atau batal kelas"
                                      : "Approve MC or cancel class"
                                    : daysLeft >= 3
                                    ? isBm
                                      ? "Batalkan kelas"
                                      : "Cancel class"
                                    : isBm
                                    ? "Mohon batal atau MC"
                                    : "Request cancel or MC"}
                                </button>
                              )}
                              {canUseWhatsApp && b.status !== "CANCELLED" && (
                                <a
                                  href={buildWhatsAppHref(
                                    isRowTransport
                                      ? activeTransportPhoneNormalized
                                      : normalizePhoneForWa(meta.phone),
                                    isRowTransport
                                      ? isBm
                                        ? `Peringatan Pengangkutan PLMR4U (${activeTransportName} ${activeTransportPhoneRaw}): Pengambilan calon ${meta.fullName} (Tel: ${meta.phone}) bagi ${b.booking_kind} (${instLabel}) pada ${b.booking_date} jam ${b.start_time.slice(
                                            0,
                                            5
                                          )}-${b.end_time.slice(0, 5)} (${
                                            b.duration_hours
                                          }j).`
                                        : `PLMR4U Transport Reminder (${activeTransportName} ${activeTransportPhoneRaw}): Candidate ${meta.fullName} (Tel: ${meta.phone}) pickup for ${b.booking_kind} (${instLabel}) on ${b.booking_date} at ${b.start_time.slice(
                                            0,
                                            5
                                          )}-${b.end_time.slice(0, 5)} (${
                                            b.duration_hours
                                          }h).`
                                      : isBm
                                      ? `Peringatan Jadual Calon PLMR4U (${meta.fullName} • ${meta.phone}): Kelas ${b.booking_kind} bersama ${instLabel} pada ${b.booking_date} jam ${b.start_time.slice(
                                          0,
                                          5
                                        )}-${b.end_time.slice(0, 5)} (${
                                          b.duration_hours
                                        }j).`
                                      : `PLMR4U Candidate Reminder (${meta.fullName} • ${meta.phone}): ${b.booking_kind} class with ${instLabel} on ${b.booking_date} at ${b.start_time.slice(
                                          0,
                                          5
                                        )}-${b.end_time.slice(0, 5)} (${
                                          b.duration_hours
                                        }h).`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                                    isRowTransport
                                      ? "border border-yellow-500 bg-yellow-300 text-yellow-950"
                                      : "bg-emerald-600 text-white"
                                  }`}
                                >
                                  {isRowTransport
                                    ? isBm
                                      ? `WA ${activeTransportName}`
                                      : `WA ${activeTransportName}`
                                    : isBm
                                    ? "WA Calon"
                                    : "WA Candidate"}
                                </a>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {activeSubTab === "FEEDBACK" && !isInstructorView && role !== "ADMIN1" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleSubmitReview}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
                {isBm
                  ? "PENILAIAN BINTANG & ULASAN PENGAJAR"
                  : "INSTRUCTOR STAR RATING & REVIEW"}
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                {isBm
                  ? "Pilih pengajar, beri bintang (1-5) dan ulasan. Ulasan akan dipaparkan di bahagian pengurusan."
                  : "Select instructor, give stars (1-5) and comment. Reviews will appear in management."}
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "PILIH PENGAJAR" : "SELECT INSTRUCTOR"}
              </label>
              <select
                value={reviewInstructorId}
                onChange={(e) => setReviewInstructorId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                {sortedActiveInstructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} (★ {inst.rating.toFixed(1)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "PENILAIAN BINTANG" : "STAR RATING"}
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewStars(star)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                      reviewStars === star
                        ? "bg-amber-500 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-800"
                    }`}
                  >
                    ★ {star}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "ULASAN / KOMEN" : "REVIEW COMMENT"}
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={
                  isBm
                    ? "Tulis ulasan pengajaran..."
                    : "Write teaching review..."
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-extrabold uppercase text-white"
            >
              {isBm ? "Hantar penilaian & ulasan" : "Submit rating & review"}
            </button>
          </form>
          <form
            onSubmit={handleSubmitComplaint}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
                {isBm
                  ? "RUANG ADUAN CALON / JADUAL"
                  : "CANDIDATE / SCHEDULE COMPLAINTS"}
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                {isBm
                  ? "Laporkan sebarang isu jadual, masa, kenderaan atau perkhidmatan di sini."
                  : "Report any schedule, timing, vehicle or service issue here."}
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "TAJUK ADUAN" : "COMPLAINT TITLE"}
              </label>
              <input
                type="text"
                value={complaintTitle}
                onChange={(e) => setComplaintTitle(e.target.value)}
                placeholder={
                  isBm
                    ? "cth: Pertukaran masa slot latihan"
                    : "e.g. Slot timing change"
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700">
                {isBm ? "BUTIRAN ADUAN" : "COMPLAINT DETAILS"}
              </label>
              <textarea
                rows={3}
                value={complaintDetails}
                onChange={(e) => setComplaintDetails(e.target.value)}
                placeholder={
                  isBm
                    ? "Terangkan aduan anda dengan jelas..."
                    : "Describe your complaint clearly..."
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-extrabold uppercase text-white"
            >
              {isBm ? "Hantar aduan" : "Submit complaint"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
export default ScheduleSection;