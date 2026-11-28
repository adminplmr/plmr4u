"use client";

import React, { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CandidateComplaintItem,
  CandidateReviewItem,
  Instructor,
  Lang,
  PLMR_BANK_INFO,
  sortByRatingThenName,
} from "@/lib/plmr4u-types";

interface SuperadminSectionProps {
  lang: Lang;
  instructors: Instructor[];
  candidateReviews?: CandidateReviewItem[];
  candidateComplaints?: CandidateComplaintItem[];
  onRefresh: () => Promise<void>;
}

function parseClassList(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
}

function formatClassField(val: unknown): string {
  if (Array.isArray(val)) {
    const cleaned = val.map((x) => String(x || "").trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned.join(", ") : "-";
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : "-";
  }
  return "-";
}

export function SuperadminSection({
  lang,
  instructors,
  candidateReviews = [],
  candidateComplaints = [],
  onRefresh,
}: SuperadminSectionProps) {
  const isBm = lang === "BM";

  const [displayName, setDisplayName] = useState("");
  const [icNo, setIcNo] = useState("");
  const [isFemale, setIsFemale] = useState(false);
  const [ratingAvg, setRatingAvg] = useState("4.8");
  const [spimInput, setSpimInput] = useState("D, DA");
  const [qtiInput, setQtiInput] = useState("");
  const [kppInput, setKppInput] = useState("");
  const [vocationalInput, setVocationalInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const sortedInstructors = useMemo(
    () => sortByRatingThenName(instructors),
    [instructors]
  );

  async function handleAddInstructor(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const cleanName = displayName.trim().toUpperCase();
    const cleanIc = icNo.trim();
    const parsedRating = Number(ratingAvg);

    if (!cleanName) {
      setMsg({
        type: "err",
        text: isBm ? "Sila masukkan nama pengajar." : "Please enter instructor name.",
      });
      return;
    }

    if (!cleanIc) {
      setMsg({
        type: "err",
        text: isBm
          ? "Sila masukkan No. Kad Pengenalan (IC) pengajar."
          : "Please enter instructor IC number.",
      });
      return;
    }

    const safeRating = Number.isFinite(parsedRating)
      ? Math.min(5, Math.max(0, parsedRating))
      : 4.5;

    setSaving(true);

    const fullPayload = {
      display_name: cleanName,
      ic_no: cleanIc,
      is_female: isFemale,
      is_active: true,
      rating_avg: safeRating,
      spim_classes: parseClassList(spimInput),
      qti_classes: parseClassList(qtiInput),
      kpp_classes: parseClassList(kppInput),
      vocational_classes: parseClassList(vocationalInput),
    };

    let { error } = await supabase.from("instructors").insert(fullPayload);

    if (error) {
      const basicPayload = {
        display_name: cleanName,
        is_female: isFemale,
        is_active: true,
        rating_avg: safeRating,
      };
      const fallbackRes = await supabase.from("instructors").insert(basicPayload);
      error = fallbackRes.error;
    }

    setSaving(false);

    if (error) {
      setMsg({ type: "err", text: error.message });
      return;
    }

    setDisplayName("");
    setIcNo("");
    setIsFemale(false);
    setRatingAvg("4.8");
    setSpimInput("D, DA");
    setQtiInput("");
    setKppInput("");
    setVocationalInput("");
    setMsg({
      type: "ok",
      text: isBm
        ? `Pengajar ${cleanName} berjaya ditambah dan disusun mengikut rating & A–Z.`
        : `Instructor ${cleanName} added and sorted by rating & A–Z.`,
    });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {isBm
                ? "Panel Superadmin — Daftar & Kelayakan Pengajar"
                : "Superadmin Panel — Instructor Registration & Qualifications"}
            </h2>
            <p className="text-xs text-slate-500">
              {isBm
                ? `ID & Kata Laluan Pengajar menggunakan No. Kad Pengenalan • Kapasiti Motor: maks ${PLMR_BANK_INFO.motorMaxCandidatesPerSlot} calon/slot.`
                : `Instructor ID & Password use IC number • Motor capacity: max ${PLMR_BANK_INFO.motorMaxCandidatesPerSlot} candidates/slot.`}
            </p>
          </div>
          <span className="rounded-lg bg-indigo-100 px-2.5 py-1 text-[11px] font-extrabold text-indigo-900">
            SUPERADMIN
          </span>
        </div>

        {msg && (
          <div
            className={`mt-4 rounded-xl border p-3 text-xs font-bold ${
              msg.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {msg.text}
          </div>
        )}

        <form onSubmit={handleAddInstructor} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Nama Pengajar" : "Instructor Name"}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="cth: MARZIAH / SHAROOL"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "IC Pengajar (ID & Kata Laluan)" : "Instructor IC (ID & Password)"}
            </label>
            <input
              type="text"
              value={icNo}
              onChange={(e) => setIcNo(e.target.value)}
              placeholder="cth: 661019045566"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Rating (0.0 – 5.0)" : "Rating (0.0 – 5.0)"}
            </label>
            <input
              type="number"
              min="0"
              max="5"
              step="0.1"
              value={ratingAvg}
              onChange={(e) => setRatingAvg(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={isFemale}
                onChange={(e) => setIsFemale(e.target.checked)}
              />
              {isBm ? "Jurulatih Wanita" : "Female Instructor"}
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              SPIM ({isBm ? "Kelas Mengajar" : "Teaching Classes"})
            </label>
            <input
              type="text"
              value={spimInput}
              onChange={(e) => setSpimInput(e.target.value)}
              placeholder="D, DA, B2, B"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              QTI ({isBm ? "Kelas Penilaian" : "Testing Classes"})
            </label>
            <input
              type="text"
              value={qtiInput}
              onChange={(e) => setQtiInput(e.target.value)}
              placeholder="D, DA, B2"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              KPP ({isBm ? "Kelas KPP" : "KPP Classes"})
            </label>
            <input
              type="text"
              value={kppInput}
              onChange={(e) => setKppInput(e.target.value)}
              placeholder="MOTOR KERETA"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Vokasional" : "Vocational"}
            </label>
            <input
              type="text"
              value={vocationalInput}
              onChange={(e) => setVocationalInput(e.target.value)}
              placeholder="TEKSI/EHAILING, LORI, BAS"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving
                ? isBm
                  ? "Menyimpan..."
                  : "Saving..."
                : isBm
                ? "+ Tambah Pengajar"
                : "+ Add Instructor"}
            </button>
          </div>
        </form>
      </section>

      {/* Ulasan / Review Calon PLMR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">
          {isBm
            ? "Ulasan / Review Calon PLMR Terhadap Cikgu"
            : "Candidate Reviews Of Teachers"}{" "}
          ({candidateReviews.length})
        </h3>
        {candidateReviews.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            {isBm
              ? "Belum ada ulasan / review dihantar oleh Calon PLMR."
              : "No reviews submitted by Calon PLMR yet."}
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {candidateReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-950">{rev.instructorName}</span>
                  <span className="rounded bg-amber-200 px-2 py-0.5 text-[11px] font-extrabold text-amber-950">
                    ★ {rev.stars} / 5.0
                  </span>
                </div>
                <p className="mt-1.5 text-slate-800">{rev.comment}</p>
                <p className="mt-2 text-[11px] text-slate-500">
                  {isBm ? "Calon:" : "Candidate:"} {rev.candidateId} • {rev.createdAt}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Aduan Terus Dari Portal Calon PLMR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">
          {isBm
            ? "Aduan Terus Dari Calon PLMR (Khusus Superadmin)"
            : "Direct Complaints From Calon PLMR (Superadmin Only)"}{" "}
          ({candidateComplaints.length})
        </h3>
        {candidateComplaints.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            {isBm
              ? "Tiada aduan baharu diterima daripada Calon PLMR."
              : "No new complaints received from Calon PLMR."}
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {candidateComplaints.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs"
              >
                <p className="font-extrabold text-rose-950">
                  {c.candidateId} ({c.createdAt})
                </p>
                <p className="mt-1 text-slate-800">{c.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">
          {isBm
            ? "Senarai Pengajar (Rating Tertinggi Di Atas • Susunan A–Z)"
            : "Instructors List (Highest Rating First • A–Z Order)"}{" "}
          ({sortedInstructors.length})
        </h3>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sortedInstructors.map((inst) => (
            <div
              key={inst.id}
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-900">
                  {inst.display_name}
                </span>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-900">
                  ★ {inst.rating_avg ?? "-"} / 5.0
                </span>
              </div>

              {inst.ic_no && (
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  IC: {inst.ic_no}
                </p>
              )}

              <div className="mt-2.5 space-y-1 text-[11px] text-slate-700">
                <p>
                  <strong className="text-slate-900">SPIM:</strong>{" "}
                  {formatClassField(inst.spim_classes)}
                </p>
                <p>
                  <strong className="text-slate-900">QTI:</strong>{" "}
                  {formatClassField(inst.qti_classes)}
                </p>
                <p>
                  <strong className="text-slate-900">KPP:</strong>{" "}
                  {formatClassField(inst.kpp_classes)}
                </p>
                <p>
                  <strong className="text-slate-900">
                    {isBm ? "Vokasional:" : "Vocational:"}
                  </strong>{" "}
                  {formatClassField(inst.vocational_classes)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}