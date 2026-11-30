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
import { PaymentAddOnItem } from "@/components/PaymentGatePanel";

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
  onBookingCreated: () => void;
  onUpdateInstructorRating?: (instructorId: string, starsGiven: number) => void;
  onAddReviewToSuperadmin?: (item: Omit<CandidateReviewItem, "id" | "createdAt">) => void;
  onAddComplaintToSuperadmin?: (
    item: Omit<CandidateComplaintItem, "id" | "createdAt">
  ) => void;
  externalAddOns?: PaymentAddOnItem[];
  onAddPenaltyAddOn?: (item: PaymentAddOnItem) => void;
}

type InstructorPeriodScope = "DATE" | "WEEK" | "MONTH" | "YEAR";

const ALL_SLOTS = [
  { start: "08:00", end: "09:00", label: "08:00–09:00", sub: "8:00 AM–9:00 AM", isBreak: false },
  { start: "09:00", end: "10:00", label: "09:00–10:00", sub: "9:00 AM–10:00 AM", isBreak: false },
  { start: "10:00", end: "11:00", label: "10:00–11:00", sub: "10:00 AM–11:00 AM", isBreak: false },
  { start: "11:00", end: "12:00", label: "11:00–12:00", sub: "11:00 AM–12:00 PM", isBreak: false },
  { start: "12:00", end: "13:00", label: "12:00–13:00", sub: "12:00 PM–1:00 PM", isBreak: false },
  { start: "13:00", end: "14:00", label: "13:00–14:00", sub: "1:00 PM–2:00 PM (Rehat)", isBreak: true },
  { start: "14:00", end: "15:00", label: "14:00–15:00", sub: "2:00 PM–3:00 PM", isBreak: false },
  { start: "15:00", end: "16:00", label: "15:00–16:00", sub: "3:00 PM–4:00 PM", isBreak: false },
  { start: "16:00", end: "17:00", label: "16:00–17:00", sub: "4:00 PM–5:00 PM", isBreak: false },
];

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

function getScopeRange(
  anchorIso: string,
  scope: InstructorPeriodScope
): { startIso: string; endIso: string } {
  if (scope === "DATE") {
    return { startIso: anchorIso, endIso: anchorIso };
  }

  const base = parseIsoDate(anchorIso);

  if (scope === "WEEK") {
    // Minggu kalendar: Isnin (1) hingga Ahad (0)
    const dayOfWeek = base.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return {
      startIso: formatDateLocal(monday),
      endIso: formatDateLocal(sunday),
    };
  }

  if (scope === "MONTH") {
    const firstDay = new Date(base.getFullYear(), base.getMonth(), 1);
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    return {
      startIso: formatDateLocal(firstDay),
      endIso: formatDateLocal(lastDay),
    };
  }

  const firstOfYear = new Date(base.getFullYear(), 0, 1);
  const lastOfYear = new Date(base.getFullYear(), 11, 31);
  return {
    startIso: formatDateLocal(firstOfYear),
    endIso: formatDateLocal(lastOfYear),
  };
}

function getDatesInRange(startIso: string, daysCount: number): string[] {
  const arr: string[] = [];
  for (let i = 0; i < daysCount; i++) {
    arr.push(addDaysIso(startIso, i));
  }
  return arr;
}

