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
import { PaymentAddOnItem, PaymentGatePanel } from "@/components/PaymentGatePanel";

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

interface ReceiptRecord {
  id: string;
  refNo: string;
  dateIso: string;
  candidateLabel: string;
  amountRm: number;
  method: string;
  notes: string;
}

interface PackageCatalogItem {
  id: string;
  code: string;
  titleBm: string;
  titleEn: string;
  categoryLabel: string;
  plmrPriceRm: number;
  partnerPriceRm: number;
  descBm: string;
  descEn: string;
  defaultBookingKind: string;
}

interface TransportOptionItem {
  id: string;
  labelBm: string;
  labelEn: string;
  feeRm: number;
}

const TRANSPORT_OPTIONS: TransportOptionItem[] = [
  {
    id: "tr-self",
    labelBm: "Sendiri / Hadir ke Pusat Latihan",
    labelEn: "Self / Attend at Training Center",
    feeRm: 0,
  },
  {
    id: "tr-local",
    labelBm: "Pengangkutan Kawasan Sekitar (+RM 50.00)",
    labelEn: "Local Area Transport (+RM 50.00)",
    feeRm: 50,
  },
  {
    id: "tr-extended",
    labelBm: "Pengangkutan Luar Kawasan / Sesi JPJ (+RM 100.00)",
    labelEn: "Extended / JPJ Session Transport (+RM 100.00)",
    feeRm: 100,
  },
];

const INITIAL_PACKAGE_CATALOG: PackageCatalogItem[] = [
  {
    id: "pkg-d",
    code: "LESEN D",
    titleBm: "Pakej Lesen Memandu Kereta (Kelas D)",
    titleEn: "Car Driving License Package (Class D)",
    categoryLabel: "D (Manual)",
    plmrPriceRm: 1650,
    partnerPriceRm: 1500,
    descBm: "KPP01, KPP02 (Litar), KPP03 (Jalan Raya) & ujian praktikal JPJ.",
    descEn: "KPP01, KPP02 (Circuit), KPP03 (Road) & JPJ practical test.",
    defaultBookingKind: "CIRCUIT",
  },
  {
    id: "pkg-da",
    code: "LESEN DA",
    titleBm: "Pakej Lesen Memandu Kereta Auto (Kelas DA)",
    titleEn: "Auto Car Driving License Package (Class DA)",
    categoryLabel: "DA (Auto)",
    plmrPriceRm: 1750,
    partnerPriceRm: 1600,
    descBm: "KPP01, latihan litar & jalan raya transmisi automatik serta ujian JPJ.",
    descEn: "KPP01, auto circuit & road training plus JPJ test.",
    defaultBookingKind: "ROAD",
  },
  {
    id: "pkg-b2",
    code: "LESEN B2",
    titleBm: "Pakej Lesen Motosikal (Kelas B2 ≤ 250cc)",
    titleEn: "Motorcycle License Package (Class B2 ≤ 250cc)",
    categoryLabel: "B2",
    plmrPriceRm: 650,
    partnerPriceRm: 580,
    descBm: "Latihan litar motosikal & ujian JPJ mengikut silibus semasa.",
    descEn: "Motorcycle circuit training & JPJ test per current syllabus.",
    defaultBookingKind: "KPP02",
  },
  {
    id: "pkg-b-full",
    code: "LESEN B",
    titleBm: "Pakej Lesen Motosikal Kuasa Tinggi (Kelas B)",
    titleEn: "Full Motorcycle License Package (Class B)",
    categoryLabel: "B (>500cc)",
    plmrPriceRm: 1200,
    partnerPriceRm: 1080,
    descBm: "Latihan pengendalian motosikal berkuasa tinggi & sesi ujian JPJ.",
    descEn: "High-powered motorcycle handling & JPJ test session.",
    defaultBookingKind: "KPP03",
  },
];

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
    const dayOfWeek = base.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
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

function isPartnerCategory(category: unknown): boolean {
  const normalized = String(category || "").toUpperCase();
  return normalized.includes("RAKAN") || normalized.includes("PARTNER");
}

