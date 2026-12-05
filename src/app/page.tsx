"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  RegisteredCandidateSyncData,
  ScheduleSection,
} from "@/components/ScheduleSection";

type LoginTab = "CALON" | "RAKAN_NIAGA" | "PENGAJAR" | "STAF";
type ActivePortalView = "LOGIN" | "BOOKING" | "INSTRUCTOR" | "SUPERADMIN";
type StaffSubTab = "SCHEDULE" | "INSTRUCTOR_OVERVIEW" | "REVIEWS_COMPLAINTS";

const STORAGE_KEY = "plmr4u_schedule_sync_v8";
const PORTAL_SESSION_KEY = "plmr4u_portal_session_v1";
const SUPERADMIN_COMPLAINTS_KEY = "plmr4u_superadmin_complaints_v1";
const LOGO_PLMR_CANDIDATES = [
  "/plmr-logo",
  "/plmr-logo.png",
  "/plmr-logo.jpg",
  "/plmr-logo.jpeg",
  "/plmr-logo.webp",
];

function asCandidateCategory(value: string): CandidateCategory {
  return value as CandidateCategory;
}

const PRIMARY_CLASS_OPTIONS = [
  { value: "D", labelBm: "D (Kereta / Kenderaan)", labelEn: "D (Car / Vehicle)" },
  { value: "DA", labelBm: "DA (Kereta Automatik)", labelEn: "DA (Auto Car)" },
  { value: "B2", labelBm: "B2 (Motosikal ≤ 250cc)", labelEn: "B2 (Motorcycle ≤ 250cc)" },
  { value: "BFULL", labelBm: "B FULL (Motosikal > 500cc)", labelEn: "B FULL (Superbike > 500cc)" },
  { value: "LORI", labelBm: "LORI (E / GDL)", labelEn: "LORI (E / GDL)" },
];

const SECONDARY_CLASS_OPTIONS = [
  { value: "B2", labelBm: "B2 (Motor)", labelEn: "B2 (Motor)" },
  { value: "BFULL", labelBm: "B FULL (Motor)", labelEn: "B FULL (Motor)" },
  { value: "D", labelBm: "D (Kereta)", labelEn: "D (Car)" },
  { value: "DA", labelBm: "DA (Auto)", labelEn: "DA (Auto)" },
  { value: "LORI", labelBm: "LORI", labelEn: "LORRY" },
];

function getClassQuotaInfo(clsRaw: string) {
  const clean = String(clsRaw || "").trim().toUpperCase().replace(/\s+/g, "");
  if (clean.includes("FULL")) return { total: 15, kpp02: 10, kpp03: 5 };
  if (clean.includes("B2")) return { total: 16, kpp02: 10, kpp03: 6 };
  if (clean.includes("LORI")) return { total: 12, kpp02: 3, kpp03: 9 };
  if (clean.includes("DA")) return { total: 16, kpp02: 6, kpp03: 10 };
  return { total: 16, kpp02: 6, kpp03: 10 };
}