export function ScheduleSection({
  lang,
  role,
  candidateCategory,
  mode,
  instructors,
  enrollments,
  bookings,
  loading,
  loggedInInstructorId,
  enrollmentId,
  candidateId,
  onBookingCreated,
}: ScheduleSectionProps) {
  const isBm = lang === "BM";
  const isInstructorView = mode === "INSTRUCTOR_VIEW";

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso());
  const [instructorPeriod, setInstructorPeriod] = useState<InstructorPeriodScope>("DATE");
  const [durationHours, setDurationHours] = useState<number>(2);
  const [selectedInstructorId, setSelectedInstructorId] = useState<string>("");
  const [hasInitializedInstructor, setHasInitializedInstructor] = useState<boolean>(false);
  const [selectedSlotStart, setSelectedSlotStart] = useState<string>("");
  const [bookingKind, setBookingKind] = useState<string>("CIRCUIT");
  const [activeSubTab, setActiveSubTab] = useState<"BOOK" | "LIST">("BOOK");

  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    if (isInstructorView && !hasInitializedInstructor) {
      if (loggedInInstructorId) {
        setSelectedInstructorId(loggedInInstructorId);
        setHasInitializedInstructor(true);
      } else if (instructors.length > 0) {
        setSelectedInstructorId("");
        setHasInitializedInstructor(true);
      }
    }
  }, [isInstructorView, loggedInInstructorId, instructors, hasInitializedInstructor]);

  const { startIso: effectiveStartDate, endIso: effectiveEndDate } = useMemo(
    () => getScopeRange(selectedDate, instructorPeriod),
    [selectedDate, instructorPeriod]
  );

  const weekDates = useMemo(() => {
    if (!isInstructorView || instructorPeriod !== "WEEK") return [];
    return getDatesInRange(effectiveStartDate, 7);
  }, [isInstructorView, instructorPeriod, effectiveStartDate]);

  const displayedInstructors = useMemo(() => {
    if (!isInstructorView) return instructors;
    if (!selectedInstructorId) return instructors;
    return instructors.filter((inst) => inst.id === selectedInstructorId);
  }, [isInstructorView, instructors, selectedInstructorId]);

  const instructorNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const inst of instructors) {
      map.set(inst.id, inst.display_name);
    }
    return map;
  }, [instructors]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (isInstructorView) {
        if (b.booking_date < effectiveStartDate || b.booking_date > effectiveEndDate) {
          return false;
        }
        if (selectedInstructorId && b.instructor_id !== selectedInstructorId) return false;
        return true;
      }

      if (selectedDate && b.booking_date !== selectedDate) return false;
      if (candidateId && role === "CANDIDATE" && b.candidate_id !== candidateId) {
        return false;
      }
      return true;
    });
  }, [
    bookings,
    isInstructorView,
    effectiveStartDate,
    effectiveEndDate,
    selectedInstructorId,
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
        ? `Minggu (${effectiveStartDate} – ${effectiveEndDate})`
        : `Week (${effectiveStartDate} – ${effectiveEndDate})`;
    }
    if (instructorPeriod === "MONTH") {
      return isBm
        ? `Bulan (${effectiveStartDate} – ${effectiveEndDate})`
        : `Month (${effectiveStartDate} – ${effectiveEndDate})`;
    }
    return isBm
      ? `Tahun (${effectiveStartDate} – ${effectiveEndDate})`
      : `Year (${effectiveStartDate} – ${effectiveEndDate})`;
  }, [instructorPeriod, selectedDate, effectiveStartDate, effectiveEndDate, isBm]);

  function isSlotBookedForInstructorOnDate(
    instructorId: string,
    targetDate: string,
    slotStart: string
  ): BookingRow | null {
    const found = bookings.find(
      (b) =>
        b.instructor_id === instructorId &&
        b.booking_date === targetDate &&
        b.status !== "CANCELLED" &&
        b.start_time.slice(0, 5) === slotStart
    );
    return found || null;
  }

  function hasEnoughHoursFromSlot(slotIndex: number): boolean {
    if (durationHours <= 1) return true;
    const needed = durationHours;
    for (let offset = 0; offset < needed; offset++) {
      const target = ALL_SLOTS[slotIndex + offset];
      if (!target || target.isBreak) {
        return false;
      }
    }
    return true;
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

    const effectiveEnrollmentId =
      enrollmentId || enrollments.find((x) => x.candidate_id === candidateId)?.id || "";
    const effectiveCandidateId =
      candidateId || enrollments.find((x) => x.id === effectiveEnrollmentId)?.candidate_id || "";

    if (!effectiveCandidateId || !effectiveEnrollmentId) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Tiada rekod calon atau pakej aktif ditemui untuk tempahan ini."
          : "No active candidate or enrollment record found for booking.",
      });
      return;
    }

    const startHourNum = Number(selectedSlotStart.split(":")[0]);
    const endHourStr = `${String(startHourNum + durationHours).padStart(2, "0")}:00`;

    setSubmitting(true);
    const { error } = await supabase.from("bookings").insert({
      enrollment_id: effectiveEnrollmentId,
      candidate_id: effectiveCandidateId,
      instructor_id: selectedInstructorId,
      booking_kind: bookingKind,
      booking_date: selectedDate,
      start_time: `${selectedSlotStart}:00`,
      end_time: `${endHourStr}:00`,
      duration_hours: durationHours,
      status: "CONFIRMED",
    });
    setSubmitting(false);

    if (error) {
      setStatusMsg({
        type: "err",
        text: isBm ? `Gagal menyimpan tempahan: ${error.message}` : `Booking failed: ${error.message}`,
      });
      return;
    }

    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Tempahan berjaya disimpan (${selectedDate} • ${selectedSlotStart}–${endHourStr}).`
        : `Booking confirmed (${selectedDate} • ${selectedSlotStart}–${endHourStr}).`,
    });
    setSelectedSlotStart("");
    onBookingCreated();
  }

  function renderSlotGridForDate(inst: Instructor, targetDate: string) {
    return (
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
        {ALL_SLOTS.map((slot, idx) => {
          const bookedRow = isSlotBookedForInstructorOnDate(inst.id, targetDate, slot.start);
          const enoughHours = hasEnoughHoursFromSlot(idx);
          const isSelected =
            !isInstructorView &&
            selectedInstructorId === inst.id &&
            selectedSlotStart === slot.start;

          if (slot.isBreak) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-rose-900">{slot.label}</div>
                <div className="text-[11px] font-medium text-rose-700">{slot.sub}</div>
                <div className="mt-1 text-[11px] font-bold text-rose-700">
                  {isBm ? "Rehat" : "Break"}
                </div>
              </div>
            );
          }

          if (bookedRow) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-amber-950">{slot.label}</div>
                <div className="text-[11px] font-medium text-amber-800">{slot.sub}</div>
                <div className="mt-1 text-[11px] font-extrabold text-amber-900">
                  {isBm ? "Sudah Ditempah" : "Booked"} ({bookedRow.duration_hours}j)
                </div>
              </div>
            );
          }

          if (!enoughHours) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/30 p-3 text-center opacity-70"
              >
                <div className="text-xs font-bold text-slate-400">{slot.label}</div>
                <div className="text-[11px] text-slate-400">{slot.sub}</div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">
                  {isBm ? "Tak cukup jam" : "Not enough hours"}
                </div>
              </div>
            );
          }

          if (isInstructorView) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-emerald-950">{slot.label}</div>
                <div className="text-[11px] font-medium text-emerald-800">{slot.sub}</div>
                <div className="mt-1 text-[11px] font-bold text-emerald-700">
                  {isBm ? "Kosong" : "Available"}
                </div>
              </div>
            );
          }

          return (
            <button
              key={slot.start}
              type="button"
              onClick={() => {
                setSelectedInstructorId(inst.id);
                setSelectedSlotStart(slot.start);
              }}
              className={`rounded-xl border p-3 text-center transition ${
                isSelected
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-emerald-300 bg-emerald-50/60 text-emerald-950 hover:bg-emerald-100"
              }`}
            >
              <div className="text-xs font-extrabold">{slot.label}</div>
              <div
                className={`text-[11px] font-medium ${
                  isSelected ? "text-indigo-100" : "text-emerald-800"
                }`}
              >
                {slot.sub}
              </div>
              <div
                className={`mt-1 text-[11px] font-bold ${
                  isSelected ? "text-white" : "text-emerald-700"
                }`}
              >
                {isBm ? `Tempah (${durationHours}j)` : `Book (${durationHours}h)`}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Tab Dalaman */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab("BOOK")}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
            activeSubTab === "BOOK"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isInstructorView
            ? isBm
              ? "Jadual Slot Pengajar"
              : "Instructor Slot Schedule"
            : isBm
            ? "Tempah Jadual Kelas"
            : "Book Class Schedule"}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("LIST")}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
            activeSubTab === "LIST"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm
            ? `Senarai Tempahan (${filteredBookings.length})`
            : `Bookings List (${filteredBookings.length})`}
        </button>
      </div>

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

      {activeSubTab === "LIST" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-900">
            {isInstructorView
              ? isBm
                ? `Senarai Tempahan Pengajar (${periodLabelText})`
                : `Instructor Bookings (${periodLabelText})`
              : isBm
              ? `Senarai Tempahan Mengikut Tarikh (${selectedDate})`
              : `Bookings List by Date (${selectedDate})`}
          </h3>

          {filteredBookings.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              {isBm
                ? "Tiada tempahan direkodkan pada tarikh/tempoh ini."
                : "No bookings recorded for this date or period."}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3 font-bold">Tarikh</th>
                    <th className="py-2 pr-3 font-bold">Masa</th>
                    <th className="py-2 pr-3 font-bold">Pengajar</th>
                    <th className="py-2 pr-3 font-bold">Jenis</th>
                    <th className="py-2 pr-3 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-mono">{b.booking_date}</td>
                      <td className="py-2 pr-3 font-mono">
                        {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} ({b.duration_hours}j)
                      </td>
                      <td className="py-2 pr-3 font-semibold">
                        {instructorNameMap.get(b.instructor_id) || b.instructor_id.slice(0, 8)}
                      </td>
                      <td className="py-2 pr-3">{b.booking_kind}</td>
                      <td className="py-2 pr-3">
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Panel Penapis */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">
              {isInstructorView
                ? isBm
                  ? "Tapis Jadual Pengajar (Ikut Nama Pengajar, Tempoh & Tarikh)"
                  : "Filter Instructor Schedule (By Instructor, Period & Date)"
                : isBm
                ? "Pilih Kriteria Kelas & Slot Masa"
                : "Select Class Criteria & Time Slot"}
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isInstructorView
                    ? isBm
                      ? "1. Tarikh Kelas"
                      : "1. Class Date"
                    : isBm
                    ? "1. Tarikh Kelas"
                    : "1. Class Date"}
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
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "2. Tempoh Semakan Jadual" : "2. Schedule View Period"}
                  </label>
                  <select
                    value={instructorPeriod}
                    onChange={(e) => {
                      setInstructorPeriod(e.target.value as InstructorPeriodScope);
                      setSelectedSlotStart("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="DATE">
                      {isBm ? "Ikut Tarikh" : "By Date"}
                    </option>
                    <option value="WEEK">
                      {isBm ? "Minggu" : "Week"}
                    </option>
                    <option value="MONTH">
                      {isBm ? "Bulan" : "Month"}
                    </option>
                    <option value="YEAR">
                      {isBm ? "Tahun" : "Year"}
                    </option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "2. Tempoh Sesi" : "2. Session Duration"}
                  </label>
                  <select
                    value={durationHours}
                    onChange={(e) => {
                      setDurationHours(Number(e.target.value));
                      setSelectedSlotStart("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value={1}>{isBm ? "1 Jam (1j)" : "1 Hour (1h)"}</option>
                    <option value={2}>{isBm ? "2 Jam (2j)" : "2 Hours (2h)"}</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isInstructorView
                    ? isBm
                      ? "3. Nama Pengajar"
                      : "3. Instructor Name"
                    : isBm
                    ? "3. Pilihan Pengajar"
                    : "3. Instructor Selection"}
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
                    {isBm ? "Semua Pengajar" : "All Instructors"}
                  </option>
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.display_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isInstructorView && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                <div>
                  <span className="font-bold">
                    {isBm ? "Julat Dipaparkan: " : "Showing Range: "}
                  </span>
                  <span className="font-extrabold text-indigo-700">{periodLabelText}</span>
                </div>
                <span className="font-semibold text-slate-600">
                  {isBm
                    ? `Jumlah Tempahan Dalam Tempoh: ${filteredBookings.length}`
                    : `Bookings in Period: ${filteredBookings.length}`}
                </span>
              </div>
            )}

            {!isInstructorView && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Jenis Latihan" : "Training Type"}
                  </label>
                  <select
                    value={bookingKind}
                    onChange={(e) => setBookingKind(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CIRCUIT">Litar (Circuit)</option>
                    <option value="ROAD">Jalan Raya (Road)</option>
                    <option value="KPP02">KPP02</option>
                    <option value="KPP03">KPP03</option>
                  </select>
                </div>
                <div className="flex items-end text-xs text-slate-500">
                  {isBm
                    ? `Kategori aktif: ${candidateCategory}`
                    : `Active category: ${candidateCategory}`}
                </div>
              </div>
            )}
          </div>

          {/* Grid Keseluruhan Jadual Slot Masa */}
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              {isBm ? "Memuatkan jadual..." : "Loading schedule..."}
            </div>
          ) : displayedInstructors.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              {isBm ? "Tiada rekod pengajar ditemui." : "No instructor records found."}
            </div>
          ) : (
            <div className="space-y-4">
              {displayedInstructors.map((inst) => {
                const instPeriodBookings = bookings.filter(
                  (b) =>
                    b.instructor_id === inst.id &&
                    b.booking_date >= effectiveStartDate &&
                    b.booking_date <= effectiveEndDate &&
                    b.status !== "CANCELLED"
                );

                return (
                  <div
                    key={inst.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold uppercase text-slate-900">
                          {inst.display_name}
                        </h3>
                        {inst.rating_avg !== undefined && inst.rating_avg !== null && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            ★ {Number(inst.rating_avg).toFixed(1)} / 5.0
                          </span>
                        )}
                        {inst.gender && (
                          <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                            {inst.gender}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-slate-500">
                        {isInstructorView ? periodLabelText : `${durationHours} Jam • ${selectedDate}`}
                      </span>
                    </div>

                    {!isInstructorView || instructorPeriod === "DATE" ? (
                      <div className="mt-4">{renderSlotGridForDate(inst, selectedDate)}</div>
                    ) : instructorPeriod === "WEEK" ? (
                      <div className="mt-4 space-y-4">
                        {weekDates.map((dayStr) => {
                          const dayBookingsCount = instPeriodBookings.filter(
                            (b) => b.booking_date === dayStr
                          ).length;
                          return (
                            <div
                              key={dayStr}
                              className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5"
                            >
                              <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-slate-800">
                                <span>Tarikh: {dayStr}</span>
                                <span className="text-[11px] font-bold text-slate-500">
                                  {dayBookingsCount > 0
                                    ? `${dayBookingsCount} tempahan`
                                    : "Tiada tempahan"}
                                </span>
                              </div>
                              {renderSlotGridForDate(inst, dayStr)}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                        <div className="text-xs font-extrabold text-slate-800">
                          {isBm
                            ? `Ringkasan Jadual ${periodLabelText}`
                            : `Schedule Summary (${periodLabelText})`}
                        </div>
                        {instPeriodBookings.length === 0 ? (
                          <p className="mt-2 text-xs text-slate-500">
                            {isBm
                              ? `Tiada tempahan calon direkodkan dalam julat ${periodLabelText}. Pilih "Ikut Tarikh" pada dropdown untuk melihat slot bagi mana-mana tarikh tertentu.`
                              : `No candidate bookings recorded in ${periodLabelText}. Select "By Date" in the dropdown to inspect slots for a specific date.`}
                          </p>
                        ) : (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {instPeriodBookings.map((b) => (
                              <span
                                key={b.id}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950"
                              >
                                {b.booking_date} • {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} (
                                {b.duration_hours}j • {b.booking_kind})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Butang Sahkan Tempahan (Hanya untuk mod BOOKING) */}
          {!isInstructorView && selectedSlotStart && selectedInstructorId && (
            <form
              onSubmit={handleConfirmBooking}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4"
            >
              <div className="text-xs text-indigo-950">
                <span className="font-bold">
                  {isBm ? "Slot Terpilih: " : "Selected Slot: "}
                </span>
                <span className="font-extrabold">
                  {instructorNameMap.get(selectedInstructorId) || ""} • {selectedDate} •{" "}
                  {selectedSlotStart} ({durationHours}j)
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting
                  ? isBm
                    ? "Menyimpan..."
                    : "Saving..."
                  : isBm
                  ? "Sahkan Tempahan"
                  : "Confirm Booking"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}