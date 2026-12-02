"use client";

import React, { useMemo, useState } from "react";
import { Lang } from "@/lib/plmr4u-types";

export type InstructorDateRangeMode = "SPECIFIC" | "WEEK" | "MONTH" | "YEAR";

export interface InstructorScheduleItem {
  id: string;
  date: string; // Format YYYY-MM-DD
  slotLabel: string;
  classCode: string;
  moduleCode?: string;
  candidateName: string;
  candidateIc?: string;
  candidatePhone?: string;
  instructorId?: string | null;
  instructorName?: string;
  status?: string;
}

interface InstructorScheduleReadOnlyProps {
  lang?: Lang;
  instructorId?: string | null;
  instructorLabel?: string;
  schedules: InstructorScheduleItem[];
}

function parseIsoDateLocal(iso: string): Date | null {
  const parts = String(iso || "").split("-").map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function computeEndDateFromMode(
  anchorDate: Date,
  mode: InstructorDateRangeMode
): Date {
  const end = new Date(anchorDate.getTime());
  if (mode === "SPECIFIC") {
    end.setHours(23, 59, 59, 999);
    return end;
  }
  if (mode === "WEEK") {
    // Seminggu (7 hari) dari tarikh dipilih
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return end;
  }
  if (mode === "MONTH") {
    // Sebulan dari tarikh dipilih
    end.setMonth(end.getMonth() + 1);
    end.setDate(end.getDate() - 1);
    end.setHours(23, 59, 59, 999);
    return end;
  }
  // Setahun dari tarikh dipilih
  end.setFullYear(end.getFullYear() + 1);
  end.setDate(end.getDate() - 1);
  end.setHours(23, 59, 59, 999);
  return end;
}

export function InstructorScheduleReadOnly({
  lang = "BM",
  instructorId,
  instructorLabel,
  schedules,
}: InstructorScheduleReadOnlyProps) {
  const isBm = lang === "BM";
  const isReadOnly = true; // Akses pengajar sentiasa paparan sahaja (read-only)

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getTodayIsoLocal()
  );
  const [rangeMode, setRangeMode] =
    useState<InstructorDateRangeMode>("SPECIFIC");

  const filteredSchedules = useMemo(() => {
    const startObj = parseIsoDateLocal(selectedDate);
    if (!startObj) return [];

    const startMs = startObj.getTime();
    const endObj = computeEndDateFromMode(startObj, rangeMode);
    const endMs = endObj.getTime();

    return schedules
      .filter((item) => {
        if (instructorId && item.instructorId && item.instructorId !== instructorId) {
          return false;
        }
        const itemDateObj = parseIsoDateLocal(item.date);
        if (!itemDateObj) return false;
        const itemMs = itemDateObj.getTime();
        return itemMs >= startMs && itemMs <= endMs;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return String(a.slotLabel).localeCompare(String(b.slotLabel));
      });
  }, [schedules, instructorId, selectedDate, rangeMode]);

  const rangeSummaryLabel = useMemo(() => {
    const startObj = parseIsoDateLocal(selectedDate);
    if (!startObj) return selectedDate;
    const endObj = computeEndDateFromMode(startObj, rangeMode);
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;

    if (rangeMode === "SPECIFIC") {
      return isBm
        ? `Tarikh spesifik: ${fmt(startObj)}`
        : `Specific date: ${fmt(startObj)}`;
    }
    return isBm
      ? `Julat tarikh: ${fmt(startObj)} hingga ${fmt(endObj)}`
      : `Date range: ${fmt(startObj)} to ${fmt(endObj)}`;
  }, [selectedDate, rangeMode, isBm]);

  const modeTabs: {
    id: InstructorDateRangeMode;
    labelBm: string;
    labelEn: string;
  }[] = [
    {
      id: "SPECIFIC",
      labelBm: "Tarikh Spesifik",
      labelEn: "Specific Date",
    },
    {
      id: "WEEK",
      labelBm: "Seminggu",
      labelEn: "1 Week",
    },
    {
      id: "MONTH",
      labelBm: "Sebulan",
      labelEn: "1 Month",
    },
    {
      id: "YEAR",
      labelBm: "Setahun",
      labelEn: "1 Year",
    },
  ];

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      {/* Header & Lencana Read-Only */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            {isBm
              ? "Jadual Kelas Pengajar"
              : "Instructor Class Schedule"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {instructorLabel ? `${instructorLabel} • ` : ""}
            {isBm
              ? "Paparan sahaja (read-only) — tiada pindaan atau tempahan dibenarkan."
              : "Read-only view — booking or editing is disabled."}
          </p>
        </div>

        <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-extrabold uppercase text-amber-900">
          {isBm ? "Paparan Sahaja (Read-Only)" : "Read-Only"}
        </span>
      </div>

      {/* Kawalan Semakan Tarikh */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-extrabold uppercase text-slate-700">
              {isBm ? "Pilih Tarikh Rujukan" : "Select Reference Date"}
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {modeTabs.map((tab) => {
              const active = rangeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRangeMode(tab.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    active
                      ? "bg-amber-600 text-white shadow-sm"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {isBm ? tab.labelBm : tab.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
          <span>{rangeSummaryLabel}</span>
          <span>
            {isBm
              ? `Jumlah sesi ditemui: ${filteredSchedules.length}`
              : `Sessions found: ${filteredSchedules.length}`}
          </span>
        </div>
      </div>

      {/* Jadual Kelas (Paparan Sahaja / Read-Only) */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase text-slate-700">
              <th className="px-3 py-2.5">{isBm ? "Tarikh" : "Date"}</th>
              <th className="px-3 py-2.5">{isBm ? "Slot / Masa" : "Slot / Time"}</th>
              <th className="px-3 py-2.5">{isBm ? "Kelas" : "Class"}</th>
              <th className="px-3 py-2.5">{isBm ? "Modul" : "Module"}</th>
              <th className="px-3 py-2.5">{isBm ? "Nama Calon" : "Candidate"}</th>
              <th className="px-3 py-2.5">{isBm ? "Status" : "Status"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredSchedules.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-3 py-6 text-center text-xs text-slate-500"
                >
                  {isBm
                    ? "Tiada jadual kelas bagi tarikh / julat masa yang dipilih."
                    : "No class schedules found for the selected date / range."}
                </td>
              </tr>
            ) : (
              filteredSchedules.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-slate-900">
                    {row.date}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-800">
                    {row.slotLabel}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-bold text-indigo-900">
                    {row.classCode}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                    {row.moduleCode || "-"}
                  </td>
                  <td className="px-3 py-2.5 font-bold uppercase text-slate-900">
                    {row.candidateName}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {row.status || (isBm ? "Dijadualkan" : "Scheduled")}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Tiada butang aksi ubah/tempah kerana isReadOnly === true */}
      {isReadOnly && (
        <p className="text-[11px] text-slate-400">
          {isBm
            ? "Akses Pengajar: mod baca sahaja aktif."
            : "Instructor Access: read-only mode is active."}
        </p>
      )}
    </div>
  );
}