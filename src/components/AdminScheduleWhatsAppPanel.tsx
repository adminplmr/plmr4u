"use client";

import React, { useMemo, useState } from "react";
import { Instructor, Lang, PLMR_BANK_INFO, RoleType } from "@/lib/plmr4u-types";

export type BlockReasonType =
  | "EVENT"
  | "CUTI"
  | "MC"
  | "DEDICATED_CLASS"
  | "OPEN_OT";

export interface AdminScheduleBlock {
  id: string;
  date: string;
  instructorId: string; // "ALL" atau ID pengajar
  startHour: number;
  endHour: number;
  reasonType: BlockReasonType;
  label: string;
}

export interface WaRecipient {
  id: string;
  name: string;
  phone: string;
  detail: string;
  isTransport?: boolean;
}

export interface ComplaintItem {
  id: string;
  candidateName: string;
  message: string;
  createdAt: string;
}

export interface FiveStarReviewItem {
  id: string;
  candidateName: string;
  rating: number;
  comment: string;
}

interface AdminScheduleWhatsAppPanelProps {
  lang: Lang;
  role: RoleType;
  instructors: Instructor[];
  blocks: AdminScheduleBlock[];
  onAddBlock: (item: Omit<AdminScheduleBlock, "id">) => void;
  onRemoveBlock: (id: string) => void;
  transportPhone: string;
  onChangeTransportPhone: (phone: string) => void;
}

function normalizeWaPhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("60")) return digits;
  if (digits.startsWith("0")) return `6${digits}`;
  return `60${digits}`;
}

