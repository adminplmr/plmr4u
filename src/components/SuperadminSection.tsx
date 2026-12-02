"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Lang } from "@/lib/plmr4u-types";

interface CandidateRow {
  id: string;
  full_name: string | null;
  ic_number: string | null;
  phone: string | null;
  emergency_phone: string | null;
  candidate_type: string | null;
  ldl_start_date: string | null;
  created_at?: string | null;
}

interface SuperadminSectionProps {
  lang?: Lang;
}

export function SuperadminSection({ lang = "BM" }: SuperadminSectionProps) {
  const isBm = lang === "BM";

  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    const { data, error } = await supabase
      .from("users")
      .select(
        "id, full_name, ic_number, phone, emergency_phone, candidate_type, ldl_start_date, created_at"
      )
      .eq("role", "CANDIDATE")
      .order("created_at", { ascending: false });

    setLoading(false);

    if (error) {
      setErrorMsg(
        isBm
          ? `Gagal memuatkan senarai calon: ${error.message}`
          : `Failed to load candidates: ${error.message}`
      );
      return;
    }

    setCandidates(Array.isArray(data) ? (data as CandidateRow[]) : []);
  }, [isBm]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const filteredCandidates = candidates.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(c.full_name || "").toLowerCase().includes(q) ||
      String(c.ic_number || "").toLowerCase().includes(q) ||
      String(c.phone || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            {isBm
              ? "Superadmin — Senarai Calon Berdaftar PLMR4U"
              : "Superadmin — Registered PLMR4U Candidates"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {isBm
              ? "Paparan rekod calon yang berdaftar di dalam sistem PLMR4U."
              : "View candidate records registered in PLMR4U."}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchCandidates}
          disabled={loading}
          className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
        >
          {loading
            ? isBm
              ? "Menyemak..."
              : "Refreshing..."
            : isBm
            ? "Muat Semula Senarai"
            : "Refresh List"}
        </button>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-900">
          {errorMsg}
        </div>
      )}

      <div className="mt-4">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isBm
              ? "Cari nama calon, No. IC, atau No. Telefon..."
              : "Search candidate name, IC Number, or Phone Number..."
          }
          className="w-full max-w-md rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900"
        />
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase text-slate-700">
              <th className="px-3 py-2.5">
                {isBm ? "Nama Penuh Calon" : "Candidate Name"}
              </th>
              <th className="px-3 py-2.5">
                {isBm ? "No. IC" : "IC Number"}
              </th>
              <th className="px-3 py-2.5">
                {isBm ? "No. Telefon" : "Phone"}
              </th>
              <th className="px-3 py-2.5">
                {isBm ? "No. Kecemasan" : "Emergency Phone"}
              </th>
              <th className="px-3 py-2.5">
                {isBm ? "Kategori" : "Type"}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-xs text-slate-500"
                >
                  {isBm ? "Memuatkan rekod calon..." : "Loading candidates..."}
                </td>
              </tr>
            ) : filteredCandidates.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-xs text-slate-500"
                >
                  {isBm
                    ? "Tiada rekod calon dijumpai."
                    : "No candidate records found."}
                </td>
              </tr>
            ) : (
              filteredCandidates.map((cand) => (
                <tr key={cand.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5 font-bold uppercase text-slate-900">
                    {cand.full_name || "-"}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-700">
                    {cand.ic_number || "-"}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-700">
                    {cand.phone || "-"}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-700">
                    {cand.emergency_phone || "-"}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {cand.candidate_type === "PARTNER"
                        ? isBm
                          ? "Rakan Niaga"
                          : "Partner"
                        : "PLMR"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}