function formatRm(amount: number): string {
  return `RM ${amount.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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
  onUpdateInstructorRating,
  onAddReviewToSuperadmin,
  onAddComplaintToSuperadmin,
  externalAddOns = [],
  onAddPenaltyAddOn,
}: ScheduleSectionProps) {
  const isBm = lang === "BM";
  const isInstructorView = mode === "INSTRUCTOR_VIEW";
  const isStaff = role === "ADMIN1" || role === "SUPERADMIN";

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso());
  const [instructorPeriod, setInstructorPeriod] = useState<InstructorPeriodScope>("DATE");
  const [durationHours, setDurationHours] = useState<number>(2);
  const [selectedInstructorId, setSelectedInstructorId] = useState<string>("");
  const [hasInitializedInstructor, setHasInitializedInstructor] = useState<boolean>(false);
  const [selectedSlotStart, setSelectedSlotStart] = useState<string>("");
  const [bookingKind, setBookingKind] = useState<string>("CIRCUIT");

  // Katalog, Tambah Pakej, Harga Mengikut Kategori & Pengangkutan
  const [packages, setPackages] = useState<PackageCatalogItem[]>(INITIAL_PACKAGE_CATALOG);
  const [selectedPackageId, setSelectedPackageId] = useState<string>(INITIAL_PACKAGE_CATALOG[0].id);
  const [pricingTierOverride, setPricingTierOverride] = useState<
    "AUTO" | "PLMR" | "RAKAN_NIAGA"
  >("AUTO");
  const [selectedTransportId, setSelectedTransportId] = useState<string>(TRANSPORT_OPTIONS[0].id);

  // Borang tambah pakej baharu (Admin / Superadmin)
  const [newPkgCode, setNewPkgCode] = useState<string>("");
  const [newPkgTitle, setNewPkgTitle] = useState<string>("");
  const [newPkgCategory, setNewPkgCategory] = useState<string>("D");
  const [newPkgPlmrPrice, setNewPkgPlmrPrice] = useState<string>("1650");
  const [newPkgPartnerPrice, setNewPkgPartnerPrice] = useState<string>("1500");
  const [newPkgDesc, setNewPkgDesc] = useState<string>("");
  const [newPkgKind, setNewPkgKind] = useState<string>("CIRCUIT");

  // Borang edit harga pakej sedia ada (Admin / Superadmin)
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [editPlmrPrice, setEditPlmrPrice] = useState<string>("");
  const [editPartnerPrice, setEditPartnerPrice] = useState<string>("");

  const [activeSubTab, setActiveSubTab] = useState<
    "BOOK" | "LIST" | "CATALOG" | "PAYMENT" | "FEEDBACK"
  >("BOOK");

  // Sekatan & Penalti
  const [isRestricted, setIsRestricted] = useState<boolean>(false);
  const [restrictionReason, setRestrictionReason] = useState<string>("");
  const [penaltyAmount, setPenaltyAmount] = useState<string>("50");
  const [penaltyNote, setPenaltyNote] = useState<string>("");

  // Pembayaran & Resit
  const [paidAmount, setPaidAmount] = useState<string>(
    String(INITIAL_PACKAGE_CATALOG[0].plmrPriceRm)
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("QR / FPX");
  const [paymentNotes, setPaymentNotes] = useState<string>("");
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);

  // WhatsApp
  const [waPhone, setWaPhone] = useState<string>("60123456789");
  const [waMessage, setWaMessage] = useState<string>("");

  // Review & Ruang Aduan
  const [reviewInstructorId, setReviewInstructorId] = useState<string>("");
  const [reviewStars, setReviewStars] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [complaintTitle, setComplaintTitle] = useState<string>("");
  const [complaintDetails, setComplaintDetails] = useState<string>("");

  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const effectiveIsPartner = useMemo(() => {
    if (isStaff) {
      if (pricingTierOverride === "RAKAN_NIAGA") return true;
      if (pricingTierOverride === "PLMR") return false;
    }
    return isPartnerCategory(candidateCategory);
  }, [isStaff, pricingTierOverride, candidateCategory]);

  const activeTierLabel = useMemo(() => {
    if (effectiveIsPartner) {
      return isBm ? "Calon Rakan Niaga" : "Business Partner Candidate";
    }
    return isBm ? "Calon PLMR" : "PLMR Candidate";
  }, [effectiveIsPartner, isBm]);

  const activeTransport = useMemo(() => {
    return TRANSPORT_OPTIONS.find((t) => t.id === selectedTransportId) || TRANSPORT_OPTIONS[0];
  }, [selectedTransportId]);

  function getPackageBasePriceForActiveTier(pkg: PackageCatalogItem): number {
    return effectiveIsPartner ? pkg.partnerPriceRm : pkg.plmrPriceRm;
  }

  function getPackageTotalWithTransport(pkg: PackageCatalogItem): number {
    return getPackageBasePriceForActiveTier(pkg) + activeTransport.feeRm;
  }

  useEffect(() => {
    const activePkg = packages.find((p) => p.id === selectedPackageId) || packages[0];
    if (activePkg) {
      setPaidAmount(String(getPackageTotalWithTransport(activePkg)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveIsPartner, selectedPackageId, packages, activeTransport]);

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

  useEffect(() => {
    if (!reviewInstructorId && instructors.length > 0) {
      setReviewInstructorId(instructors[0].id);
    }
  }, [reviewInstructorId, instructors]);

  useEffect(() => {
    if (!waMessage) {
      const instName =
        instructors.find((x) => x.id === selectedInstructorId)?.display_name || "Pengajar PLMR";
      setWaMessage(
        isBm
          ? `Assalamualaikum/Salam sejahtera PLMR. Semakan jadual/tempahan ${instName} pada tarikh ${selectedDate}.`
          : `Hello PLMR. Checking schedule/booking for ${instName} on ${selectedDate}.`
      );
    }
  }, [waMessage, instructors, selectedInstructorId, selectedDate, isBm]);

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
        if (b.booking_date < effectiveStartDate || b.booking_date > effectiveEndDate) return false;
        if (selectedInstructorId && b.instructor_id !== selectedInstructorId) return false;
        return true;
      }
      if (selectedDate && b.booking_date !== selectedDate) return false;
      if (candidateId && role === "CANDIDATE" && b.candidate_id !== candidateId) return false;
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

  function findBookingForSlot(instructorId: string, targetDate: string, slotStart: string) {
    return (
      bookings.find(
        (b) =>
          (b.instructor_id || "") === instructorId &&
          b.booking_date === targetDate &&
          b.status !== "CANCELLED" &&
          b.start_time.slice(0, 5) === slotStart
      ) || null
    );
  }

  function hasEnoughHoursFromSlot(slotIndex: number): boolean {
    if (durationHours <= 1) return true;
    for (let offset = 0; offset < durationHours; offset++) {
      const target = ALL_SLOTS[slotIndex + offset];
      if (!target || target.isBreak) return false;
    }
    return true;
  }

  function handleAddNewPackage(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!isStaff) return;

    const titleTrim = newPkgTitle.trim();
    const codeTrim = (newPkgCode.trim() || titleTrim.toUpperCase()).slice(0, 24);
    const plmrNum = Number(newPkgPlmrPrice);
    const partnerNum = Number(newPkgPartnerPrice);

    if (!titleTrim) {
      setStatusMsg({
        type: "err",
        text: isBm ? "Sila masukkan nama pakej baharu." : "Please enter a new package name.",
      });
      return;
    }

    if (Number.isNaN(plmrNum) || plmrNum < 0 || Number.isNaN(partnerNum) || partnerNum < 0) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila masukkan harga Calon PLMR & Calon Rakan Niaga yang sah."
          : "Enter valid PLMR and Business Partner prices.",
      });
      return;
    }

    const created: PackageCatalogItem = {
      id: `pkg-${Date.now()}`,
      code: codeTrim || "PAKEJ BARU",
      titleBm: titleTrim,
      titleEn: titleTrim,
      categoryLabel: newPkgCategory.trim() || "Umum",
      plmrPriceRm: plmrNum,
      partnerPriceRm: partnerNum,
      descBm:
        newPkgDesc.trim() ||
        (isBm ? "Pakej latihan memandu PLMR." : "PLMR driving training package."),
      descEn:
        newPkgDesc.trim() ||
        (isBm ? "Pakej latihan memandu PLMR." : "PLMR driving training package."),
      defaultBookingKind: newPkgKind,
    };

    setPackages((prev) => [...prev, created]);
    setSelectedPackageId(created.id);
    setNewPkgCode("");
    setNewPkgTitle("");
    setNewPkgDesc("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Pakej "${created.titleBm}" berjaya ditambah ke katalog.`
        : `Package "${created.titleEn}" added to catalog.`,
    });
  }

  function startEditingPackage(pkg: PackageCatalogItem) {
    if (!isStaff) return;
    setEditingPackageId(pkg.id);
    setEditPlmrPrice(String(pkg.plmrPriceRm));
    setEditPartnerPrice(String(pkg.partnerPriceRm));
    setStatusMsg(null);
  }

  function handleSavePackagePrices(pkgId: string) {
    if (!isStaff) return;
    const nextPlmr = Number(editPlmrPrice);
    const nextPartner = Number(editPartnerPrice);
    if (Number.isNaN(nextPlmr) || nextPlmr < 0 || Number.isNaN(nextPartner) || nextPartner < 0) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? "Sila masukkan harga yang sah (0 atau lebih) untuk Calon PLMR dan Calon Rakan Niaga."
          : "Enter valid non-negative prices for PLMR and Business Partner candidates.",
      });
      return;
    }

    setPackages((prev) =>
      prev.map((item) =>
        item.id === pkgId
          ? { ...item, plmrPriceRm: nextPlmr, partnerPriceRm: nextPartner }
          : item
      )
    );
    setEditingPackageId(null);
    setStatusMsg({
      type: "ok",
      text: isBm
        ? "Harga pakej (Calon PLMR & Calon Rakan Niaga) berjaya dikemaskini."
        : "Package prices (PLMR & Business Partner) updated.",
    });
  }

  function handleSelectPackageForBooking(pkg: PackageCatalogItem) {
    const totalPrice = getPackageTotalWithTransport(pkg);
    const trLabel = isBm ? activeTransport.labelBm : activeTransport.labelEn;
    setSelectedPackageId(pkg.id);
    setBookingKind(pkg.defaultBookingKind);
    setPaidAmount(String(totalPrice));
    setPaymentNotes(`${pkg.code} (${activeTierLabel}) • ${trLabel}`);
    setActiveSubTab("BOOK");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Pakej dipilih: ${pkg.titleBm} (${activeTierLabel}, ${trLabel} — Jumlah: ${formatRm(
            totalPrice
          )}).`
        : `Selected package: ${pkg.titleEn} (${activeTierLabel}, ${trLabel} — Total: ${formatRm(
            totalPrice
          )}).`,
    });
  }

  function handleIssueReceipt(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const amt = Number(paidAmount);
    if (!amt || amt <= 0) {
      setStatusMsg({
        type: "err",
        text: isBm ? "Sila masukkan jumlah bayaran yang sah." : "Please enter a valid payment amount.",
      });
      return;
    }

    const trLabel = isBm ? activeTransport.labelBm : activeTransport.labelEn;
    const newRec: ReceiptRecord = {
      id: `${Date.now()}`,
      refNo: `RESIT-${Math.floor(100000 + Math.random() * 900000)}`,
      dateIso: getTodayIso(),
      candidateLabel: `${candidateId || enrollmentId || role} (${activeTierLabel})`,
      amountRm: amt,
      method: paymentMethod,
      notes:
        paymentNotes.trim() ||
        `${isBm ? "Bayaran tempahan / pakej" : "Booking / package payment"} • ${trLabel}`,
    };

    setReceipts((prev) => [newRec, ...prev]);
    setPaymentNotes("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Resit ${newRec.refNo} (${formatRm(amt)}) berjaya dijana.`
        : `Receipt ${newRec.refNo} (${formatRm(amt)}) generated.`,
    });
  }

  function handleAddPenalty(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const amt = Number(penaltyAmount);
    if (!amt || amt <= 0) {
      setStatusMsg({
        type: "err",
        text: isBm ? "Masukkan jumlah penalti/sekatan yang sah." : "Enter a valid penalty amount.",
      });
      return;
    }

    if (onAddPenaltyAddOn) {
      onAddPenaltyAddOn({
        id: `pen-${Date.now()}`,
        label: penaltyNote.trim() || (isBm ? "Caj Sekatan / Penalti" : "Restriction / Penalty Fee"),
        amountRm: amt,
      });
    }
    setPenaltyNote("");
    setStatusMsg({
      type: "ok",
      text: isBm
        ? `Caj penalti ${formatRm(amt)} berjaya ditambah.`
        : `Penalty fee ${formatRm(amt)} added.`,
    });
  }

  function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!reviewInstructorId) return;

    if (onUpdateInstructorRating) {
      onUpdateInstructorRating(reviewInstructorId, reviewStars);
    }
    if (onAddReviewToSuperadmin) {
      onAddReviewToSuperadmin({
        instructorId: reviewInstructorId,
        instructorName: instructorNameMap.get(reviewInstructorId) || reviewInstructorId,
        candidateId: candidateId || "",
        stars: reviewStars,
        comment: reviewComment.trim(),
      });
    }
    setReviewComment("");
    setStatusMsg({
      type: "ok",
      text: isBm ? "Review / penilaian berjaya dihantar." : "Review submitted.",
    });
  }

  function handleSubmitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    if (!complaintTitle.trim() && !complaintDetails.trim()) {
      setStatusMsg({
        type: "err",
        text: isBm ? "Sila isi tajuk atau butiran aduan." : "Please enter complaint title or details.",
      });
      return;
    }

    const combinedMessage =
      [complaintTitle.trim(), complaintDetails.trim()].filter(Boolean).join(" — ") ||
      (isBm ? "Aduan Jadual / Perkhidmatan" : "Schedule / Service Complaint");

    if (onAddComplaintToSuperadmin) {
      const payload = {
        candidateId: candidateId || "",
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
      text: isBm ? "Aduan berjaya dihantar ke ruang aduan." : "Complaint submitted to complaints log.",
    });
  }

  function buildWhatsAppHref(): string {
    const cleaned = waPhone.replace(/[^0-9]/g, "");
    const normalized = cleaned.startsWith("0") ? `6${cleaned}` : cleaned;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(waMessage)}`;
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);

    if (isRestricted && !isStaff) {
      setStatusMsg({
        type: "err",
        text: isBm
          ? `Tempahan disekat${restrictionReason ? `: ${restrictionReason}` : ""}. Sila hubungi admin.`
          : `Booking restricted${restrictionReason ? `: ${restrictionReason}` : ""}. Please contact admin.`,
      });
      return;
    }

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
          const bookedRow = findBookingForSlot(inst.id, targetDate, slot.start);
          const enoughHours = hasEnoughHoursFromSlot(idx);
          const isSelected =
            !isInstructorView &&
            selectedInstructorId === inst.id &&
            selectedSlotStart === slot.start;

          if (slot.isBreak) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-rose-900">{slot.label}</div>
                <div className="text-xs text-rose-700">{slot.sub}</div>
                <div className="mt-1 text-xs font-bold text-rose-700">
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
                <div className="text-xs text-amber-800">{slot.sub}</div>
                <div className="mt-1 text-xs font-extrabold text-amber-900">
                  {isBm ? "Sudah Ditempah" : "Booked"} ({bookedRow.duration_hours}j)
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
                <div className="text-xs font-bold text-slate-400">{slot.label}</div>
                <div className="text-xs text-slate-400">{slot.sub}</div>
                <div className="mt-1 text-xs font-semibold text-slate-400">
                  {isBm ? "Tak cukup jam" : "Not enough hours"}
                </div>
              </div>
            );
          }

          if (isInstructorView) {
            return (
              <div
                key={slot.start}
                className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-center"
              >
                <div className="text-xs font-extrabold text-emerald-950">{slot.label}</div>
                <div className="text-xs text-emerald-800">{slot.sub}</div>
                <div className="mt-1 text-xs font-bold text-emerald-700">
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
              className={`rounded-xl border p-3 text-center ${
                isSelected
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-emerald-300 bg-emerald-50 text-emerald-950"
              }`}
            >
              <div className="text-xs font-extrabold">{slot.label}</div>
              <div className="text-xs opacity-85">{slot.sub}</div>
              <div className="mt-1 text-xs font-bold">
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
      {isRestricted && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-900">
          {isBm
            ? `Status Sekatan Aktif${restrictionReason ? ` — ${restrictionReason}` : ""}`
            : `Restriction Active${restrictionReason ? ` — ${restrictionReason}` : ""}`}
        </div>
      )}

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

        <button
          type="button"
          onClick={() => setActiveSubTab("CATALOG")}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
            activeSubTab === "CATALOG"
              ? "bg-sky-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Katalog, Pakej & Pengangkutan" : "Catalog, Packages & Transport"}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("PAYMENT")}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
            activeSubTab === "PAYMENT"
              ? "bg-emerald-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Pembayaran, Resit & Sekatan" : "Payment, Receipt & Hold"}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("FEEDBACK")}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
            activeSubTab === "FEEDBACK"
              ? "bg-amber-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Ruang Aduan, Review & WhatsApp" : "Complaints, Review & WhatsApp"}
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

      {activeSubTab === "CATALOG" && (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {isStaff
                  ? isBm
                    ? "Katalog Pakej, Harga Mengikut Kategori & Pengangkutan"
                    : "Package Catalog, Tier Pricing & Transport Options"
                  : isBm
                  ? `Katalog & Harga Pakej (${activeTierLabel})`
                  : `Package Catalog & Pricing (${activeTierLabel})`}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {isBm
                  ? `Kategori aktif: ${activeTierLabel} • Pengangkutan: ${activeTransport.labelBm}`
                  : `Active tier: ${activeTierLabel} • Transport: ${activeTransport.labelEn}`}
              </p>
            </div>

            {isStaff && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600">
                  {isBm ? "Paparan Kategori:" : "View Tier:"}
                </span>
                <button
                  type="button"
                  onClick={() => setPricingTierOverride("AUTO")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    pricingTierOverride === "AUTO"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  onClick={() => setPricingTierOverride("PLMR")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    pricingTierOverride === "PLMR"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Calon PLMR
                </button>
                <button
                  type="button"
                  onClick={() => setPricingTierOverride("RAKAN_NIAGA")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    pricingTierOverride === "RAKAN_NIAGA"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Calon Rakan Niaga
                </button>
              </div>
            )}
          </div>

          {/* Pilihan Pengangkutan */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-900">
                {isBm ? "Pilihan & Caj Pengangkutan" : "Transport Selection & Fee"}
              </label>
              <span className="text-xs font-extrabold text-emerald-700">
                {isBm ? "Caj Pengangkutan: " : "Transport Fee: "}
                {formatRm(activeTransport.feeRm)}
              </span>
            </div>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {TRANSPORT_OPTIONS.map((tr) => {
                const active = tr.id === selectedTransportId;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setSelectedTransportId(tr.id)}
                    className={`rounded-xl border p-3 text-left text-xs ${
                      active
                        ? "border-sky-600 bg-sky-600 font-extrabold text-white"
                        : "border-slate-200 bg-white font-semibold text-slate-800"
                    }`}
                  >
                    <div>{isBm ? tr.labelBm : tr.labelEn}</div>
                    <div className="mt-1 opacity-85">{formatRm(tr.feeRm)}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Borang Tambah Pakej Baharu (Admin / Superadmin) */}
          {isStaff && (
            <form
              onSubmit={handleAddNewPackage}
              className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/50 p-4"
            >
              <div className="text-xs font-extrabold text-slate-900">
                {isBm
                  ? "Tambah Pakej Baharu (Admin / Superadmin)"
                  : "Add New Package (Admin / Superadmin)"}
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Kod / Label" : "Code / Label"}
                  </label>
                  <input
                    type="text"
                    value={newPkgCode}
                    onChange={(e) => setNewPkgCode(e.target.value)}
                    placeholder="cth: LESEN D"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Nama Pakej" : "Package Name"}
                  </label>
                  <input
                    type="text"
                    value={newPkgTitle}
                    onChange={(e) => setNewPkgTitle(e.target.value)}
                    placeholder={isBm ? "cth: Pakej Lesen Memandu D" : "e.g. Class D License Package"}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Kategori Lesen" : "License Category"}
                  </label>
                  <input
                    type="text"
                    value={newPkgCategory}
                    onChange={(e) => setNewPkgCategory(e.target.value)}
                    placeholder="cth: D / DA / B2"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Harga Calon PLMR (RM)" : "PLMR Price (RM)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newPkgPlmrPrice}
                    onChange={(e) => setNewPkgPlmrPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Harga Rakan Niaga (RM)" : "Partner Price (RM)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newPkgPartnerPrice}
                    onChange={(e) => setNewPkgPartnerPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Jenis Latihan Lalai" : "Default Kind"}
                  </label>
                  <select
                    value={newPkgKind}
                    onChange={(e) => setNewPkgKind(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="CIRCUIT">CIRCUIT</option>
                    <option value="ROAD">ROAD</option>
                    <option value="KPP02">KPP02</option>
                    <option value="KPP03">KPP03</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Catatan Ringkas" : "Short Notes"}
                  </label>
                  <input
                    type="text"
                    value={newPkgDesc}
                    onChange={(e) => setNewPkgDesc(e.target.value)}
                    placeholder={isBm ? "Pilihan / syarat pakej" : "Package notes"}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white"
              >
                {isBm ? "+ Tambah Pakej ke Katalog" : "+ Add Package to Catalog"}
              </button>
            </form>
          )}

          {/* Senarai Kad Pakej */}
          <div className="grid gap-4 md:grid-cols-2">
            {packages.map((pkg) => {
              const isChosen = selectedPackageId === pkg.id;
              const isEditingThis = editingPackageId === pkg.id && isStaff;
              const basePrice = getPackageBasePriceForActiveTier(pkg);
              const totalWithTransport = getPackageTotalWithTransport(pkg);

              return (
                <div
                  key={pkg.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 ${
                    isChosen ? "border-sky-500 bg-sky-50/40" : "border-slate-200 bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-white">
                        {pkg.code}
                      </span>
                      <span className="text-xs font-bold text-slate-500">{pkg.categoryLabel}</span>
                    </div>

                    <h3 className="mt-3 text-sm font-extrabold text-slate-900">
                      {isBm ? pkg.titleBm : pkg.titleEn}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {isBm ? pkg.descBm : pkg.descEn}
                    </p>

                    {isStaff ? (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                        <div
                          className={`rounded-lg p-2 ${
                            !effectiveIsPartner ? "bg-indigo-100 ring-1 ring-indigo-400" : "bg-white"
                          }`}
                        >
                          <div className="font-bold text-slate-600">
                            {isBm ? "Harga Calon PLMR" : "PLMR Candidate"}
                          </div>
                          <div className="mt-0.5 text-sm font-extrabold text-indigo-700">
                            {formatRm(pkg.plmrPriceRm)}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg p-2 ${
                            effectiveIsPartner
                              ? "bg-emerald-100 ring-1 ring-emerald-400"
                              : "bg-white"
                          }`}
                        >
                          <div className="font-bold text-slate-600">
                            {isBm ? "Harga Calon Rakan Niaga" : "Business Partner"}
                          </div>
                          <div className="mt-0.5 text-sm font-extrabold text-emerald-700">
                            {formatRm(pkg.partnerPriceRm)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                        <div className="font-bold text-slate-600">
                          {isBm
                            ? effectiveIsPartner
                              ? "Harga Calon Rakan Niaga"
                              : "Harga Calon PLMR"
                            : effectiveIsPartner
                            ? "Business Partner Candidate Price"
                            : "PLMR Candidate Price"}
                        </div>
                        <div
                          className={`mt-0.5 text-sm font-extrabold ${
                            effectiveIsPartner ? "text-emerald-700" : "text-indigo-700"
                          }`}
                        >
                          {formatRm(basePrice)}
                        </div>
                      </div>
                    )}

                    {isEditingThis && (
                      <div className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                        <div className="text-xs font-extrabold text-amber-950">
                          {isBm
                            ? "Edit Harga Pakej (Admin / Superadmin)"
                            : "Edit Package Prices (Admin / Superadmin)"}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-bold text-slate-700">
                              {isBm ? "Calon PLMR (RM)" : "PLMR (RM)"}
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              value={editPlmrPrice}
                              onChange={(e) => setEditPlmrPrice(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700">
                              {isBm ? "Rakan Niaga (RM)" : "Partner (RM)"}
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              value={editPartnerPrice}
                              onChange={(e) => setEditPartnerPrice(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                            />
                          </div>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSavePackagePrices(pkg.id)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white"
                          >
                            {isBm ? "Simpan Harga" : "Save Prices"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPackageId(null)}
                            className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-extrabold text-slate-700"
                          >
                            {isBm ? "Batal" : "Cancel"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="text-xs text-slate-800">
                      <div className="font-bold">
                        {activeTierLabel}: {formatRm(basePrice)}
                        {activeTransport.feeRm > 0
                          ? ` + ${formatRm(activeTransport.feeRm)} (Pengangkutan)`
                          : ""}
                      </div>
                      <div className="text-sm font-extrabold text-emerald-700">
                        {isBm ? "Jumlah: " : "Total: "}
                        {formatRm(totalWithTransport)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isStaff && !isEditingThis && (
                        <button
                          type="button"
                          onClick={() => startEditingPackage(pkg)}
                          className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900"
                        >
                          {isBm ? "Edit Harga" : "Edit Price"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectPackageForBooking(pkg)}
                        className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white"
                      >
                        {isBm ? "Pilih & Tempah" : "Select & Book"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeSubTab === "BOOK" && (
        <div className="space-y-5">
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
                  {isBm ? "1. Tarikh Kelas" : "1. Class Date"}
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
                    <option value="DATE">{isBm ? "Ikut Tarikh" : "By Date"}</option>
                    <option value="WEEK">{isBm ? "Minggu" : "Week"}</option>
                    <option value="MONTH">{isBm ? "Bulan" : "Month"}</option>
                    <option value="YEAR">{isBm ? "Tahun" : "Year"}</option>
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
                  <option value="">{isBm ? "Semua Pengajar" : "All Instructors"}</option>
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.display_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isInstructorView && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <div>
                  <span className="font-bold">{isBm ? "Julat: " : "Range: "}</span>
                  <span className="font-extrabold text-indigo-700">{periodLabelText}</span>
                </div>
                <span className="font-semibold text-slate-600">
                  {isBm
                    ? `Jumlah Tempahan: ${filteredBookings.length}`
                    : `Bookings: ${filteredBookings.length}`}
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
                    ? `Kategori aktif: ${activeTierLabel} • Pengangkutan: ${activeTransport.labelBm}`
                    : `Active tier: ${activeTierLabel} • Transport: ${activeTransport.labelEn}`}
                </div>
              </div>
            )}
          </div>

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
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                            ★ {Number(inst.rating_avg).toFixed(1)} / 5.0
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
                              className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                            >
                              <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-slate-800">
                                <span>Tarikh: {dayStr}</span>
                                <span className="text-xs font-bold text-slate-500">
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
                      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="text-xs font-extrabold text-slate-800">
                          {isBm
                            ? `Ringkasan Jadual ${periodLabelText}`
                            : `Schedule Summary (${periodLabelText})`}
                        </div>
                        {instPeriodBookings.length === 0 ? (
                          <p className="mt-2 text-xs text-slate-500">
                            {isBm
                              ? `Tiada tempahan calon direkodkan dalam julat ${periodLabelText}. Pilih "Ikut Tarikh" pada dropdown untuk melihat slot bagi tarikh tertentu.`
                              : `No candidate bookings recorded in ${periodLabelText}. Select "By Date" to inspect a specific date.`}
                          </p>
                        ) : (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {instPeriodBookings.map((b) => (
                              <span
                                key={b.id}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-950"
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

          {!isInstructorView && selectedSlotStart && selectedInstructorId && (
            <form
              onSubmit={handleConfirmBooking}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4"
            >
              <div className="text-xs text-indigo-950">
                <span className="font-bold">{isBm ? "Slot Terpilih: " : "Selected: "}</span>
                <span className="font-extrabold">
                  {instructorNameMap.get(selectedInstructorId) || ""} • {selectedDate} •{" "}
                  {selectedSlotStart} ({durationHours}j)
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-extrabold text-white"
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

      {activeSubTab === "LIST" && (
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
                        {(b.instructor_id && instructorNameMap.get(b.instructor_id)) ||
                          (b.instructor_id ? b.instructor_id.slice(0, 8) : "-")}
                      </td>
                      <td className="py-2 pr-3">{b.booking_kind}</td>
                      <td className="py-2 pr-3">
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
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
      )}

      {activeSubTab === "PAYMENT" && (
        <div className="space-y-5">
          <PaymentGatePanel
            lang={lang}
            role={role}
            candidateCategory={candidateCategory}
            enrollmentId={enrollmentId}
            candidateId={candidateId}
            externalAddOns={externalAddOns}
          />

          <div className="grid gap-5 md:grid-cols-2">
            <form
              onSubmit={handleIssueReceipt}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                {isBm
                  ? `Rekod Bayaran & Jana Resit (${activeTierLabel})`
                  : `Payment & Receipt Generator (${activeTierLabel})`}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Jumlah (RM)" : "Amount (RM)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Kaedah" : "Method"}
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="QR / FPX">QR / FPX</option>
                    <option value="TUNAI / CASH">Tunai / Cash</option>
                    <option value="BANK TRANSFER">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Catatan Resit" : "Receipt Notes"}
                </label>
                <input
                  type="text"
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
              >
                {isBm ? "Jana Resit Bayaran" : "Generate Receipt"}
              </button>

              {receipts.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                  {receipts.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950"
                    >
                      <div className="font-extrabold">
                        {rec.refNo} • {formatRm(rec.amountRm)} ({rec.method})
                      </div>
                      <div className="text-xs">
                        {rec.dateIso} • {rec.candidateLabel} • {rec.notes}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <form
              onSubmit={handleAddPenalty}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                {isBm ? "Sekatan Tempahan & Caj Penalti" : "Booking Hold & Penalty Fee"}
              </h3>

              {isStaff && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="text-xs font-bold text-slate-800">
                    {isBm ? "Sekat Tempahan Calon" : "Hold Candidate Booking"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsRestricted((prev) => !prev)}
                    className={`rounded-lg px-3 py-1 text-xs font-extrabold ${
                      isRestricted ? "bg-rose-600 text-white" : "bg-slate-200 text-slate-800"
                    }`}
                  >
                    {isRestricted
                      ? isBm
                        ? "Disekat (Aktif)"
                        : "Restricted"
                      : isBm
                      ? "Tidak Disekat"
                      : "Unrestricted"}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Sebab Sekatan" : "Restriction Reason"}
                </label>
                <input
                  type="text"
                  disabled={!isStaff}
                  value={restrictionReason}
                  onChange={(e) => setRestrictionReason(e.target.value)}
                  placeholder={isBm ? "cth: Baki yuran belum jelas" : "e.g. Pending fee balance"}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Caj Penalti (RM)" : "Penalty Fee (RM)"}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={penaltyAmount}
                    onChange={(e) => setPenaltyAmount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Catatan Penalti" : "Penalty Note"}
                  </label>
                  <input
                    type="text"
                    value={penaltyNote}
                    onChange={(e) => setPenaltyNote(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white"
              >
                {isBm ? "Tambah Caj Penalti / Sekatan" : "Add Penalty / Hold Fee"}
              </button>
            </form>
          </div>
        </div>
      )}

      {activeSubTab === "FEEDBACK" && (
        <div className="grid gap-5 md:grid-cols-2">
          <form
            onSubmit={handleSubmitComplaint}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              {isBm ? "Ruang Aduan" : "Complaints Space"}
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {isBm ? "Tajuk Aduan" : "Complaint Title"}
              </label>
              <input
                type="text"
                value={complaintTitle}
                onChange={(e) => setComplaintTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {isBm ? "Butiran Aduan" : "Complaint Details"}
              </label>
              <textarea
                rows={3}
                value={complaintDetails}
                onChange={(e) => setComplaintDetails(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              {isBm ? "Hantar Aduan" : "Submit Complaint"}
            </button>
          </form>

          <form
            onSubmit={handleSubmitReview}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              {isBm ? "Review / Penilaian Pengajar" : "Instructor Review & Rating"}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Pengajar" : "Instructor"}
                </label>
                <select
                  value={reviewInstructorId}
                  onChange={(e) => setReviewInstructorId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.display_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Bintang (1–5)" : "Stars (1–5)"}
                </label>
                <select
                  value={reviewStars}
                  onChange={(e) => setReviewStars(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value={5}>★★★★★ (5)</option>
                  <option value={4}>★★★★☆ (4)</option>
                  <option value={3}>★★★☆☆ (3)</option>
                  <option value={2}>★★☆☆☆ (2)</option>
                  <option value={1}>★☆☆☆☆ (1)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {isBm ? "Ulasan / Review" : "Review Comment"}
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              {isBm ? "Hantar Review" : "Submit Review"}
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              {isBm ? "Notifikasi / Hubungi WhatsApp" : "WhatsApp Contact & Notification"}
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "No. Telefon WhatsApp" : "WhatsApp Number"}
                </label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Mesej WhatsApp" : "WhatsApp Message"}
                </label>
                <input
                  type="text"
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <a
              href={buildWhatsAppHref()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white"
            >
              {isBm ? "Buka WhatsApp" : "Open WhatsApp"}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}