export function AdminScheduleWhatsAppPanel({
  lang,
  role,
  instructors,
  blocks,
  onAddBlock,
  onRemoveBlock,
  transportPhone,
  onChangeTransportPhone,
}: AdminScheduleWhatsAppPanelProps) {
  const isBm = lang === "BM";
  const isSuperadmin = role === "SUPERADMIN";

  // 1. Sekatan / Buka Slot OT
  const [blockDate, setBlockDate] = useState("2026-11-28");
  const [blockInstructorId, setBlockInstructorId] = useState("ALL");
  const [startHour, setStartHour] = useState(17);
  const [endHour, setEndHour] = useState(19);
  const [reasonType, setReasonType] = useState<BlockReasonType>("OPEN_OT");
  const [customLabel, setCustomLabel] = useState("SLOT OT (5PM - 7PM)");

  // 2. WhatsApp Reminder & Alert Transport
  const [driverWaInput, setDriverWaInput] = useState(
    transportPhone || PLMR_BANK_INFO.transportDriverPhone
  );
  const [recipients] = useState<WaRecipient[]>([
    {
      id: "WA-01",
      name: "Aiman Hakim (Calon D)",
      phone: "0123456789",
      detail: "28/11/2026 • 08:00–10:00 (KPP03)",
      isTransport: false,
    },
    {
      id: "WA-02",
      name: "Farah Nabila (Calon DA - Transport)",
      phone: "0198765432",
      detail: "28/11/2026 • 10:00–12:00 (Transport Zon A)",
      isTransport: true,
    },
  ]);
  const [bulkQueueOpen, setBulkQueueOpen] = useState(false);

  // 3. Pembatalan / MC / Penalti RM99
  const [cancelCandidateName, setCancelCandidateName] = useState("Calon PLMR");
  const [cancelCandidatePhone, setCancelCandidatePhone] = useState("0123456789");
  const [daysBeforeBooking, setDaysBeforeBooking] = useState(1);
  const [hasValidMc, setHasValidMc] = useState(false);
  const [mcFileName, setMcFileName] = useState("mc-doktor.pdf");
  const [cancelStatusText, setCancelStatusText] = useState<string | null>(null);

  // 4. Aduan Khusus Superadmin & Review 5 Bintang
  const [complaints, setComplaints] = useState<ComplaintItem[]>([
    {
      id: "CMP-01",
      candidateName: "Calon Sedia Ada",
      message: "Permintaan semakan jadual litar & penjadualan semula slot.",
      createdAt: "2026-11-28",
    },
  ]);
  const [newComplaintName, setNewComplaintName] = useState("");
  const [newComplaintText, setNewComplaintText] = useState("");

  const [fiveStarReviews] = useState<FiveStarReviewItem[]>([
    {
      id: "REV-01",
      candidateName: "Calon Lulus JPJ",
      rating: 5,
      comment: "Pengajar sabar, penerangan jelas dan proses mudah.",
    },
  ]);

  const instructorNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of instructors) m.set(i.id, i.display_name);
    return m;
  }, [instructors]);

  function handleSaveBlock(e: React.FormEvent) {
    e.preventDefault();
    if (endHour <= startHour) return;

    const defaultLabels: Record<BlockReasonType, string> = {
      EVENT: "SEKATAN EVENT",
      CUTI: "SEKATAN CUTI",
      MC: "SEKATAN MC",
      DEDICATED_CLASS: "SLOT KELAS KHAS (BFULL/B2/LORI/CERAMAH)",
      OPEN_OT: "BUKA SLOT OT",
    };

    onAddBlock({
      date: blockDate,
      instructorId: blockInstructorId,
      startHour,
      endHour,
      reasonType,
      label: customLabel.trim() || defaultLabels[reasonType],
    });
  }

  function buildWaLink(phone: string, text: string): string {
    const cleanPhone = normalizeWaPhone(phone);
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  }

  function handleProcessCancellation(e: React.FormEvent) {
    e.preventDefault();
    if (daysBeforeBooking >= 3) {
      setCancelStatusText(
        isBm
          ? `Pembatalan ${cancelCandidateName} dibenarkan (sekurang-kurangnya 3 hari awal). Tiada penalti.`
          : `Cancellation for ${cancelCandidateName} allowed (>= 3 days notice). No penalty.`
      );
      return;
    }

    if (hasValidMc) {
      setCancelStatusText(
        isBm
          ? `Pembatalan last-minute ${cancelCandidateName} disahkan dengan MC (${mcFileName}). Tiada penalti.`
          : `Last-minute cancellation for ${cancelCandidateName} approved with MC (${mcFileName}). No penalty.`
      );
      return;
    }

    setCancelStatusText(
      isBm
        ? `PENALTI RM${PLMR_BANK_INFO.lateCancelPenaltyRm} dikenakan ke atas ${cancelCandidateName} (bukan MC / kurang 3 hari). Sila hantar reminder penalti ke WhatsApp.`
        : `PENALTY RM${PLMR_BANK_INFO.lateCancelPenaltyRm} added for ${cancelCandidateName} (no MC / < 3 days). Send penalty reminder via WhatsApp.`
    );
  }

  function handleAddComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!newComplaintText.trim()) return;
    setComplaints((prev) => [
      {
        id: `CMP-${String(prev.length + 1).padStart(3, "0")}`,
        candidateName: newComplaintName.trim() || "Calon Portal",
        message: newComplaintText.trim(),
        createdAt: "2026-11-28",
      },
      ...prev,
    ]);
    setNewComplaintName("");
    setNewComplaintText("");
  }

  const penaltyWaLink = buildWaLink(
    cancelCandidatePhone,
    isBm
      ? `Assalamualaikum ${cancelCandidateName}, peringatan PLMR4U: Pembatalan lewat tanpa MC dikenakan penalti RM${PLMR_BANK_INFO.lateCancelPenaltyRm}. Bayaran ke ${PLMR_BANK_INFO.bankName} ${PLMR_BANK_INFO.accountNumber} (${PLMR_BANK_INFO.accountHolder}).`
      : `PLMR4U Reminder for ${cancelCandidateName}: Late cancellation without MC incurs a RM${PLMR_BANK_INFO.lateCancelPenaltyRm} penalty.`
  );

  return (
    <div className="space-y-5">
      {/* 1. SEKATAN JADUAL / BUKA SLOT OT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {isBm
                ? "Kawalan Sekatan Jadual & Buka Slot OT"
                : "Schedule Block Control & Open OT Slots"}
            </h2>
            <p className="text-xs text-slate-500">
              {isBm
                ? "Sekat mengikut tarikh, pengajar & julat jam (Event, Cuti, MC, Kelas Khas / Ceramah KPP/PSV/E-Hailing/GDL) atau buka slot OT."
                : "Block by date, instructor & time range (Event, Leave, MC, Dedicated Class/Talks) or open OT slots."}
            </p>
          </div>
          <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-extrabold text-white">
            {role}
          </span>
        </div>

        <form onSubmit={handleSaveBlock} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Tarikh" : "Date"}
            </label>
            <input
              type="date"
              value={blockDate}
              onChange={(e) => setBlockDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Pengajar" : "Instructor"}
            </label>
            <select
              value={blockInstructorId}
              onChange={(e) => setBlockInstructorId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="ALL">{isBm ? "Semua Pengajar" : "All Instructors"}</option>
              {instructors.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.display_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Dari Jam" : "Start Hour"}
            </label>
            <input
              type="number"
              min="8"
              max="20"
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Hingga Jam" : "End Hour"}
            </label>
            <input
              type="number"
              min="9"
              max="21"
              value={endHour}
              onChange={(e) => setEndHour(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Jenis Tindakan" : "Action Type"}
            </label>
            <select
              value={reasonType}
              onChange={(e) => setReasonType(e.target.value as BlockReasonType)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="OPEN_OT">{isBm ? "Buka Slot OT" : "Open OT Slot"}</option>
              <option value="EVENT">{isBm ? "Sekat: Event" : "Block: Event"}</option>
              <option value="CUTI">{isBm ? "Sekat: Cuti" : "Block: Leave"}</option>
              <option value="MC">{isBm ? "Sekat: MC" : "Block: MC"}</option>
              <option value="DEDICATED_CLASS">
                {isBm ? "Kelas Khas / Ceramah" : "Dedicated Class / Talk"}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Catatan / Kelas" : "Note / Class"}
            </label>
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="BFULL / CERAMAH KPP / OT"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-700"
            >
              {isBm ? "+ Simpan Sekatan / Slot OT" : "+ Save Block / OT Slot"}
            </button>
          </div>
        </form>

        {blocks.length > 0 && (
          <div className="mt-4 space-y-2">
            {blocks.map((blk) => (
              <div
                key={blk.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs"
              >
                <div>
                  <span className="font-extrabold text-slate-900">
                    {blk.date} • {String(blk.startHour).padStart(2, "0")}:00 –{" "}
                    {String(blk.endHour).padStart(2, "0")}:00
                  </span>{" "}
                  <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-900">
                    {blk.reasonType}
                  </span>{" "}
                  <span className="text-slate-700">
                    —{" "}
                    {blk.instructorId === "ALL"
                      ? isBm
                        ? "Semua Pengajar"
                        : "All Instructors"
                      : instructorNameMap.get(blk.instructorId) ?? blk.instructorId}{" "}
                    ({blk.label})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveBlock(blk.id)}
                  className="text-xs font-bold text-rose-600 hover:underline"
                >
                  {isBm ? "Buang" : "Remove"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. WHATSAPP REMINDER & ALERT TRANSPORT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {isBm
                ? "WhatsApp Reminder Kelas & Alert Transport"
                : "WhatsApp Class Reminder & Transport Alert"}
            </h2>
            <p className="text-xs text-slate-500">
              {isBm
                ? "Hantar satu-satu atau Send To All terus ke nombor WhatsApp calon & pemandu transport."
                : "Send one-by-one or Send To All directly to candidate & transport driver WhatsApp."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={driverWaInput}
              onChange={(e) => {
                setDriverWaInput(e.target.value);
                onChangeTransportPhone(e.target.value);
              }}
              className="w-36 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-mono"
              aria-label="Transport Driver WhatsApp"
            />
            <button
              type="button"
              onClick={() => setBulkQueueOpen((prev) => !prev)}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
            >
              {isBm ? "Send To All (WhatsApp)" : "Send To All (WhatsApp)"}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {recipients.map((rec) => {
            const reminderText = isBm
              ? `Peringatan Kelas PLMR4U untuk ${rec.name}: ${rec.detail}. Sila hadir tepat pada masa.`
              : `PLMR4U Class Reminder for ${rec.name}: ${rec.detail}.`;
            const alertDriverText = isBm
              ? `Alert Transport PLMR4U: Calon ${rec.name} (${rec.phone}) dijadualkan pada ${rec.detail}.`
              : `PLMR4U Transport Alert: Candidate ${rec.name} (${rec.phone}) scheduled at ${rec.detail}.`;

            return (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {rec.name}{" "}
                    <span className="font-mono text-[11px] text-slate-500">({rec.phone})</span>
                  </p>
                  <p className="text-[11px] text-slate-600">{rec.detail}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={buildWaLink(rec.phone, reminderText)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                  >
                    {isBm ? "Remind Calon (WA)" : "Remind Candidate (WA)"}
                  </a>

                  {rec.isTransport && (
                    <a
                      href={buildWaLink(driverWaInput, alertDriverText)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-600"
                    >
                      {isBm ? "Alert Driver Transport" : "Alert Transport Driver"}
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {bulkQueueOpen && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs">
            <p className="font-extrabold text-emerald-950">
              {isBm
                ? "Senarai Pautan Send To All (Klik untuk buka WhatsApp satu per satu):"
                : "Send To All Queue Links (Click to open WhatsApp):"}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {recipients.map((rec) => {
                const targetPhone = rec.isTransport ? driverWaInput : rec.phone;
                const msgText = rec.isTransport
                  ? `Alert Transport PLMR4U: ${rec.name} (${rec.phone}) - ${rec.detail}`
                  : `Peringatan Kelas PLMR4U: ${rec.name} - ${rec.detail}`;
                return (
                  <a
                    key={`bulk-${rec.id}`}
                    href={buildWaLink(targetPhone, msgText)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-emerald-400 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    WA: {rec.name} → {targetPhone}
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. PEMBATALAN / MC / PENALTI RM99 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">
          {isBm
            ? `Pembatalan Tempahan, MC & Penalti RM${PLMR_BANK_INFO.lateCancelPenaltyRm}`
            : `Booking Cancellation, MC & RM${PLMR_BANK_INFO.lateCancelPenaltyRm} Penalty`}
        </h2>

        <form onSubmit={handleProcessCancellation} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Nama Calon" : "Candidate Name"}
            </label>
            <input
              type="text"
              value={cancelCandidateName}
              onChange={(e) => setCancelCandidateName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "No. WhatsApp Calon" : "Candidate WhatsApp"}
            </label>
            <input
              type="text"
              value={cancelCandidatePhone}
              onChange={(e) => setCancelCandidatePhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Hari Sebelum Kelas" : "Days Before Class"}
            </label>
            <input
              type="number"
              min="0"
              max="30"
              value={daysBeforeBooking}
              onChange={(e) => setDaysBeforeBooking(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Fail MC (Jika Ada)" : "MC File (If Any)"}
            </label>
            <input
              type="text"
              value={mcFileName}
              onChange={(e) => setMcFileName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex flex-col justify-end gap-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={hasValidMc}
                onChange={(e) => setHasValidMc(e.target.checked)}
              />
              {isBm ? "MC Disahkan Admin" : "MC Approved by Admin"}
            </label>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
            >
              {isBm ? "Semak Pembatalan" : "Process Cancellation"}
            </button>
          </div>
        </form>

        {cancelStatusText && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
            <span>{cancelStatusText}</span>
            <a
              href={penaltyWaLink}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
            >
              {isBm ? "Hantar Reminder Penalti (WA)" : "Send Penalty Reminder (WA)"}
            </a>
          </div>
        )}
      </section>

      {/* 4. REVIEW 5 BINTANG & ADUAN KHUSUS SUPERADMIN */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-900">
            {isBm ? "Review 5 Bintang Terpamer (Semua Pengguna)" : "Displayed 5-Star Reviews"}
          </h3>
          <div className="mt-3 space-y-2">
            {fiveStarReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
              >
                <p className="font-extrabold text-amber-950">
                  {rev.candidateName} • {"★".repeat(rev.rating)}
                </p>
                <p className="mt-1 text-slate-700">{rev.comment}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-900">
            {isSuperadmin
              ? isBm
                ? "Aduan Calon (Khusus Paparan Superadmin Sahaja)"
                : "Candidate Complaints (Superadmin Only)"
              : isBm
              ? "Hantar Aduan Calon (Diteruskan ke Superadmin)"
              : "Submit Candidate Complaint (Routed to Superadmin)"}
          </h3>

          <form onSubmit={handleAddComplaint} className="mt-3 space-y-2">
            <input
              type="text"
              value={newComplaintName}
              onChange={(e) => setNewComplaintName(e.target.value)}
              placeholder={isBm ? "Nama / IC Calon" : "Candidate Name / IC"}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={newComplaintText}
              onChange={(e) => setNewComplaintText(e.target.value)}
              placeholder={isBm ? "Butiran aduan..." : "Complaint details..."}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              {isBm ? "Hantar Aduan" : "Submit Complaint"}
            </button>
          </form>

          {isSuperadmin ? (
            <div className="mt-4 space-y-2">
              {complaints.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs"
                >
                  <p className="font-extrabold text-rose-950">
                    {c.candidateName} ({c.createdAt})
                  </p>
                  <p className="mt-1 text-slate-800">{c.message}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500">
              {isBm
                ? "Aduan yang diterima hanya dipaparkan di portal Superadmin."
                : "Received complaints are only visible in the Superadmin portal."}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}