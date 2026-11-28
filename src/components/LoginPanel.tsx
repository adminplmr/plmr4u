"use client";

import React, { useState } from "react";
import { CandidateCategory, Instructor, Lang, RoleType } from "@/lib/plmr4u-types";

interface LoginPanelProps {
  lang: Lang;
  instructors: Instructor[];
  onAuthenticated: (
    role: RoleType,
    instructorId?: string | null,
    category?: CandidateCategory,
    candidateLabel?: string
  ) => void;
  clearLoginError?: () => void;
}

export function LoginPanel({
  lang,
  instructors,
  onAuthenticated,
  clearLoginError,
}: LoginPanelProps) {
  const isBm = lang === "BM";

  const [loginMode, setLoginMode] = useState<
    "CANDIDATE_PLMR" | "CANDIDATE_PARTNER" | "STAFF" | "INSTRUCTOR"
  >("CANDIDATE_PLMR");

  // Calon PLMR (Baru & Sedia Ada)
  const [candidateType, setCandidateType] = useState<"NEW" | "EXISTING">("EXISTING");
  const [fullName, setFullName] = useState("");
  const [shortName, setShortName] = useState("");
  const [icNumber, setIcNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [lpdDate, setLpdDate] = useState("");

  // Calon Rakan Niaga (Baru & Sedia Ada)
  const [partnerCandidateType, setPartnerCandidateType] = useState<"NEW" | "EXISTING">(
    "EXISTING"
  );
  const [partnerFullName, setPartnerFullName] = useState("");
  const [partnerShortName, setPartnerShortName] = useState("");
  const [partnerCode, setPartnerCode] = useState("");
  const [partnerPhone, setPartnerPhone] = useState("");
  const [partnerEmergencyPhone, setPartnerEmergencyPhone] = useState("");

  // Admin1 & Superadmin
  const [staffIdInput, setStaffIdInput] = useState("");
  const [staffPasswordInput, setStaffPasswordInput] = useState("");

  // Pengajar
  const [instructorIcInput, setInstructorIcInput] = useState("");
  const [instructorPasswordInput, setInstructorPasswordInput] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function resetError() {
    setErrorMsg(null);
    if (clearLoginError) {
      clearLoginError();
    }
  }

  function handlePlmrCandidateLogin(e: React.FormEvent) {
    e.preventDefault();
    resetError();

    if (!icNumber.trim()) {
      setErrorMsg(
        isBm ? "Sila masukkan No. Kad Pengenalan (IC)." : "Please enter IC Number."
      );
      return;
    }

    if (candidateType === "NEW") {
      if (!fullName.trim() || !phone.trim() || !emergencyPhone.trim()) {
        setErrorMsg(
          isBm
            ? "Calon baru perlu mengisi Nama Penuh, No. Telefon, dan No. Kecemasan."
            : "New candidates must fill Full Name, Phone Number, and Emergency Contact."
        );
        return;
      }
    } else if (!phone.trim()) {
      setErrorMsg(
        isBm ? "Sila masukkan No. Telefon berdaftar." : "Please enter registered Phone Number."
      );
      return;
    }

    const label =
      candidateType === "NEW"
        ? `${fullName.trim().toUpperCase()} (${icNumber.trim()}) • Calon Baru PLMR`
        : `${icNumber.trim()} • Calon Sedia Ada PLMR`;

    onAuthenticated("CANDIDATE", null, "STANDARD", label);
  }

  function handlePartnerCandidateLogin(e: React.FormEvent) {
    e.preventDefault();
    resetError();

    if (!partnerCode.trim()) {
      setErrorMsg(
        isBm
          ? "Sila masukkan ID / No. IC Calon Rakan Niaga."
          : "Please enter Calon Rakan Niaga ID / IC."
      );
      return;
    }

    if (partnerCandidateType === "NEW") {
      if (
        !partnerFullName.trim() ||
        !partnerPhone.trim() ||
        !partnerEmergencyPhone.trim()
      ) {
        setErrorMsg(
          isBm
            ? "Calon Rakan Niaga baru perlu mengisi Nama Penuh, No. Telefon, dan No. Kecemasan."
            : "New Partner Candidates must fill Full Name, Phone Number, and Emergency Contact."
        );
        return;
      }
    } else if (!partnerPhone.trim()) {
      setErrorMsg(
        isBm
          ? "Sila masukkan No. Telefon berdaftar Calon Rakan Niaga."
          : "Please enter registered Partner Candidate Phone Number."
      );
      return;
    }

    const label =
      partnerCandidateType === "NEW"
        ? `${partnerFullName.trim().toUpperCase()} (${partnerCode.trim()}) • Calon Baru Rakan Niaga`
        : `${partnerCode.trim()} • Calon Sedia Ada Rakan Niaga`;

    onAuthenticated("CANDIDATE", null, "PARTNER", label);
  }

  function handleStaffLogin(e: React.FormEvent) {
    e.preventDefault();
    resetError();

    const idUpper = staffIdInput.trim().toUpperCase();
    const passTrim = staffPasswordInput.trim();

    if (idUpper === "ADMIN1" && passTrim === "ADMIN1") {
      onAuthenticated("ADMIN1", null, "STANDARD", "ADMIN1");
      return;
    }

    if (idUpper === "SUPERADMIN" && passTrim === "ADMINPASS") {
      onAuthenticated("SUPERADMIN", null, "STANDARD", "SUPERADMIN");
      return;
    }

    setErrorMsg(
      isBm
        ? "ID atau Kata Laluan Admin tidak sah. (ADMIN1 / ADMIN1 atau SUPERADMIN / ADMINPASS)"
        : "Invalid Admin ID or Password. (ADMIN1 / ADMIN1 or SUPERADMIN / ADMINPASS)"
    );
  }

  function handleInstructorLogin(e: React.FormEvent) {
    e.preventDefault();
    resetError();

    const cleanIc = instructorIcInput.trim().replace(/[^0-9]/g, "");
    const cleanPass = instructorPasswordInput.trim().replace(/[^0-9]/g, "");

    if (!cleanIc || !cleanPass) {
      setErrorMsg(
        isBm
          ? "Sila masukkan No. Kad Pengenalan (IC) sebagai ID dan Kata Laluan."
          : "Please enter IC Number as both ID and Password."
      );
      return;
    }

    if (cleanIc !== cleanPass) {
      setErrorMsg(
        isBm
          ? "ID dan Kata Laluan pengajar mestilah No. Kad Pengenalan yang sama."
          : "Instructor ID and Password must match their IC Number."
      );
      return;
    }

    const matched = instructors.find(
      (inst) => (inst.ic_no || "").replace(/[^0-9]/g, "") === cleanIc
    );

    onAuthenticated(
      "INSTRUCTOR",
      matched ? matched.id : null,
      "STANDARD",
      matched ? matched.display_name : `Pengajar (${cleanIc})`
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold text-slate-900">
          {isBm ? "Log Masuk Portal PLMR4U" : "PLMR4U Portal Login"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {isBm
            ? "Pilih kategori akses anda untuk meneruskan tempahan atau pengurusan."
            : "Select your access category to continue booking or management."}
        </p>

        {/* Tab 4 Kategori Akses */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              resetError();
              setLoginMode("CANDIDATE_PLMR");
            }}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
              loginMode === "CANDIDATE_PLMR"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            {isBm ? "Calon PLMR" : "PLMR Candidate"}
          </button>

          <button
            type="button"
            onClick={() => {
              resetError();
              setLoginMode("CANDIDATE_PARTNER");
            }}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
              loginMode === "CANDIDATE_PARTNER"
                ? "bg-emerald-600 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            {isBm ? "Calon Rakan Niaga" : "Partner Candidate"}
          </button>

          <button
            type="button"
            onClick={() => {
              resetError();
              setLoginMode("INSTRUCTOR");
            }}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
              loginMode === "INSTRUCTOR"
                ? "bg-amber-600 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            {isBm ? "Pengajar" : "Instructor"}
          </button>

          <button
            type="button"
            onClick={() => {
              resetError();
              setLoginMode("STAFF");
            }}
            className={`rounded-xl px-3 py-2 text-xs font-extrabold ${
              loginMode === "STAFF"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            Admin1 / Superadmin
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* 1. CALON PLMR (BARU & SEDIA ADA) */}
        {loginMode === "CANDIDATE_PLMR" && (
          <form onSubmit={handlePlmrCandidateLogin} className="mt-5 space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  resetError();
                  setCandidateType("EXISTING");
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  candidateType === "EXISTING"
                    ? "bg-indigo-100 text-indigo-900"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isBm ? "Calon Sedia Ada" : "Existing Candidate"}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetError();
                  setCandidateType("NEW");
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  candidateType === "NEW"
                    ? "bg-indigo-100 text-indigo-900"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isBm ? "Calon Baru" : "New Candidate"}
              </button>
            </div>

            {candidateType === "NEW" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Nama Penuh" : "Full Name"}
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      resetError();
                      setFullName(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Nama Panggilan" : "Short Name"}
                  </label>
                  <input
                    type="text"
                    value={shortName}
                    onChange={(e) => {
                      resetError();
                      setShortName(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "No. Kad Pengenalan (IC)" : "IC Number"}
                </label>
                <input
                  type="text"
                  value={icNumber}
                  onChange={(e) => {
                    resetError();
                    setIcNumber(e.target.value);
                  }}
                  placeholder="cth: 990101055123"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "No. Telefon (WhatsApp)" : "Phone Number (WhatsApp)"}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => {
                    resetError();
                    setPhone(e.target.value);
                  }}
                  placeholder="cth: 0123456789"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            {candidateType === "NEW" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "No. Telefon Kecemasan" : "Emergency Contact"}
                  </label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={(e) => {
                      resetError();
                      setEmergencyPhone(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Tarikh Awal Lesen L (Jika Ada)" : "Initial L Licence Date"}
                  </label>
                  <input
                    type="date"
                    value={lpdDate}
                    onChange={(e) => {
                      resetError();
                      setLpdDate(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-700"
            >
              {isBm ? "Masuk Portal Calon PLMR" : "Enter PLMR Candidate Portal"}
            </button>
          </form>
        )}

        {/* 2. CALON RAKAN NIAGA (BARU & SEDIA ADA) */}
        {loginMode === "CANDIDATE_PARTNER" && (
          <form onSubmit={handlePartnerCandidateLogin} className="mt-5 space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  resetError();
                  setPartnerCandidateType("EXISTING");
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  partnerCandidateType === "EXISTING"
                    ? "bg-emerald-100 text-emerald-950"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isBm ? "Calon Sedia Ada" : "Existing Candidate"}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetError();
                  setPartnerCandidateType("NEW");
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  partnerCandidateType === "NEW"
                    ? "bg-emerald-100 text-emerald-950"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {isBm ? "Calon Baru" : "New Candidate"}
              </button>
            </div>

            {partnerCandidateType === "NEW" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Nama Penuh" : "Full Name"}
                  </label>
                  <input
                    type="text"
                    value={partnerFullName}
                    onChange={(e) => {
                      resetError();
                      setPartnerFullName(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Nama Panggilan" : "Short Name"}
                  </label>
                  <input
                    type="text"
                    value={partnerShortName}
                    onChange={(e) => {
                      resetError();
                      setPartnerShortName(e.target.value);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "ID / No. IC Calon Rakan Niaga" : "Partner Candidate ID / IC"}
                </label>
                <input
                  type="text"
                  value={partnerCode}
                  onChange={(e) => {
                    resetError();
                    setPartnerCode(e.target.value);
                  }}
                  placeholder="cth: RN-001 / 980505055112"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "No. Telefon (WhatsApp)" : "Phone Number (WhatsApp)"}
                </label>
                <input
                  type="text"
                  value={partnerPhone}
                  onChange={(e) => {
                    resetError();
                    setPartnerPhone(e.target.value);
                  }}
                  placeholder="cth: 0123456789"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            {partnerCandidateType === "NEW" && (
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "No. Telefon Kecemasan" : "Emergency Contact"}
                </label>
                <input
                  type="text"
                  value={partnerEmergencyPhone}
                  onChange={(e) => {
                    resetError();
                    setPartnerEmergencyPhone(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
            >
              {isBm ? "Masuk Portal Calon Rakan Niaga" : "Enter Partner Candidate Portal"}
            </button>
          </form>
        )}

        {/* 3. PENGAJAR */}
        {loginMode === "INSTRUCTOR" && (
          <form onSubmit={handleInstructorLogin} className="mt-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "ID Pengajar (No. Kad Pengenalan)" : "Instructor ID (IC Number)"}
                </label>
                <input
                  type="text"
                  value={instructorIcInput}
                  onChange={(e) => {
                    resetError();
                    setInstructorIcInput(e.target.value);
                  }}
                  placeholder="cth: 661019045566"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Kata Laluan (No. Kad Pengenalan)" : "Password (IC Number)"}
                </label>
                <input
                  type="password"
                  value={instructorPasswordInput}
                  onChange={(e) => {
                    resetError();
                    setInstructorPasswordInput(e.target.value);
                  }}
                  placeholder="••••••••••••"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-amber-700"
            >
              {isBm ? "Masuk Portal Pengajar" : "Enter Instructor Portal"}
            </button>
          </form>
        )}

        {/* 4. ADMIN1 / SUPERADMIN */}
        {loginMode === "STAFF" && (
          <form onSubmit={handleStaffLogin} className="mt-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">ID Admin</label>
                <input
                  type="text"
                  value={staffIdInput}
                  onChange={(e) => {
                    resetError();
                    setStaffIdInput(e.target.value);
                  }}
                  placeholder="ADMIN1 / SUPERADMIN"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Kata Laluan" : "Password"}
                </label>
                <input
                  type="password"
                  value={staffPasswordInput}
                  onChange={(e) => {
                    resetError();
                    setStaffPasswordInput(e.target.value);
                  }}
                  placeholder="••••••••"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
            >
              {isBm ? "Log Masuk Admin / Superadmin" : "Login Admin / Superadmin"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}