function formatLocalDateIso(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDaysRemaining(endIso: string, todayIso: string): number | null {
  if (!endIso || !todayIso) return null;
  const parts = endIso.split("-").map(Number);
  const tParts = todayIso.split("-").map(Number);
  if (parts.length !== 3 || tParts.length !== 3) return null;
  const endDt = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
  const todayDt = new Date(tParts[0], tParts[1] - 1, tParts[2]).getTime();
  return Math.floor((endDt - todayDt) / (1000 * 60 * 60 * 24));
}

function PlmrLogoBadge({
  size = "sm",
}: {
  size?: "sm" | "lg";
}) {
  const [candidateIndex, setCandidateIndex] = useState<number>(0);
  const activeSrc = LOGO_PLMR_CANDIDATES[candidateIndex] ?? null;

  function handleImgError() {
    setCandidateIndex((prev) => prev + 1);
  }

  if (size === "lg") {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-indigo-600 bg-indigo-50 shadow-xs">
        {activeSrc ? (
          <img
            src={activeSrc}
            alt="Logo PLMR"
            onError={handleImgError}
            className="h-full w-full object-contain p-1"
          />
        ) : (
          <span className="text-xs font-black tracking-tight text-indigo-700">
            PLMR
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-extrabold tracking-tight text-slate-800">
      {activeSrc ? (
        <img
          src={activeSrc}
          alt="Logo PLMR"
          onError={handleImgError}
          className="h-5 w-5 shrink-0 object-contain"
        />
      ) : (
        <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-600" />
      )}
      <span>PLMR</span>
    </div>
  );
}

interface PersistedPortalSession {
  role: RoleType;
  activeView: ActivePortalView;
  loggedInInstructorId: string | null;
  enrollmentId: string;
  candidateId: string;
  candidateCategory: CandidateCategory;
  registeredCandidate: RegisteredCandidateSyncData | null;
  loginTab: LoginTab;
  loginIc: string;
  loginPhone: string;
  loginName: string;
  staffSubTab?: StaffSubTab;
}

const DEFAULT_COMPLAINTS: CandidateComplaintItem[] = [
  {
    id: "cmp-1",
    candidateId: "CALON-102",
    message: "Mohon semak semula jadual sesi petang hari Jumaat.",
    createdAt: "2026-08-11",
  },
];

function loadInitialComplaints(): CandidateComplaintItem[] {
  if (typeof window === "undefined") return DEFAULT_COMPLAINTS;
  try {
    const raw = window.localStorage.getItem(SUPERADMIN_COMPLAINTS_KEY);
    if (!raw) return DEFAULT_COMPLAINTS;
    const parsed = JSON.parse(raw) as CandidateComplaintItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_COMPLAINTS;
  } catch {
    return DEFAULT_COMPLAINTS;
  }
}

function loadInitialPortalSession(): PersistedPortalSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PORTAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPortalSession>;
    if (!parsed.role || !parsed.activeView) return null;
    const rawCategory =
      typeof parsed.candidateCategory === "string"
        ? parsed.candidateCategory
        : "CALON PLMR";
    return {
      role: parsed.role,
      activeView: parsed.activeView,
      loggedInInstructorId: parsed.loggedInInstructorId ?? null,
      enrollmentId: parsed.enrollmentId ?? "",
      candidateId: parsed.candidateId ?? "",
      candidateCategory: asCandidateCategory(rawCategory),
      registeredCandidate: parsed.registeredCandidate ?? null,
      loginTab: parsed.loginTab ?? "CALON",
      loginIc: parsed.loginIc ?? "",
      loginPhone: parsed.loginPhone ?? "",
      loginName: parsed.loginName ?? "",
      staffSubTab: parsed.staffSubTab ?? "SCHEDULE",
    };
  } catch {
    return null;
  }
}

export default function HomePage() {
  const initialSession = loadInitialPortalSession();
  const [lang, setLang] = useState<Lang>("BM");
  const isBm = lang === "BM";
  const [todayIso, setTodayIso] = useState<string>("");
  const [role, setRole] = useState<RoleType>(initialSession?.role ?? "CANDIDATE");
  const [isAdmin1Session, setIsAdmin1Session] = useState<boolean>(false);

  const [activeView, setActiveView] = useState<ActivePortalView>(
    initialSession?.activeView ?? "LOGIN"
  );
  const [staffSubTab, setStaffSubTab] = useState<StaffSubTab>(
    initialSession?.staffSubTab ?? "SCHEDULE"
  );
  const [loggedInInstructorId, setLoggedInInstructorId] = useState<string | null>(
    initialSession?.loggedInInstructorId ?? null
  );
  const [loginTab, setLoginTab] = useState<LoginTab>(
    initialSession?.loginTab ?? "CALON"
  );
  const [candidateSubTab, setCandidateSubTab] = useState<"DAFTAR" | "SEDIA_ADA">(
    "DAFTAR"
  );
  const [twoActiveClasses, setTwoActiveClasses] = useState<boolean>(true);

  const [loginName, setLoginName] = useState<string>(
    initialSession?.loginName ?? "MOHAMMAD AIMAN HAKIM BIN MOHD YUSOF"
  );
  const [loginIc, setLoginIc] = useState<string>(
    initialSession?.loginIc ?? "960107055035"
  );
  const [loginPhone, setLoginPhone] = useState<string>(
    initialSession?.loginPhone ?? "0122627788"
  );
  const [emergencyPhone, setEmergencyPhone] = useState<string>("0133840304");
  const [primaryClass, setPrimaryClass] = useState<string>("D");
  const [primaryLLStart, setPrimaryLLStart] = useState<string>("2026-11-02");
  const [primaryLLEnd, setPrimaryLLEnd] = useState<string>("2027-01-02");
  const [secondaryClass, setSecondaryClass] = useState<string>("B2");
  const [secondaryLLStart, setSecondaryLLStart] = useState<string>("2026-11-02");
  const [secondaryLLEnd, setSecondaryLLEnd] = useState<string>("2027-01-02");

  const [instructorIcId, setInstructorIcId] = useState<string>("");
  const [instructorIcPassword, setInstructorIcPassword] = useState<string>("");

  const [staffId, setStaffId] = useState<string>("");
  const [staffPassword, setStaffPassword] = useState<string>("");

  const [loginError, setLoginError] = useState<string>("");
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentOption[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [dbWarning, setDbWarning] = useState<string>("");
  const [enrollmentId, setEnrollmentId] = useState<string>(
    initialSession?.enrollmentId ?? ""
  );
  const [candidateId, setCandidateId] = useState<string>(
    initialSession?.candidateId ?? ""
  );
  const [candidateCategory, setCandidateCategory] = useState<CandidateCategory>(
    () =>
      initialSession?.candidateCategory ?? asCandidateCategory("CALON PLMR")
  );
  const [registeredCandidate, setRegisteredCandidate] =
    useState<RegisteredCandidateSyncData | null>(
      initialSession?.registeredCandidate ?? null
    );
  const [reviews, setReviews] = useState<CandidateReviewItem[]>([
    {
      id: "rev-1",
      instructorId: "inst-1",
      instructorName: "CIKGU AHMAD",
      candidateId: "CALON-101",
      stars: 5,
      comment: "Penerangan sangat jelas di litar dan jalan raya.",
      createdAt: "2026-08-10",
    },
  ]);
  const [complaints, setComplaints] = useState<CandidateComplaintItem[]>(() =>
    loadInitialComplaints()
  );

  const [admin1ComplaintText, setAdmin1ComplaintText] = useState<string>("");
  const [admin1ComplaintRef, setAdmin1ComplaintRef] = useState<string>("");
  const [admin1ComplaintNotice, setAdmin1ComplaintNotice] = useState<string>("");

  useEffect(() => {
    setTodayIso(formatLocalDateIso(new Date()));
  }, []);

  const primaryQuota = useMemo(() => getClassQuotaInfo(primaryClass), [primaryClass]);
  const secondaryQuota = useMemo(
    () => getClassQuotaInfo(secondaryClass),
    [secondaryClass]
  );
  const primaryDaysLeft = useMemo(
    () => getDaysRemaining(primaryLLEnd, todayIso),
    [primaryLLEnd, todayIso]
  );
  const secondaryDaysLeft = useMemo(
    () => getDaysRemaining(secondaryLLEnd, todayIso),
    [secondaryLLEnd, todayIso]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const payload: PersistedPortalSession = {
        role,
        activeView,
        loggedInInstructorId,
        enrollmentId,
        candidateId,
        candidateCategory,
        registeredCandidate,
        loginTab,
        loginIc,
        loginPhone,
        loginName,
        staffSubTab,
      };
      window.localStorage.setItem(PORTAL_SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Abaikan ralat kuota storage
    }
  }, [
    role,
    activeView,
    loggedInInstructorId,
    enrollmentId,
    candidateId,
    candidateCategory,
    registeredCandidate,
    loginTab,
    loginIc,
    loginPhone,
    loginName,
    staffSubTab,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        SUPERADMIN_COMPLAINTS_KEY,
        JSON.stringify(complaints)
      );
    } catch {
      // Abaikan ralat kuota storage
    }
  }, [complaints]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setDbWarning("");
    try {
      const [instRes, enrRes, bkRes] = await Promise.all([
        supabase
          .from("instructors")
          .select("id, display_name, rating_avg, is_active")
          .eq("is_active", true),
        supabase
          .from("enrollments")
          .select(
            "id, candidate_id, license_class, remaining_hours, status, kpp02_done, kpp03_done"
          ),
        supabase
          .from("bookings")
          .select(
            "id, enrollment_id, candidate_id, instructor_id, booking_kind, booking_date, start_time, end_time, duration_hours, status"
          )
          .order("booking_date", { ascending: true })
          .order("start_time", { ascending: true }),
      ]);
      const errors: string[] = [];
      if (instRes.error) errors.push(`instructors: ${instRes.error.message}`);
      if (enrRes.error) errors.push(`enrollments: ${enrRes.error.message}`);
      if (bkRes.error) errors.push(`bookings: ${bkRes.error.message}`);
      if (errors.length > 0) {
        setDbWarning(
          isBm
            ? `Mod sandaran aktif (${errors.join(" | ")})`
            : `Fallback mode active (${errors.join(" | ")})`
        );
      }
      const instList = (instRes.data as Instructor[] | null) ?? [];
      const enrList = (enrRes.data as EnrollmentOption[] | null) ?? [];
      const bkList = (bkRes.data as BookingRow[] | null) ?? [];
      setInstructors(instList);
      setEnrollments(enrList);
      setBookings(bkList);
      if (enrList.length > 0) {
        setEnrollmentId((prev) => prev || enrList[0].id);
        setCandidateId((prev) => prev || enrList[0].candidate_id || "");
      }
    } catch (err) {
      setDbWarning(
        err instanceof Error ? err.message : "Gagal memuatkan data pangkalan data."
      );
    } finally {
      setLoading(false);
    }
  }, [isBm]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");

    if (loginTab === "STAF") {
      const cleanStaffId = staffId.trim();
      const cleanStaffPass = staffPassword.trim();
      if (!cleanStaffId || !cleanStaffPass) {
        setLoginError(
          isBm
            ? "Sila masukkan ID Staf dan Password untuk meneruskan."
            : "Please enter Staff ID and Password to continue."
        );
        return;
      }
      if (cleanStaffId === "ADMIN1" && cleanStaffPass === "ADMIN1") {
        setRole("SUPERADMIN");
        setIsAdmin1Session(true);
        setLoggedInInstructorId(null);
        setStaffSubTab("SCHEDULE");
        setActiveView("BOOKING");
        return;
      }
      if (cleanStaffId === "SUPERADMIN" && cleanStaffPass === "ADMINPASS") {
        setRole("SUPERADMIN");
        setIsAdmin1Session(false);
        setLoggedInInstructorId(null);
        setStaffSubTab("SCHEDULE");
        setActiveView("SUPERADMIN");
        return;
      }
      setLoginError(
        isBm
          ? "ID Staf atau Password tidak sah. Semak semula kelayakan akses anda."
          : "Invalid Staff ID or Password. Please verify your access credentials."
      );
      return;
    }

    if (loginTab === "PENGAJAR") {
      const cleanInstId = instructorIcId.replace(/\s+/g, "").trim();
      const cleanInstPass = instructorIcPassword.replace(/\s+/g, "").trim();
      if (!cleanInstId || !cleanInstPass) {
        setLoginError(
          isBm
            ? "Sila masukkan ID (No. IC) dan Password (No. IC) pengajar."
            : "Please enter instructor ID (IC No.) and Password (IC No.)."
        );
        return;
      }
      if (cleanInstId !== cleanInstPass) {
        setLoginError(
          isBm
            ? "Password (No. IC) mesti sama dengan ID (No. IC) pengajar."
            : "Password (IC No.) must match instructor ID (IC No.)."
        );
        return;
      }
      setIsAdmin1Session(false);
      setRole("INSTRUCTOR");
      setLoggedInInstructorId(cleanInstId);
      setActiveView("INSTRUCTOR");
      return;
    }

    const cleanName = loginName.trim();
    const cleanIc = loginIc.replace(/\s+/g, "").trim();
    const cleanPhone = loginPhone.replace(/\s+/g, "").trim();
    const cleanEmergency = emergencyPhone.replace(/\s+/g, "").trim();
    const entityLabelBm =
      loginTab === "RAKAN_NIAGA" ? "rakan niaga" : "calon";
    const entityLabelEn =
      loginTab === "RAKAN_NIAGA" ? "partner" : "candidate";

    if (candidateSubTab === "DAFTAR") {
      if (!cleanName || !cleanIc || !cleanPhone || !cleanEmergency) {
        setLoginError(
          isBm
            ? `Sila lengkapkan nama penuh, no. IC, no. telefon, dan no. telefon kecemasan ${entityLabelBm}.`
            : `Please complete full name, IC no., phone no., and emergency phone no. for ${entityLabelEn}.`
        );
        return;
      }
      if (!primaryClass || !primaryLLStart || !primaryLLEnd) {
        setLoginError(
          isBm
            ? "Sila pilih kelas pertama serta tarikh awal dan tarikh akhir Lesen L."
            : "Please select the first class along with L-License start and expiry dates."
        );
        return;
      }
      if (primaryLLEnd < primaryLLStart) {
        setLoginError(
          isBm
            ? "Tarikh akhir Lesen L (Kelas Pertama) tidak boleh lebih awal daripada tarikh awal."
            : "First class L-License expiry date cannot be earlier than start date."
        );
        return;
      }
      if (twoActiveClasses) {
        if (!secondaryClass || !secondaryLLStart || !secondaryLLEnd) {
          setLoginError(
            isBm
              ? "Sila pilih kelas kedua serta tarikh awal dan tarikh akhir Lesen L."
              : "Please select the second class along with L-License start and expiry dates."
          );
          return;
        }
        if (secondaryLLEnd < secondaryLLStart) {
          setLoginError(
            isBm
              ? "Tarikh akhir Lesen L (Kelas Kedua) tidak boleh lebih awal daripada tarikh awal."
              : "Second class L-License expiry date cannot be earlier than start date."
          );
          return;
        }
      }
    } else {
      if (!cleanIc || !cleanPhone) {
        setLoginError(
          isBm
            ? `Sila masukkan no. kad pengenalan (IC) dan no. telefon ${entityLabelBm} sedia ada.`
            : `Please enter IC number and phone number for existing ${entityLabelEn}.`
        );
        return;
      }
      if (!primaryClass || !primaryLLStart || !primaryLLEnd) {
        setLoginError(
          isBm
            ? "Sila pastikan kelas serta tarikh sah Lesen L diisi lengkap sebelum masuk."
            : "Please ensure class and valid L-License dates are completed before entering."
        );
        return;
      }
      if (twoActiveClasses && (!secondaryClass || !secondaryLLStart || !secondaryLLEnd)) {
        setLoginError(
          isBm
            ? "Sila lengkapkan maklumat kelas kedua dan tarikh sah Lesen L."
            : "Please complete second class details and L-License dates."
        );
        return;
      }
    }

    const activeClassList = twoActiveClasses
      ? Array.from(new Set([primaryClass, secondaryClass].filter(Boolean)))
      : [primaryClass];
    const catLabel =
      loginTab === "RAKAN_NIAGA" ? "RAKAN NIAGA" : "CALON PLMR";
    const resolvedCandidateId = cleanIc;
    const datesByClass: Record<string, { start: string; end: string }> = {
      [primaryClass]: { start: primaryLLStart, end: primaryLLEnd },
    };
    if (twoActiveClasses && secondaryClass) {
      datesByClass[secondaryClass] = {
        start: secondaryLLStart,
        end: secondaryLLEnd,
      };
    }

    setIsAdmin1Session(false);
    setRole("CANDIDATE");
    setLoggedInInstructorId(null);
    setCandidateCategory(asCandidateCategory(catLabel));
    setCandidateId(resolvedCandidateId);
    setRegisteredCandidate({
      id: resolvedCandidateId,
      candidateId: resolvedCandidateId,
      fullName: cleanName || resolvedCandidateId,
      phone: cleanPhone,
      emergencyPhone: cleanEmergency,
      licenseClasses: activeClassList,
      licenseClass: primaryClass,
      secondaryLicenseClass: twoActiveClasses ? secondaryClass : undefined,
      lLicenseStart: primaryLLStart,
      lLicenseEnd: primaryLLEnd,
      lLicenseStartByClass: Object.fromEntries(
        Object.entries(datesByClass).map(([k, v]) => [k, v.start])
      ),
      lLicenseEndByClass: Object.fromEntries(
        Object.entries(datesByClass).map(([k, v]) => [k, v.end])
      ),
      hasTransport: false,
    });
    setActiveView("BOOKING");
  }

  function handleLogout() {
    setActiveView("LOGIN");
    setRole("CANDIDATE");
    setIsAdmin1Session(false);
    setStaffSubTab("SCHEDULE");
    setLoggedInInstructorId(null);
    setLoginError("");
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(PORTAL_SESSION_KEY);
      } catch {
        // Abaikan ralat
      }
    }
  }

  function handleUpdateInstructorRating(
    instructorId: string,
    starsGiven: number
  ) {
    setInstructors((prev) =>
      prev.map((item) => {
        if (item.id !== instructorId) return item;
        const currentAvg = Number(item.rating_avg || 5);
        const nextAvg = Number(((currentAvg + starsGiven) / 2).toFixed(1));
        return { ...item, rating_avg: nextAvg };
      })
    );
  }

  function handleAddReviewToSuperadmin(
    item: Omit<CandidateReviewItem, "id" | "createdAt">
  ) {
    const newItem: CandidateReviewItem = {
      ...item,
      id: `rev-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setReviews((prev) => [newItem, ...prev]);
  }

  function handleAddComplaintToSuperadmin(
    item: Omit<CandidateComplaintItem, "id" | "createdAt"> & {
      source?: string;
    }
  ) {
    const sourceTag =
      item.source ||
      (isAdmin1Session
        ? "ADMIN1"
        : String(candidateCategory || "CALON"));
    const rawId = String(item.candidateId || candidateId || "").trim();
    const formattedId = rawId
      ? rawId.startsWith(`[${sourceTag}]`)
        ? rawId
        : `[${sourceTag}] ${rawId}`
      : `[${sourceTag}]`;

    const newItem: CandidateComplaintItem = {
      ...item,
      candidateId: formattedId,
      id: `cmp-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setComplaints((prev) => [newItem, ...prev]);
  }

  function handleAdmin1QuickComplaintSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAdmin1ComplaintNotice("");
    const trimmedMsg = admin1ComplaintText.trim();
    if (!trimmedMsg) {
      setAdmin1ComplaintNotice(
        isBm
          ? "Sila masukkan butiran aduan sebelum menghantar."
          : "Please enter complaint details before submitting."
      );
      return;
    }
    const refText = admin1ComplaintRef.trim() || "ADUAN STAF";
    handleAddComplaintToSuperadmin({
      candidateId: refText,
      message: trimmedMsg,
      source: "ADMIN1",
    });
    setAdmin1ComplaintText("");
    setAdmin1ComplaintRef("");
    setAdmin1ComplaintNotice(
      isBm
        ? "Aduan berjaya dihantar ke ruangan Aduan Superadmin."
        : "Complaint submitted to Superadmin Complaints."
    );
  }

  function handleResetLocalStorage() {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(PORTAL_SESSION_KEY);
    window.localStorage.removeItem(SUPERADMIN_COMPLAINTS_KEY);
    window.location.reload();
  }

  const submitButtonLabel = useMemo(() => {
    if (loginTab === "RAKAN_NIAGA") {
      return isBm ? "MASUK PORTAL RAKAN NIAGA" : "ENTER PARTNER PORTAL";
    }
    if (loginTab === "PENGAJAR") {
      return isBm ? "MASUK PORTAL PENGAJAR" : "ENTER INSTRUCTOR PORTAL";
    }
    if (loginTab === "STAF") {
      return isBm ? "MASUK PORTAL STAF" : "ENTER STAFF PORTAL";
    }
    return isBm ? "MASUK PORTAL CALON PLMR" : "ENTER PLMR CANDIDATE PORTAL";
  }, [loginTab, isBm]);

  const isCandidateOrPartner = loginTab === "CALON" || loginTab === "RAKAN_NIAGA";
  const isStaffPortal = activeView !== "LOGIN" && role === "SUPERADMIN";
  const isFullSuperadmin = isStaffPortal && !isAdmin1Session;

  return (
    <div className="min-h-screen bg-[#eef2f8] text-slate-900">
      <header className="border-b border-slate-200/90 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <PlmrLogoBadge size="sm" />
            <span className="text-slate-300">|</span>
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              {isBm
                ? "PLMR4U • PORTAL PENGURUSAN LATIHAN & JADUAL"
                : "PLMR4U • TRAINING & SCHEDULE MANAGEMENT PORTAL"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {activeView !== "LOGIN" && (
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
              >
                {isBm ? "LOG KELUAR" : "LOGOUT"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLang("BM")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide transition ${
                isBm
                  ? "bg-[#0d1326] text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              BAHASA MELAYU
            </button>
            <button
              type="button"
              onClick={() => setLang("EN")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide transition ${
                !isBm
                  ? "bg-[#0d1326] text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              ENGLISH
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
        {dbWarning && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950">
            {dbWarning}
          </div>
        )}

        {activeView === "LOGIN" && (
          <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-xl font-black uppercase tracking-tight text-slate-950 sm:text-2xl">
                  {isBm ? "LOG MASUK PORTAL PLMR4U" : "PLMR4U PORTAL LOGIN"}
                </h1>
                <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                  {loginTab === "PENGAJAR"
                    ? isBm
                      ? "Masukkan ID (No. IC) dan Password (No. IC) pengajar untuk menyemak jadual."
                      : "Enter instructor ID (IC No.) and Password (IC No.) to view schedules."
                    : loginTab === "STAF"
                    ? isBm
                      ? "Masukkan ID dan Password staf untuk akses portal yang ditetapkan."
                      : "Enter staff ID and Password to access the assigned portal."
                    : isBm
                    ? "Pilih kategori akses anda dan lengkapkan maklumat untuk meneruskan ke portal."
                    : "Select your access category and complete details to continue to the portal."}
                </p>
              </div>
              <PlmrLogoBadge size="lg" />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(
                [
                  { id: "CALON", bm: "CALON PLMR", en: "PLMR CANDIDATE" },
                  { id: "RAKAN_NIAGA", bm: "RAKAN NIAGA", en: "BUSINESS PARTNER" },
                  { id: "PENGAJAR", bm: "PENGAJAR", en: "INSTRUCTOR" },
                  { id: "STAF", bm: "STAF", en: "STAFF" },
                ] as const
              ).map((tab) => {
                const active = loginTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLoginTab(tab.id);
                      setLoginError("");
                    }}
                    className={`rounded-xl px-3 py-2.5 text-xs font-extrabold uppercase tracking-wide transition ${
                      active
                        ? "bg-[#0d1326] text-white shadow-xs"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {isBm ? tab.bm : tab.en}
                  </button>
                );
              })}
            </div>

            {isCandidateOrPartner && (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCandidateSubTab("DAFTAR");
                    setLoginError("");
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                    candidateSubTab === "DAFTAR"
                      ? "bg-[#1b1464] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {isBm ? "PENDAFTARAN CALON" : "CANDIDATE REGISTRATION"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCandidateSubTab("SEDIA_ADA");
                    setLoginError("");
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                    candidateSubTab === "SEDIA_ADA"
                      ? "bg-[#1b1464] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {isBm ? "CALON SEDIA ADA" : "EXISTING CANDIDATE"}
                </button>
                <button
                  type="button"
                  onClick={() => setTwoActiveClasses((prev) => !prev)}
                  className={`rounded-xl border px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                    twoActiveClasses
                      ? "border-violet-600 bg-violet-50 text-violet-800"
                      : "border-slate-300 bg-white text-slate-600"
                  }`}
                >
                  {isBm
                    ? twoActiveClasses
                      ? "2 KELAS AKTIF (MOTOR + KERETA)"
                      : "1 KELAS AKTIF (KLIK UNTUK 2 KELAS)"
                    : twoActiveClasses
                    ? "2 ACTIVE CLASSES (MOTOR + CAR)"
                    : "1 ACTIVE CLASS (CLICK FOR 2 CLASSES)"}
                </button>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
              {loginTab === "PENGAJAR" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                      {isBm ? "ID (NO. IC)" : "ID (IC NO.)"}
                    </label>
                    <input
                      type="text"
                      value={instructorIcId}
                      onChange={(e) => setInstructorIcId(e.target.value)}
                      placeholder={isBm ? "Masukkan No. IC" : "Enter IC No."}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                      {isBm ? "PASSWORD (NO. IC)" : "PASSWORD (IC NO.)"}
                    </label>
                    <input
                      type="password"
                      value={instructorIcPassword}
                      onChange={(e) => setInstructorIcPassword(e.target.value)}
                      placeholder={isBm ? "Masukkan No. IC" : "Enter IC No."}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {loginTab === "STAF" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                      {isBm ? "ID STAF" : "STAFF ID"}
                    </label>
                    <input
                      type="text"
                      value={staffId}
                      onChange={(e) => setStaffId(e.target.value)}
                      placeholder={isBm ? "Masukkan ID Staf" : "Enter Staff ID"}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold uppercase text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                      {isBm ? "PASSWORD" : "PASSWORD"}
                    </label>
                    <input
                      type="password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder={isBm ? "Masukkan Password" : "Enter Password"}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {isCandidateOrPartner && (
                <>
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                      {loginTab === "RAKAN_NIAGA"
                        ? isBm
                          ? "NAMA PENUH RAKAN NIAGA / CALON"
                          : "PARTNER / CANDIDATE FULL NAME"
                        : isBm
                        ? "NAMA PENUH CALON"
                        : "CANDIDATE FULL NAME"}
                    </label>
                    <input
                      type="text"
                      value={loginName}
                      onChange={(e) => setLoginName(e.target.value)}
                      placeholder={
                        isBm
                          ? "cth: MOHAMMAD AIMAN HAKIM BIN MOHD YUSOF"
                          : "e.g. MOHAMMAD AIMAN HAKIM BIN MOHD YUSOF"
                      }
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold uppercase text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid gap-3.5 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                        {isBm ? "NO. KAD PENGENALAN (IC)" : "IC NUMBER"}
                      </label>
                      <input
                        type="text"
                        value={loginIc}
                        onChange={(e) => setLoginIc(e.target.value)}
                        placeholder="960107055035"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                        {isBm ? "NO. TELEFON" : "PHONE NUMBER"}
                      </label>
                      <input
                        type="text"
                        value={loginPhone}
                        onChange={(e) => setLoginPhone(e.target.value)}
                        placeholder="0122627788"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                        {isBm ? "NO. TELEFON KECEMASAN" : "EMERGENCY PHONE NO."}
                      </label>
                      <input
                        type="text"
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                        placeholder="0133840304"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
                    <div className="space-y-3">
                      <div className="text-[11px] font-black uppercase tracking-wide text-slate-800">
                        {isBm
                          ? "KELAS PERTAMA & TEMPOH LESEN L"
                          : "FIRST CLASS & L-LICENSE PERIOD"}
                      </div>
                      <div className="grid gap-3.5 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                            {isBm ? "KELAS DIAMBIL" : "CLASS ENROLLED"}
                          </label>
                          <select
                            value={primaryClass}
                            onChange={(e) => setPrimaryClass(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          >
                            {PRIMARY_CLASS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {isBm ? opt.labelBm : opt.labelEn}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                            {isBm
                              ? "TARIKH LESEN L : TARIKH AWAL"
                              : "L-LICENSE : START DATE"}
                          </label>
                          <input
                            type="date"
                            value={primaryLLStart}
                            onChange={(e) => setPrimaryLLStart(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                            {isBm
                              ? "TARIKH LESEN L : TARIKH AKHIR"
                              : "L-LICENSE : EXPIRY DATE"}
                          </label>
                          <input
                            type="date"
                            value={primaryLLEnd}
                            onChange={(e) => setPrimaryLLEnd(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="text-xs text-slate-700">
                        {isBm
                          ? `Jam keseluruhan belajar (${primaryClass}): ${primaryQuota.total} jam (KPP02: ${primaryQuota.kpp02} jam, KPP03: ${primaryQuota.kpp03} jam).`
                          : `Total learning hours (${primaryClass}): ${primaryQuota.total} hrs (KPP02: ${primaryQuota.kpp02} hrs, KPP03: ${primaryQuota.kpp03} hrs).`}
                      </div>
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 px-4 py-2.5 text-xs font-semibold text-emerald-950">
                        {primaryLLEnd && primaryDaysLeft !== null
                          ? primaryDaysLeft < 0
                            ? isBm
                              ? `Lesen L (${primaryClass}) telah tamat tempoh pada ${primaryLLEnd} (${Math.abs(
                                  primaryDaysLeft
                                )} hari lalu).`
                              : `L-License (${primaryClass}) expired on ${primaryLLEnd} (${Math.abs(
                                  primaryDaysLeft
                                )} days ago).`
                            : isBm
                            ? `Tarikh lesen L (${primaryClass}) sah: ${
                                primaryLLStart || "-"
                              } hingga ${primaryLLEnd} (${primaryDaysLeft} hari lagi).`
                            : `L-License (${primaryClass}) valid: ${
                                primaryLLStart || "-"
                              } to ${primaryLLEnd} (${primaryDaysLeft} days left).`
                          : isBm
                          ? `Sila pilih tarikh sah Lesen L bagi kelas ${primaryClass}.`
                          : `Please select valid L-License dates for class ${primaryClass}.`}
                      </div>
                    </div>

                    {twoActiveClasses && (
                      <div className="space-y-3 border-t border-slate-200 pt-4">
                        <div className="text-[11px] font-black uppercase tracking-wide text-slate-800">
                          {isBm
                            ? "KELAS KEDUA & TEMPOH LESEN L"
                            : "SECOND CLASS & L-LICENSE PERIOD"}
                        </div>
                        <div className="grid gap-3.5 sm:grid-cols-3">
                          <div>
                            <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                              {isBm ? "KELAS KEDUA" : "SECOND CLASS"}
                            </label>
                            <select
                              value={secondaryClass}
                              onChange={(e) => setSecondaryClass(e.target.value)}
                              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                            >
                              {SECONDARY_CLASS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {isBm ? opt.labelBm : opt.labelEn}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                              {isBm
                                ? "TARIKH LESEN L : TARIKH AWAL"
                                : "L-LICENSE : START DATE"}
                            </label>
                            <input
                              type="date"
                              value={secondaryLLStart}
                              onChange={(e) => setSecondaryLLStart(e.target.value)}
                              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                              {isBm
                                ? "TARIKH LESEN L : TARIKH AKHIR"
                                : "L-LICENSE : EXPIRY DATE"}
                            </label>
                            <input
                              type="date"
                              value={secondaryLLEnd}
                              onChange={(e) => setSecondaryLLEnd(e.target.value)}
                              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="text-xs text-slate-700">
                          {isBm
                            ? `Jam keseluruhan belajar (${secondaryClass}): ${secondaryQuota.total} jam (KPP02: ${secondaryQuota.kpp02} jam, KPP03: ${secondaryQuota.kpp03} jam).`
                            : `Total learning hours (${secondaryClass}): ${secondaryQuota.total} hrs (KPP02: ${secondaryQuota.kpp02} hrs, KPP03: ${secondaryQuota.kpp03} hrs).`}
                        </div>
                        <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 px-4 py-2.5 text-xs font-semibold text-emerald-950">
                          {secondaryLLEnd && secondaryDaysLeft !== null
                            ? secondaryDaysLeft < 0
                              ? isBm
                                ? `Lesen L (${secondaryClass}) telah tamat tempoh pada ${secondaryLLEnd} (${Math.abs(
                                    secondaryDaysLeft
                                  )} hari lalu).`
                                : `L-License (${secondaryClass}) expired on ${secondaryLLEnd} (${Math.abs(
                                    secondaryDaysLeft
                                  )} days ago).`
                              : isBm
                              ? `Tarikh lesen L (${secondaryClass}) sah: ${
                                  secondaryLLStart || "-"
                                } hingga ${secondaryLLEnd} (${secondaryDaysLeft} hari lagi).`
                              : `L-License (${secondaryClass}) valid: ${
                                  secondaryLLStart || "-"
                                } to ${secondaryLLEnd} (${secondaryDaysLeft} days left).`
                            : isBm
                            ? `Sila pilih tarikh sah Lesen L bagi kelas ${secondaryClass}.`
                            : `Please select valid L-License dates for class ${secondaryClass}.`}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {loginError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-[#0d1326] px-5 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-xs transition hover:bg-slate-800"
              >
                {submitButtonLabel}
              </button>
            </form>
          </div>
        )}

        {isStaffPortal && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span
                className={`rounded-lg px-3 py-1.5 text-xs font-black uppercase tracking-wider text-white ${
                  isFullSuperadmin ? "bg-indigo-700" : "bg-[#0d1326]"
                }`}
              >
                {isFullSuperadmin
                  ? isBm
                    ? "PORTAL SUPERADMIN"
                    : "SUPERADMIN PORTAL"
                  : isBm
                  ? "PORTAL ADMIN (ADMIN1)"
                  : "ADMIN PORTAL (ADMIN1)"}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {isFullSuperadmin
                  ? isBm
                    ? "Akses penuh pengurusan jadual, pengajar, ulasan, aduan & tetapan sistem"
                    : "Full access to schedules, instructors, reviews, complaints & system settings"
                  : isBm
                  ? "Pengurusan jadual latihan, tempahan calon/rakan niaga & penghantaran aduan ke Superadmin"
                  : "Manage training schedules, candidate/partner bookings & submit complaints to Superadmin"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStaffSubTab("SCHEDULE")}
                className={`rounded-xl px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                  staffSubTab === "SCHEDULE"
                    ? "bg-[#0d1326] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {isBm ? "Jadual & Tempahan" : "Schedules & Bookings"}
              </button>

              {isFullSuperadmin && (
                <button
                  type="button"
                  onClick={() => setStaffSubTab("INSTRUCTOR_OVERVIEW")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                    staffSubTab === "INSTRUCTOR_OVERVIEW"
                      ? "bg-[#0d1326] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {isBm ? "Paparan Jadual Pengajar" : "Instructor Schedule View"}
                </button>
              )}

              {isFullSuperadmin && (
                <button
                  type="button"
                  onClick={() => setStaffSubTab("REVIEWS_COMPLAINTS")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                    staffSubTab === "REVIEWS_COMPLAINTS"
                      ? "bg-[#0d1326] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {isBm
                    ? `Ulasan, Aduan & Tetapan (${reviews.length + complaints.length})`
                    : `Reviews, Complaints & Settings (${reviews.length + complaints.length})`}
                </button>
              )}
            </div>
          </div>
        )}

        {isStaffPortal && isAdmin1Session && staffSubTab === "SCHEDULE" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-black uppercase tracking-wide text-slate-900">
                  {isBm
                    ? "HANTAR ADUAN KE RUANGAN SUPERADMIN (ADMIN1)"
                    : "SUBMIT COMPLAINT TO SUPERADMIN (ADMIN1)"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isBm
                    ? "Sebarang aduan yang dihantar oleh ADMIN1 atau calon akan dipaparkan terus dalam ruangan Aduan Superadmin."
                    : "Any complaint submitted by ADMIN1 or candidates will appear directly in Superadmin Complaints."}
                </p>
              </div>
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-indigo-800">
                {isBm
                  ? `Jumlah Aduan Dihantar: ${complaints.length}`
                  : `Total Complaints: ${complaints.length}`}
              </span>
            </div>

            <form
              onSubmit={handleAdmin1QuickComplaintSubmit}
              className="mt-4 grid gap-3 sm:grid-cols-3"
            >
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                  {isBm ? "NO. IC / ID CALON / RUJUKAN" : "IC NO. / CANDIDATE ID / REF"}
                </label>
                <input
                  type="text"
                  value={admin1ComplaintRef}
                  onChange={(e) => setAdmin1ComplaintRef(e.target.value)}
                  placeholder={isBm ? "cth: 960107055035 / CALON-105" : "e.g. 960107055035 / CALON-105"}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                  {isBm ? "BUTIRAN ADUAN" : "COMPLAINT DETAILS"}
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={admin1ComplaintText}
                    onChange={(e) => setAdmin1ComplaintText(e.target.value)}
                    placeholder={
                      isBm
                        ? "Tulis aduan calon atau isu operasi untuk perhatian Superadmin..."
                        : "Enter candidate complaint or operational issue for Superadmin..."
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-[#0d1326] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-slate-800"
                  >
                    {isBm ? "HANTAR ADUAN" : "SUBMIT COMPLAINT"}
                  </button>
                </div>
              </div>
            </form>

            {admin1ComplaintNotice && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900">
                {admin1ComplaintNotice}
              </div>
            )}
          </div>
        )}

        {isStaffPortal && staffSubTab === "SCHEDULE" && (
          <ScheduleSection
            lang={lang}
            role={role}
            candidateCategory={candidateCategory}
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
            registeredCandidate={registeredCandidate}
            onBookingCreated={() => void loadData()}
            onUpdateInstructorRating={handleUpdateInstructorRating}
            onAddReviewToSuperadmin={handleAddReviewToSuperadmin}
            onAddComplaintToSuperadmin={handleAddComplaintToSuperadmin}
          />
        )}

        {isFullSuperadmin && staffSubTab === "INSTRUCTOR_OVERVIEW" && (
          <ScheduleSection
            lang={lang}
            role="INSTRUCTOR"
            candidateCategory={candidateCategory}
            mode="INSTRUCTOR_VIEW"
            instructors={instructors}
            enrollments={enrollments}
            bookings={bookings}
            loading={loading}
            loggedInInstructorId={null}
            enrollmentId={enrollmentId}
            setEnrollmentId={setEnrollmentId}
            candidateId={candidateId}
            setCandidateId={setCandidateId}
            registeredCandidate={registeredCandidate}
            onBookingCreated={() => void loadData()}
            onUpdateInstructorRating={handleUpdateInstructorRating}
            onAddReviewToSuperadmin={handleAddReviewToSuperadmin}
            onAddComplaintToSuperadmin={handleAddComplaintToSuperadmin}
          />
        )}

        {isFullSuperadmin && staffSubTab === "REVIEWS_COMPLAINTS" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-950">
                  {isBm
                    ? "RINGKASAN ULASAN, ADUAN & TETAPAN SISTEM (SUPERADMIN)"
                    : "REVIEWS, COMPLAINTS & SYSTEM SETTINGS (SUPERADMIN)"}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {isBm
                    ? "Semakan ulasan pengajar, aduan calon & ADMIN1, dan tetapan data lokal sistem."
                    : "Review instructor ratings, complaints from candidates & ADMIN1, and local system storage."}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetLocalStorage}
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-800 hover:bg-rose-100"
              >
                {isBm ? "Reset data lokal" : "Reset local data"}
              </button>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-xs font-extrabold uppercase text-slate-900">
                  {isBm
                    ? `ULASAN PENGAJAR (${reviews.length})`
                    : `INSTRUCTOR REVIEWS (${reviews.length})`}
                </h3>
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-extrabold text-slate-900">
                      <span>{rev.instructorName}</span>
                      <span className="text-amber-700">★ {rev.stars}/5</span>
                    </div>
                    <p className="mt-1 text-slate-700">{rev.comment || "-"}</p>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {rev.candidateId} • {rev.createdAt}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-xs font-extrabold uppercase text-slate-900">
                  {isBm
                    ? `ADUAN CALON & ADMIN1 (${complaints.length})`
                    : `CANDIDATE & ADMIN1 COMPLAINTS (${complaints.length})`}
                </h3>
                {complaints.map((cmp) => {
                  const rec = cmp as unknown as Record<string, unknown>;
                  const msg = String(
                    rec.message ||
                      rec.complaint ||
                      rec.description ||
                      rec.notes ||
                      "-"
                  );
                  const senderLabel = String(cmp.candidateId || "-");
                  const isFromAdmin1 = senderLabel.toUpperCase().includes("ADMIN1");
                  return (
                    <div
                      key={cmp.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${
                            isFromAdmin1
                              ? "bg-indigo-100 text-indigo-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isFromAdmin1 ? "ADMIN1" : "CALON"}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {cmp.createdAt}
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold text-slate-900">{msg}</p>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {senderLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {!isStaffPortal && activeView === "BOOKING" && (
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
            registeredCandidate={registeredCandidate}
            onBookingCreated={() => void loadData()}
            onUpdateInstructorRating={handleUpdateInstructorRating}
            onAddReviewToSuperadmin={handleAddReviewToSuperadmin}
            onAddComplaintToSuperadmin={handleAddComplaintToSuperadmin}
          />
        )}

        {!isStaffPortal && activeView === "INSTRUCTOR" && (
          <ScheduleSection
            lang={lang}
            role="INSTRUCTOR"
            candidateCategory={candidateCategory}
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
            registeredCandidate={registeredCandidate}
            onBookingCreated={() => void loadData()}
            onUpdateInstructorRating={handleUpdateInstructorRating}
            onAddReviewToSuperadmin={handleAddReviewToSuperadmin}
            onAddComplaintToSuperadmin={handleAddComplaintToSuperadmin}
          />
        )}
      </main>
    </div>
  );
}