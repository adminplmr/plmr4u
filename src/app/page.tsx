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

  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentOption[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [candidateReviews, setCandidateReviews] = useState<CandidateReviewItem[]>([]);
  const [candidateComplaints, setCandidateComplaints] = useState<CandidateComplaintItem[]>([]);
  const [penaltyAddOns, setPenaltyAddOns] = useState<PaymentAddOnItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isBm = lang === "BM";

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
        .from("enrollments")
        .select("id, candidate_id, total_package_price_rm")
        .limit(50),
      supabase
        .from("bookings")
        .select(
          "id, enrollment_id, candidate_id, instructor_id, booking_kind, booking_date, start_time, end_time, duration_hours, status"
        )
        .order("booking_date", { ascending: false })
        .limit(200),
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
    label: string = ""
  ) {
    setRole(nextRole);
    setLoggedInInstructorId(instructorId);
    setCandidateCategory(nextCategory);
    setActiveUserLabel(label);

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
              {isBm ? "Add to Home Screen" : "Add to Home Screen"}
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