"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  BookingRow,
  CandidateCategory,
  CandidateComplaintItem,
  CandidateReviewItem,
  EnrollmentOption,
  getAllowedTabs,
  Instructor,
  Lang,
  PLMR_BANK_INFO,
  PortalTab,
  RoleType,
} from "@/lib/plmr4u-types";
import { PaymentAddOnItem } from "@/components/PaymentGatePanel";
import { LoginPanel } from "@/components/LoginPanel";
import { ScheduleSection } from "@/components/ScheduleSection";
import { SuperadminSection } from "@/components/SuperadminSection";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface ImpersonatedCandidateInfo {
  id: string;
  ic_number: string;
  full_name: string;
  phone: string | null;
  candidate_type: string | null;
}

export default function HomePage() {
  const [lang, setLang] = useState<Lang>("BM");
  const [role, setRole] = useState<RoleType>("GUEST");
  const [candidateCategory, setCandidateCategory] = useState<CandidateCategory>("STANDARD");
  const [activeUserLabel, setActiveUserLabel] = useState<string>("");
  const [activeTab, setActiveTab] = useState<PortalTab>("CANDIDATE_PORTAL");
  const [loggedInInstructorId, setLoggedInInstructorId] = useState<string | null>(null);

  const [logoMissing, setLogoMissing] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [currentYear, setCurrentYear] = useState<number>(2026);

  const [enrollmentId, setEnrollmentId] = useState("");
  const [candidateId, setCandidateId] = useState("");

  // State khusus untuk Admin1 / Superadmin buka portal calon ikut No. IC
  const [searchIcInput, setSearchIcInput] = useState("");
  const [searchingCandidate, setSearchingCandidate] = useState(false);
  const [searchCandidateError, setSearchCandidateError] = useState<string | null>(null);
  const [impersonatedCandidate, setImpersonatedCandidate] =
    useState<ImpersonatedCandidateInfo | null>(null);

  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentOption[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [candidateReviews, setCandidateReviews] = useState<CandidateReviewItem[]>([]);
  const [candidateComplaints, setCandidateComplaints] = useState<CandidateComplaintItem[]>([]);
  const [penaltyAddOns, setPenaltyAddOns] = useState<PaymentAddOnItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isBm = lang === "BM";
  const isStaffAdmin = role === "ADMIN1" || role === "SUPERADMIN";

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);

  useEffect(() => {
    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  async function handleAddToHomeScreenClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return;
    }
    setShowInstallGuide((prev) => !prev);
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    const [instRes, enrRes, bookRes] = await Promise.all([
      supabase
        .from("instructors")
        .select("*")
        .order("display_name", { ascending: true }),
      supabase
        .from("candidate_enrollments")
        .select("id, candidate_id, total_package_price_rm")
        .limit(100),
      supabase
        .from("bookings")
        .select(
          "id, enrollment_id, candidate_id, instructor_id, booking_kind, booking_date, start_time, end_time, duration_hours, status"
        )
        .order("booking_date", { ascending: false })
        .limit(300),
    ]);

    if (!instRes.error && instRes.data) {
      setInstructors(instRes.data as Instructor[]);
    }
    if (!enrRes.error && enrRes.data) {
      const list = enrRes.data as EnrollmentOption[];
      setEnrollments(list);
      if (list.length > 0) {
        setEnrollmentId((prev) => prev || list[0].id);
        setCandidateId((prev) => prev || list[0].candidate_id);
      }
    }
    if (!bookRes.error && bookRes.data) {
      setBookings(bookRes.data as BookingRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleOpenCandidateByIc(e: React.FormEvent) {
    e.preventDefault();
    setSearchCandidateError(null);

    const rawIc = searchIcInput.trim();
    const digitsOnly = rawIc.replace(/[^0-9]/g, "");

    if (!rawIc) {
      setSearchCandidateError(
        isBm ? "Sila masukkan No. IC calon." : "Please enter candidate IC number."
      );
      return;
    }

    setSearchingCandidate(true);

    // Cari dalam jadual public.users berdasarkan kolum ic_number
    const { data: userRows, error: userErr } = await supabase
      .from("users")
      .select("id, ic_number, full_name, phone, role, candidate_type")
      .or(`ic_number.eq.${rawIc},ic_number.eq.${digitsOnly}`)
      .limit(5);

    if (userErr) {
      setSearchingCandidate(false);
      setSearchCandidateError(
        isBm
          ? `Ralat carian Supabase: ${userErr.message}`
          : `Supabase lookup error: ${userErr.message}`
      );
      return;
    }

    const matchedUser =
      (userRows || []).find((u) => u.role === "CANDIDATE") || (userRows || [])[0];

    if (!matchedUser) {
      setSearchingCandidate(false);
      setSearchCandidateError(
        isBm
          ? `Tiada rekod calon dijumpai untuk No. IC "${rawIc}". Pastikan calon telah didaftarkan dalam sistem.`
          : `No candidate record found for IC "${rawIc}".`
      );
      return;
    }

    // Dapatkan rekod candidate_enrollments milik calon tersebut
    const { data: candEnrollments, error: enrErr } = await supabase
      .from("candidate_enrollments")
      .select("id, candidate_id, total_package_price_rm")
      .eq("candidate_id", matchedUser.id);

    if (!enrErr && candEnrollments && candEnrollments.length > 0) {
      const typedList = candEnrollments as EnrollmentOption[];
      setEnrollments((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const merged = [...typedList];
        for (const item of prev) {
          if (!existingIds.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setEnrollmentId(typedList[0].id);
    } else {
      setEnrollmentId("");
    }

    setCandidateId(matchedUser.id);
    setImpersonatedCandidate({
      id: matchedUser.id,
      ic_number: matchedUser.ic_number || rawIc,
      full_name: matchedUser.full_name || rawIc,
      phone: matchedUser.phone || null,
      candidate_type: matchedUser.candidate_type || null,
    });

    if (
      matchedUser.candidate_type &&
      matchedUser.candidate_type.toUpperCase().includes("PARTNER")
    ) {
      setCandidateCategory("PARTNER");
    } else {
      setCandidateCategory("STANDARD");
    }

    setActiveTab("CANDIDATE_PORTAL");
    setSearchingCandidate(false);
  }

  function handleClearImpersonatedCandidate() {
    setImpersonatedCandidate(null);
    setSearchIcInput("");
    setSearchCandidateError(null);
    setCandidateCategory("STANDARD");
    if (enrollments.length > 0) {
      setEnrollmentId(enrollments[0].id);
      setCandidateId(enrollments[0].candidate_id);
    } else {
      setEnrollmentId("");
      setCandidateId("");
    }
  }

  function handleUpdateInstructorRating(instructorId: string, starsGiven: number) {
    setInstructors((prev) =>
      prev.map((inst) => {
        if (inst.id !== instructorId) return inst;
        const oldAvg = Number(inst.rating_avg ?? 0) || 0;
        const oldCount = Number(inst.rating_count ?? 1) || 1;
        const nextCount = oldAvg > 0 ? oldCount + 1 : 1;
        const nextAvg = oldAvg > 0 ? (oldAvg * oldCount + starsGiven) / nextCount : starsGiven;
        return {
          ...inst,
          rating_avg: Number(nextAvg.toFixed(2)),
          rating_count: nextCount,
        };
      })
    );
  }

  function handleAddReviewToSuperadmin(
    item: Omit<CandidateReviewItem, "id" | "createdAt">
  ) {
    setCandidateReviews((prev) => [
      {
        ...item,
        id: `REV-PLMR-${String(prev.length + 1).padStart(3, "0")}`,
        createdAt: "2026-11-28",
      },
      ...prev,
    ]);
  }

  function handleAddComplaintToSuperadmin(
    item: Omit<CandidateComplaintItem, "id" | "createdAt">
  ) {
    setCandidateComplaints((prev) => [
      {
        ...item,
        id: `CMP-PLMR-${String(prev.length + 1).padStart(3, "0")}`,
        createdAt: "2026-11-28",
      },
      ...prev,
    ]);
  }

  function handleAddPenaltyAddOn(item: PaymentAddOnItem) {
    setPenaltyAddOns((prev) => [...prev, item]);
  }

  function handleRoleAuthenticated(
    nextRole: RoleType,
    instructorId: string | null = null,
    nextCategory: CandidateCategory = "STANDARD",
    label: string = "",
    candidateUserId: string | null = null,
    candidateEnrollmentId: string | null = null
  ) {
    setRole(nextRole);
    setLoggedInInstructorId(instructorId);
    setCandidateCategory(nextCategory);
    setActiveUserLabel(label);
    setImpersonatedCandidate(null);
    setSearchIcInput("");
    setSearchCandidateError(null);

    if (candidateUserId) {
      setCandidateId(candidateUserId);
      if (candidateEnrollmentId) {
        setEnrollmentId(candidateEnrollmentId);
        setEnrollments((prev) => {
          const exists = prev.some((e) => e.id === candidateEnrollmentId);
          if (exists) return prev;
          const newOpt: EnrollmentOption = {
            id: candidateEnrollmentId,
            candidate_id: candidateUserId,
            total_package_price_rm: 0,
          };
          return [newOpt, ...prev];
        });
      } else {
        const matchingEnr = enrollments.find((e) => e.candidate_id === candidateUserId);
        setEnrollmentId(matchingEnr ? matchingEnr.id : "");
      }
    }

    const allowed = getAllowedTabs(nextRole);
    if (allowed.length > 0) {
      setActiveTab(allowed[0]);
    }
  }

  function handleLogout() {
    setRole("GUEST");
    setLoggedInInstructorId(null);
    setCandidateCategory("STANDARD");
    setActiveUserLabel("");
    setActiveTab("CANDIDATE_PORTAL");
    setImpersonatedCandidate(null);
    setSearchIcInput("");
    setSearchCandidateError(null);
  }

  const allowedTabs = getAllowedTabs(role);

  return (
    <main className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            {!logoMissing ? (
              <img
                src="/plmr-logo.png"
                alt="Logo Pusat Latihan Memandu Rembau"
                className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
                onError={() => setLogoMissing(true)}
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-xs font-extrabold tracking-wider text-white shadow-sm">
                PLMR
              </div>
            )}
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-950">
                PLMR4U
              </h1>
              <p className="text-[11px] text-slate-500">
                {isBm
                  ? "Portal Tempahan Kelas Memandu • Pusat Latihan Memandu Rembau"
                  : "Driving Class Booking Portal • Pusat Latihan Memandu Rembau"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddToHomeScreenClick}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
            >
              Add to Home Screen
            </button>

            {role !== "GUEST" && activeUserLabel && (
              <span className="hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 sm:inline-block">
                {activeUserLabel}
              </span>
            )}

            <button
              type="button"
              onClick={() => setLang(isBm ? "EN" : "BM")}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
            >
              {isBm ? "BM / EN" : "EN / BM"}
            </button>

            {role !== "GUEST" && (
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                {isBm ? "Keluar" : "Logout"}
              </button>
            )}
          </div>
        </div>

        {showInstallGuide && (
          <div className="border-t border-indigo-100 bg-indigo-50/80 px-4 py-3 text-xs text-indigo-950">
            <div className="mx-auto max-w-7xl space-y-1">
              <p className="font-extrabold">
                {isBm
                  ? "Cara Simpan PLMR4U ke Home Screen:"
                  : "How to Add PLMR4U to Home Screen:"}
              </p>
              <p>
                • <strong>Android / Chrome:</strong>{" "}
                {isBm
                  ? "Ketuk menu titik tiga (⋮) di atas kanan → pilih 'Add to Home screen' atau 'Install app'."
                  : "Tap the three-dot menu (⋮) → select 'Add to Home screen' or 'Install app'."}
              </p>
              <p>
                • <strong>iPhone / iPad (Safari):</strong>{" "}
                {isBm
                  ? "Ketuk butang Share (kotak anak panah ke atas) → skrol ke bawah dan pilih 'Add to Home Screen'."
                  : "Tap Share button → scroll down and select 'Add to Home Screen'."}
              </p>
              <p>
                • <strong>Komputer (Chrome / Edge):</strong>{" "}
                {isBm
                  ? "Klik ikon pasang (+) di bar alamat atas atau menu browser → 'Create shortcut' / 'Install PLMR4U'."
                  : "Click the install (+) icon in the address bar or browser menu."}
              </p>
            </div>
          </div>
        )}

        {role !== "GUEST" && allowedTabs.length > 0 && (
          <nav className="mx-auto flex max-w-7xl flex-wrap gap-2 border-t border-slate-100 px-4 py-2.5">
            {allowedTabs.map((tab) => {
              const labelMap: Record<PortalTab, string> = {
                CANDIDATE_PORTAL:
                  candidateCategory === "PARTNER"
                    ? isBm
                      ? "Portal Calon Rakan Niaga"
                      : "Partner Candidate Portal"
                    : isBm
                    ? "Portal Calon"
                    : "Candidate Portal",
                ADMIN1_PORTAL: "Admin1",
                INSTRUCTOR_PORTAL: isBm ? "Portal Pengajar" : "Instructor Portal",
                SUPERADMIN_PORTAL: "Superadmin",
              };
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
                    isActive
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {labelMap[tab]}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {role === "GUEST" ? (
          <LoginPanel
            lang={lang}
            instructors={instructors}
            onAuthenticated={handleRoleAuthenticated}
          />
        ) : (
          <>
            {/* Bar Khas Admin1 & Superadmin: Buka Portal Mana-Mana Calon Ikut No. IC */}
            {isStaffAdmin &&
              (activeTab === "CANDIDATE_PORTAL" || activeTab === "ADMIN1_PORTAL") && (
                <div className="mb-5 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-slate-50 p-4 shadow-sm">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <span className="inline-block rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                        {role === "SUPERADMIN" ? "SUPERADMIN ACCESS" : "ADMIN1 ACCESS"}
                      </span>
                      <h2 className="mt-1 text-sm font-extrabold text-slate-900">
                        {isBm
                          ? "Buka Portal Calon Mengikut No. IC"
                          : "Open Candidate Portal by IC Number"}
                      </h2>
                      <p className="text-xs text-slate-600">
                        {isBm
                          ? "Masukkan No. Kad Pengenalan calon untuk melihat portal mereka dan membuat tempahan bagi pihak calon."
                          : "Enter candidate IC number to view their portal and make bookings on their behalf."}
                      </p>
                    </div>

                    <form
                      onSubmit={handleOpenCandidateByIc}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={searchIcInput}
                        onChange={(e) => setSearchIcInput(e.target.value)}
                        placeholder={
                          isBm
                            ? "Contoh: 990101055123"
                            : "e.g. 990101055123"
                        }
                        className="w-56 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 shadow-inner focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={searchingCandidate}
                        className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {searchingCandidate
                          ? isBm
                            ? "Mencari..."
                            : "Searching..."
                          : isBm
                          ? "Buka Portal Calon"
                          : "Open Candidate Portal"}
                      </button>
                      {impersonatedCandidate && (
                        <button
                          type="button"
                          onClick={handleClearImpersonatedCandidate}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          {isBm ? "Reset" : "Reset"}
                        </button>
                      )}
                    </form>
                  </div>

                  {searchCandidateError && (
                    <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                      {searchCandidateError}
                    </div>
                  )}

                  {impersonatedCandidate && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
                      <div>
                        <span className="font-bold">
                          {isBm
                            ? "Sedang Mengakses Portal Calon: "
                            : "Currently Viewing Candidate Portal: "}
                        </span>
                        <span className="font-extrabold uppercase">
                          {impersonatedCandidate.full_name}
                        </span>{" "}
                        <span className="font-mono font-semibold text-emerald-800">
                          (IC: {impersonatedCandidate.ic_number}
                          {impersonatedCandidate.phone
                            ? ` • Tel: ${impersonatedCandidate.phone}`
                            : ""}
                          )
                        </span>
                      </div>
                      <span className="rounded-lg bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        {enrollmentId
                          ? `Enrollment: ${enrollmentId.slice(0, 8)}...`
                          : isBm
                          ? "Tiada Pakej Aktif"
                          : "No Active Enrollment"}
                      </span>
                    </div>
                  )}
                </div>
              )}

            {activeTab === "CANDIDATE_PORTAL" && (
              <ScheduleSection
                lang={lang}
                role={role}
                candidateCategory={candidateCategory}
                mode="BOOKING"
                instructors={instructors}
                enrollments={enrollments}
                bookings={bookings}
                loading={loading}
                loggedInInstructorId={loggedInInstructorId}
                enrollmentId={enrollmentId}
                setEnrollmentId={setEnrollmentId}
                candidateId={candidateId}
                setCandidateId={setCandidateId}
                onBookingCreated={loadData}
                onUpdateInstructorRating={handleUpdateInstructorRating}
                onAddReviewToSuperadmin={handleAddReviewToSuperadmin}
                onAddComplaintToSuperadmin={handleAddComplaintToSuperadmin}
                externalAddOns={penaltyAddOns}
                onAddPenaltyAddOn={handleAddPenaltyAddOn}
              />
            )}

            {activeTab === "ADMIN1_PORTAL" && (
              <ScheduleSection
                lang={lang}
                role="ADMIN1"
                candidateCategory="STANDARD"
                mode="BOOKING"
                instructors={instructors}
                enrollments={enrollments}
                bookings={bookings}
                loading={loading}
                loggedInInstructorId={null}
                enrollmentId={enrollmentId}
                setEnrollmentId={setEnrollmentId}
                candidateId={candidateId}
                setCandidateId={setCandidateId}
                onBookingCreated={loadData}
                onUpdateInstructorRating={handleUpdateInstructorRating}
                externalAddOns={penaltyAddOns}
                onAddPenaltyAddOn={handleAddPenaltyAddOn}
              />
            )}

            {activeTab === "INSTRUCTOR_PORTAL" && (
              <ScheduleSection
                lang={lang}
                role={role}
                candidateCategory="STANDARD"
                mode="INSTRUCTOR_VIEW"
                instructors={instructors}
                enrollments={enrollments}
                bookings={bookings}
                loading={loading}
                loggedInInstructorId={loggedInInstructorId}
                enrollmentId={enrollmentId}
                setEnrollmentId={setEnrollmentId}
                candidateId={candidateId}
                setCandidateId={setCandidateId}
                onBookingCreated={loadData}
              />
            )}

            {activeTab === "SUPERADMIN_PORTAL" && (
              <SuperadminSection
                lang={lang}
                instructors={instructors}
                candidateReviews={candidateReviews}
                candidateComplaints={candidateComplaints}
                onRefresh={loadData}
              />
            )}
          </>
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4">
          <p className="font-semibold text-slate-700">
            © {currentYear} {PLMR_BANK_INFO.accountHolder} • PLMR4U
          </p>
          <p>
            {isBm
              ? "Dasar Privasi & Terma Tempahan Terpakai • Akaun Rasmi: CIMB BANK 860 315 3562"
              : "Privacy Policy & Booking Terms Apply • Official Account: CIMB BANK 860 315 3562"}
          </p>
        </div>
      </footer>
    </main>
  );
}