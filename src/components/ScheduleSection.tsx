"use client";

import React, { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  PaymentAddOnItem,
  PaymentGatePanel,
  ReceiptRecord,
  SelectedCatalogPackage,
} from "@/components/PaymentGatePanel";
import {
  AdminScheduleBlock,
  AdminScheduleWhatsAppPanel,
} from "@/components/AdminScheduleWhatsAppPanel";
import {
  CatalogItem,
  CatalogSection,
  INITIAL_CATALOG_ITEMS,
} from "@/components/CatalogSection";
import {
  ALLOWED_DURATIONS,
  AllowedDuration,
  BookingRow,
  CandidateCategory,
  CandidateComplaintItem,
  CandidateReviewItem,
  DAY_SLOTS,
  EnrollmentOption,
  getMondayOfDate,
  getSundayOfDate,
  Instructor,
  Lang,
  pad2,
  parseStartHour,
  PeriodMode,
  PLMR_BANK_INFO,
  RoleType,
  sanitizeDuration,
  sortByRatingThenName,
  SubSection,
} from "@/lib/plmr4u-types";

type ActiveSubView = SubSection | "ADMIN_WA" | "CATALOG" | "FEEDBACK_PLMR";

interface ScheduleSectionProps {
  lang: Lang;
  role: RoleType;
  candidateCategory?: CandidateCategory;
  mode: "BOOKING" | "INSTRUCTOR_VIEW";
  instructors: Instructor[];
  enrollments: EnrollmentOption[];
  bookings: BookingRow[];
  loading: boolean;
  loggedInInstructorId: string | null;
  enrollmentId: string;
  setEnrollmentId: (v: string) => void;
  candidateId: string;
  setCandidateId: (v: string) => void;
  onBookingCreated: () => Promise<void>;
  onUpdateInstructorRating?: (instructorId: string, starsGiven: number) => void;
  onAddReviewToSuperadmin?: (item: Omit<CandidateReviewItem, "id" | "createdAt">) => void;
  onAddComplaintToSuperadmin?: (item: Omit<CandidateComplaintItem, "id" | "createdAt">) => void;
  externalAddOns?: PaymentAddOnItem[];
  onAddPenaltyAddOn?: (item: PaymentAddOnItem) => void;
  receipts?: ReceiptRecord[];
  onUploadReceipt?: (item: Omit<ReceiptRecord, "id" | "uploadedAt" | "status">) => void;
  onVerifyReceipt?: (id: string, nextStatus: "APPROVED" | "REJECTED") => void;
  adminBlocks?: AdminScheduleBlock[];
  onAddBlock?: (item: Omit<AdminScheduleBlock, "id">) => void;
  onRemoveBlock?: (id: string) => void;
  transportPhone?: string;
  onChangeTransportPhone?: (phone: string) => void;
  catalogItems?: CatalogItem[];
  onAddCatalogItem?: (item: Omit<CatalogItem, "id">) => void;
  onUpdateCatalogPrice?: (id: string, nextPriceRm: number, nextPartnerPriceRm?: number) => void;
}

const RM_PER_HOUR_ALLOWANCE = 100;

function formatSlotHourLabel(hour: number): string {
  const nextHour = hour + 1;
  const to12h = (h: number) => {
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${suffix}`;
  };
  return `${pad2(hour)}:00–${pad2(nextHour)}:00\n${to12h(hour)}–${to12h(nextHour)}`;
}

function calcDaysBefore(todayStr: string, targetDateStr: string): number {
  const today = new Date(`${todayStr}T00:00:00`);
  const target = new Date(`${targetDateStr}T00:00:00`);
  if (Number.isNaN(today.getTime()) || Number.isNaN(target.getTime())) return 0;
  return Math.floor((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function ScheduleSection({
  lang,
  role,
  candidateCategory = "STANDARD",
  mode,
  instructors,
  enrollments,
  bookings,
  loading,
  loggedInInstructorId,
  enrollmentId,
  setEnrollmentId,
  candidateId,
  setCandidateId,
  onBookingCreated,
  onUpdateInstructorRating,
  onAddReviewToSuperadmin,
  onAddComplaintToSuperadmin,
  externalAddOns = [],
  onAddPenaltyAddOn,
  receipts = [],
  onUploadReceipt,
  onVerifyReceipt,
  adminBlocks = [],
  onAddBlock,
  onRemoveBlock,
  transportPhone = PLMR_BANK_INFO.transportDriverPhone,
  onChangeTransportPhone,
  catalogItems,
  onAddCatalogItem,
  onUpdateCatalogPrice,
}: ScheduleSectionProps) {
  const isBm = lang === "BM";
  const canManageAdminWa = role === "ADMIN1" || role === "SUPERADMIN";
  const isPlmrCandidate = role === "CANDIDATE" && candidateCategory === "STANDARD";
  const isPartnerCandidate = role === "CANDIDATE" && candidateCategory === "PARTNER";

  const [subSection, setSubSection] = useState<ActiveSubView>("BOOK_SLOT");
  const [selectedCatalogPackage, setSelectedCatalogPackage] =
    useState<SelectedCatalogPackage | null>(null);
  const [localBlocks, setLocalBlocks] = useState<AdminScheduleBlock[]>([]);
  const [localTransportPhone, setLocalTransportPhone] = useState<string>(transportPhone);
  const [localCatalog, setLocalCatalog] = useState<CatalogItem[]>(INITIAL_CATALOG_ITEMS);
  const [localAddOns, setLocalAddOns] = useState<PaymentAddOnItem[]>([]);

  // Pembatalan kelas di Jadual Saya (Calon PLMR)
  const [referenceToday, setReferenceToday] = useState("2026-11-28");
  const [activeCancelBookingId, setActiveCancelBookingId] = useState<string | null>(null);
  const [lateCancelReasonMode, setLateCancelReasonMode] = useState<"MC" | "NO_MC">("MC");
  const [mcFileName, setMcFileName] = useState("mc-doktor-plmr.pdf");
  const [mcApprovalStatus, setMcApprovalStatus] = useState<"NONE" | "PENDING_ADMIN" | "APPROVED">(
    "NONE"
  );
  const [agreePenalty99, setAgreePenalty99] = useState(false);
  const [cancelledBookingIds, setCancelledBookingIds] = useState<string[]>([]);
  const [cancelNoticeMsg, setCancelNoticeMsg] = useState<string | null>(null);

  // Aduan & Review Cikgu (5 Bintang) khusus Calon PLMR
  const [complaintText, setComplaintText] = useState("");
  const [complaintSentMsg, setComplaintSentMsg] = useState<string | null>(null);

  const [reviewInstructorId, setReviewInstructorId] = useState(instructors[0]?.id ?? "");
  const [reviewStars, setReviewStars] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState("");
  const [localRatings, setLocalRatings] = useState<Record<string, { sum: number; count: number }>>(
    {}
  );
  const [reviewSubmittedMsg, setReviewSubmittedMsg] = useState<string | null>(null);

  const activeSubSection: ActiveSubView =
    subSection === "ADMIN_WA" && !canManageAdminWa ? "BOOK_SLOT" : subSection;

  const effectiveBlocks = adminBlocks.length > 0 || onAddBlock ? adminBlocks : localBlocks;
  const effectiveTransportPhone = onChangeTransportPhone ? transportPhone : localTransportPhone;
  const effectiveCatalog = catalogItems && catalogItems.length > 0 ? catalogItems : localCatalog;
  const effectiveAddOns = [...externalAddOns, ...localAddOns];

  function getDisplayedRatingText(inst: Instructor): string {
    const override = localRatings[inst.id];
    if (override && override.count > 0) {
      const avg = override.sum / override.count;
      return `★ ${avg.toFixed(1)} / 5.0 (${override.count} ulasan)`;
    }
    const baseRating = Number(inst.rating_avg);
    if (Number.isFinite(baseRating) && baseRating > 0) {
      return `★ ${baseRating.toFixed(1)} / 5.0`;
    }
    return "★ 0.0 / 5.0";
  }

  function getSortedRatingValue(inst: Instructor): number {
    const override = localRatings[inst.id];
    if (override && override.count > 0) {
      return override.sum / override.count;
    }
    return Number(inst.rating_avg ?? 0) || 0;
  }

  function handleSubmitInstructorReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewSubmittedMsg(null);
    const targetId = reviewInstructorId || instructors[0]?.id;
    if (!targetId) return;

    const targetInst = instructors.find((x) => x.id === targetId);
    const prevBaseAvg = Number(targetInst?.rating_avg ?? 0) || 0;
    const prevBaseCount = Number(targetInst?.rating_count ?? 1) || 1;

    setLocalRatings((prev) => {
      const existing = prev[targetId];
      const currentSum = existing ? existing.sum : prevBaseAvg * prevBaseCount;
      const currentCount = existing ? existing.count : prevBaseAvg > 0 ? prevBaseCount : 0;
      const nextSum = currentSum + reviewStars;
      const nextCount = currentCount + 1;
      const nextAvg = nextSum / nextCount;

      setReviewSubmittedMsg(
        isBm
          ? `Terima kasih! ${
              targetInst?.display_name ?? "Pengajar"
            } kini berkedudukan ★ ${nextAvg.toFixed(1)} / 5.0 (${nextCount} penilaian) dan ulasan dihantar ke Superadmin.`
          : `Thank you! ${
              targetInst?.display_name ?? "Instructor"
            } is now rated ★ ${nextAvg.toFixed(1)} / 5.0 (${nextCount} ratings) and review sent to Superadmin.`
      );

      return {
        ...prev,
        [targetId]: { sum: nextSum, count: nextCount },
      };
    });

    if (onUpdateInstructorRating) {
      onUpdateInstructorRating(targetId, reviewStars);
    }

    if (onAddReviewToSuperadmin) {
      onAddReviewToSuperadmin({
        candidateId: candidateId.trim() || "CALON-PLMR",
        instructorId: targetId,
        instructorName: targetInst?.display_name ?? "PENGAJAR",
        stars: reviewStars,
        comment:
          reviewComment.trim() ||
          (isBm ? `Penilaian ${reviewStars} bintang daripada calon.` : `${reviewStars}-star rating from candidate.`),
      });
    }

    setReviewComment("");
  }

  function handleSubmitCandidateComplaint(e: React.FormEvent) {
    e.preventDefault();
    setComplaintSentMsg(null);
    if (!complaintText.trim()) return;

    if (onAddComplaintToSuperadmin) {
      onAddComplaintToSuperadmin({
        candidateId: candidateId.trim() || "CALON-PLMR",
        message: complaintText.trim(),
      });
    }
    setComplaintText("");
    setComplaintSentMsg(
      isBm
        ? "Aduan anda telah dihantar terus ke panel Superadmin."
        : "Your complaint has been sent directly to the Superadmin panel."
    );
  }

  function handleAddCatalogInternal(item: Omit<CatalogItem, "id">) {
    if (onAddCatalogItem) {
      onAddCatalogItem(item);
      return;
    }
    setLocalCatalog((prev) => [
      { ...item, id: `CAT-${String(prev.length + 1).padStart(3, "0")}` },
      ...prev,
    ]);
  }

  function handleUpdatePriceInternal(
    id: string,
    nextPriceRm: number,
    nextPartnerPriceRm?: number
  ) {
    if (onUpdateCatalogPrice) {
      onUpdateCatalogPrice(id, nextPriceRm, nextPartnerPriceRm);
      return;
    }
    setLocalCatalog((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, priceRm: nextPriceRm, partnerPriceRm: nextPartnerPriceRm }
          : c
      )
    );
  }

  function handleTransportPhoneUpdate(nextPhone: string) {
    if (onChangeTransportPhone) {
      onChangeTransportPhone(nextPhone);
    } else {
      setLocalTransportPhone(nextPhone);
    }
  }

  function handleAddBlockInternal(item: Omit<AdminScheduleBlock, "id">) {
    if (onAddBlock) {
      onAddBlock(item);
      return;
    }
    setLocalBlocks((prev) => [
      { ...item, id: `BLK-${String(prev.length + 1).padStart(3, "0")}` },
      ...prev,
    ]);
  }

  function handleRemoveBlockInternal(id: string) {
    if (onRemoveBlock) {
      onRemoveBlock(id);
      return;
    }
    setLocalBlocks((prev) => prev.filter((b) => b.id !== id));
  }

  function pushPenaltyAddOn(label: string, amountRm: number) {
    const newItem: PaymentAddOnItem = {
      id: `PEN-${Date.now().toString().slice(-4)}`,
      label,
      amountRm,
    };
    if (onAddPenaltyAddOn) {
      onAddPenaltyAddOn(newItem);
    } else {
      setLocalAddOns((prev) => [newItem, ...prev]);
    }
  }

  async function finalizeBookingCancellation(booking: BookingRow, infoMessage: string) {
    setCancelledBookingIds((prev) => [...prev, booking.id]);
    await supabase.from("bookings").delete().eq("id", booking.id);
    setCancelNoticeMsg(infoMessage);
    setActiveCancelBookingId(null);
    setMcApprovalStatus("NONE");
    setAgreePenalty99(false);
    await onBookingCreated();
  }

  async function handleCancelBookingAction(booking: BookingRow) {
    setCancelNoticeMsg(null);
    const daysLeft = calcDaysBefore(referenceToday, booking.booking_date);

    if (daysLeft >= PLMR_BANK_INFO.cancelNoticeMinDays) {
      await finalizeBookingCancellation(
        booking,
        isBm
          ? `Tempahan ${booking.booking_date} (${daysLeft} hari awal) berjaya di-Auto Cancel di jadual tanpa penalti.`
          : `Booking on ${booking.booking_date} (${daysLeft} days ahead) Auto Cancelled on schedule with no penalty.`
      );
      return;
    }

    if (lateCancelReasonMode === "MC") {
      if (!mcFileName.trim()) {
        setCancelNoticeMsg(
          isBm
            ? "Sila masukkan nama fail MC / Surat Khas sebelum menghantar."
            : "Please enter MC / Special Letter file name first."
        );
        return;
      }
      setMcApprovalStatus("PENDING_ADMIN");
      setCancelNoticeMsg(
        isBm
          ? `MC / Surat Khas (${mcFileName}) dihantar untuk tempahan ${booking.booking_date}. Menunggu pengesahan Admin/Superadmin sebelum Auto Cancel.`
          : `MC / Special Letter (${mcFileName}) submitted for ${booking.booking_date}. Awaiting Admin/Superadmin approval before Auto Cancel.`
      );
      return;
    }

    if (!agreePenalty99) {
      setCancelNoticeMsg(
        isBm
          ? `Sila tanda kotak persetujuan Denda RM${PLMR_BANK_INFO.lateCancelPenaltyRm} terlebih dahulu.`
          : `Please check the RM${PLMR_BANK_INFO.lateCancelPenaltyRm} penalty agreement box first.`
      );
      return;
    }

    pushPenaltyAddOn(
      isBm
        ? `Denda Pembatalan Lewat (${booking.booking_date} - Bukan MC)`
        : `Late Cancellation Penalty (${booking.booking_date} - No MC)`,
      PLMR_BANK_INFO.lateCancelPenaltyRm
    );

    await finalizeBookingCancellation(
      booking,
      isBm
        ? `Tempahan ${booking.booking_date} dibatalkan dan Denda RM${PLMR_BANK_INFO.lateCancelPenaltyRm} telah di-auto add-on ke bahagian Pembayaran.`
        : `Booking on ${booking.booking_date} cancelled and RM${PLMR_BANK_INFO.lateCancelPenaltyRm} penalty auto added to Payment.`
    );
  }

  async function handleConfirmMcAndAutoCancel(booking: BookingRow) {
    setMcApprovalStatus("APPROVED");
    await finalizeBookingCancellation(
      booking,
      isBm
        ? `MC / Surat Khas (${mcFileName}) disahkan! Jadual ${booking.booking_date} kini di-Auto Cancel.`
        : `MC / Special Letter (${mcFileName}) approved! Schedule on ${booking.booking_date} is now Auto Cancelled.`
    );
  }

  const [classDate, setClassDate] = useState("2026-11-28");
  const [bookingKind, setBookingKind] = useState("D");
  const [phaseType, setPhaseType] = useState<"KPP02" | "KPP03" | "QTI" | "JPJ">("KPP02");
  const [lpdDate, setLpdDate] = useState("2026-09-01");
  const [isTopUpHours, setIsTopUpHours] = useState(false);
  const [durationHours, setDurationHours] = useState<AllowedDuration>(2);
  const [genderFilter, setGenderFilter] = useState<"ALL" | "FEMALE" | "MALE">("ALL");
  const [isTransportBooking, setIsTransportBooking] = useState<boolean>(true);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState(enrollments[0]?.id ?? "");
  const [submittingSlotKey, setSubmittingSlotKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [selectedScheduleInstructor, setSelectedScheduleInstructor] = useState<string>(
    role === "INSTRUCTOR" && loggedInInstructorId ? loggedInInstructorId : "ALL"
  );
  const [periodMode, setPeriodMode] = useState<PeriodMode>("DAY");
  const [filterDate, setFilterDate] = useState<string>("2026-11-28");
  const [filterMonth, setFilterMonth] = useState<string>("2026-11");
  const [filterYear, setFilterYear] = useState<string>("2026");

  const instructorMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of instructors) m.set(i.id, i.display_name);
    return m;
  }, [instructors]);

  const activeBookings = useMemo(
    () => bookings.filter((b) => !cancelledBookingIds.includes(b.id)),
    [bookings, cancelledBookingIds]
  );

  const plmrApprovedPaidRm = useMemo(() => {
    return receipts
      .filter((r) => r.status === "APPROVED")
      .reduce((sum, r) => sum + Number(r.amountRm || 0), 0);
  }, [receipts]);

  const plmrMaxAllowedHours = useMemo(() => {
    return Math.min(4, Math.floor(plmrApprovedPaidRm / RM_PER_HOUR_ALLOWANCE));
  }, [plmrApprovedPaidRm]);

  function getPlmrBookingRestrictionError(requestedHours: number): string | null {
    if (!isPlmrCandidate) return null;

    const isMotor = bookingKind === "B2" || bookingKind === "BFULL";
    const minDepositRm = isMotor ? 300 : 500;

    if (plmrApprovedPaidRm < minDepositRm) {
      return isBm
        ? `Sekatan Calon PLMR: Bayaran disahkan semasa RM ${plmrApprovedPaidRm.toFixed(
            2
          )}. Deposit minimum diperlukan: RM ${minDepositRm} (${
            isMotor ? "Motor" : "Kereta D/DA"
          }) sebelum tempahan kelas dibuka.`
        : `Calon PLMR restriction: Approved payment is RM ${plmrApprovedPaidRm.toFixed(
            2
          )}. Minimum deposit required: RM ${minDepositRm} before booking.`;
    }

    if (isTopUpHours && requestedHours < 2) {
      return isBm
        ? "Sekatan Calon PLMR: Untuk Tambah Jam, tempahan minimum 2 jam ke atas (1 jam tidak dibenarkan)."
        : "Calon PLMR restriction: Top-up hours require minimum 2 hours (1 hour is not allowed).";
    }

    if (phaseType === "KPP03" && isMotor && plmrApprovedPaidRm < 400) {
      return isBm
        ? "Sekatan Calon PLMR: Untuk tempahan KPP03 Motor, sekurang-kurangnya RM 100 tambahan (jumlah RM 400) perlu disahkan."
        : "Calon PLMR restriction: Motor KPP03 requires at least RM 100 additional payment (RM 400 total).";
    }

    if (phaseType === "QTI") {
      if (isMotor && plmrApprovedPaidRm < 490) {
        return isBm
          ? "Sekatan Calon PLMR: Untuk tempahan QTI Motor, bayaran RM 90 tambahan (jumlah RM 490) perlu disahkan."
          : "Calon PLMR restriction: Motor QTI requires RM 90 additional payment (RM 490 total).";
      }
      if (!isMotor && plmrApprovedPaidRm < 930) {
        return isBm
          ? "Sekatan Calon PLMR: Untuk tempahan QTI Kereta, bayaran fasa/ansuran perlu diselesaikan dan disahkan dahulu."
          : "Calon PLMR restriction: Car QTI requires phase/installment payments to be cleared and approved first.";
      }
    }

    if (phaseType === "JPJ") {
      const startLpd = new Date(`${lpdDate}T00:00:00`);
      const targetClass = new Date(`${classDate}T00:00:00`);
      const diffDays = Math.floor(
        (targetClass.getTime() - startLpd.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffDays < PLMR_BANK_INFO.minLpdMaturityDays) {
        return isBm
          ? `Sekatan Calon PLMR: Tempahan JPJ hanya dibenarkan selepas Lesen L matang sekurang-kurangnya ${PLMR_BANK_INFO.minLpdMaturityDays} hari dari tarikh awal Lesen L (semasa: ${Math.max(
              0,
              diffDays
            )} hari).`
          : `Calon PLMR restriction: JPJ booking requires Lesen L maturity of at least ${PLMR_BANK_INFO.minLpdMaturityDays} days from initial L licence date.`;
      }
    }

    if (requestedHours > plmrMaxAllowedHours) {
      return isBm
        ? `Sekatan Calon PLMR: Bayaran disahkan (RM ${plmrApprovedPaidRm.toFixed(
            2
          )}) membuka maksimum ${plmrMaxAllowedHours} jam (anda memilih ${requestedHours} jam).`
        : `Calon PLMR restriction: Approved payment (RM ${plmrApprovedPaidRm.toFixed(
            2
          )}) unlocks max ${plmrMaxAllowedHours} hrs (selected: ${requestedHours} hrs).`;
    }

    return null;
  }

  function handleEnrollmentChange(val: string) {
    setSelectedEnrollmentId(val);
    if (val === "MANUAL") return;
    const found = enrollments.find((e) => e.id === val);
    if (found) {
      setEnrollmentId(found.id);
      setCandidateId(found.candidate_id);
    }
  }

  function getVisibleSlotsForInstructor(instructorId: string, dateStr: string) {
    const baseHours = DAY_SLOTS.map((s) => ({ hour: s.hour, label: s.label }));
    const existingHours = new Set(baseHours.map((s) => s.hour));
    const extraOtHours: { hour: number; label: string }[] = [];

    for (const blk of effectiveBlocks) {
      if (blk.reasonType !== "OPEN_OT") continue;
      if (blk.date !== dateStr) continue;
      if (blk.instructorId !== "ALL" && blk.instructorId !== instructorId) continue;
      for (let h = blk.startHour; h < blk.endHour; h += 1) {
        if (!existingHours.has(h) && !extraOtHours.some((x) => x.hour === h)) {
          extraOtHours.push({ hour: h, label: formatSlotHourLabel(h) });
        }
      }
    }

    extraOtHours.sort((a, b) => a.hour - b.hour);
    return [...baseHours, ...extraOtHours];
  }

  function getMotorBookingsCountForHour(
    instructorId: string,
    dateStr: string,
    hour: number
  ): number {
    return activeBookings.filter((b) => {
      if (b.instructor_id !== instructorId || b.booking_date !== dateStr) return false;
      const kindUpper = (b.booking_kind || "").toUpperCase();
      const isMotorBooking = kindUpper.includes("B2") || kindUpper.includes("BFULL");
      if (!isMotorBooking) return false;
      const bStart = parseStartHour(b.start_time);
      const bEnd = bStart + Number(b.duration_hours || 1);
      return hour >= bStart && hour < bEnd;
    }).length;
  }

  function getSlotState(instructor: Instructor, startHour: number, dateStr: string) {
    if (startHour === 13) return "BREAK" as const;
    const endHour = startHour + durationHours;
    const isMotorSelection = bookingKind === "B2" || bookingKind === "BFULL";

    const matchingOtRule = effectiveBlocks.find((blk) => {
      if (blk.reasonType !== "OPEN_OT") return false;
      if (blk.date !== dateStr) return false;
      if (blk.instructorId !== "ALL" && blk.instructorId !== instructor.id) return false;
      return startHour >= blk.startHour && startHour < blk.endHour;
    });

    if (matchingOtRule) {
      if (endHour > matchingOtRule.endHour) return "SHORT_SLOT" as const;
      if (isMotorSelection) {
        const isFull = Array.from({ length: durationHours }, (_, offset) => startHour + offset).some(
          (h) =>
            getMotorBookingsCountForHour(instructor.id, dateStr, h) >=
            PLMR_BANK_INFO.motorMaxCandidatesPerSlot
        );
        if (isFull) return "BOOKED" as const;
        return "FREE_OT" as const;
      }
      const overlappingOt = activeBookings.find((b) => {
        if (b.instructor_id !== instructor.id || b.booking_date !== dateStr) return false;
        const bStart = parseStartHour(b.start_time);
        const bEnd = bStart + Number(b.duration_hours || 1);
        return startHour < bEnd && endHour > bStart;
      });
      if (overlappingOt) {
        return overlappingOt.booking_kind.toUpperCase().includes("TRANSPORT")
          ? ("TRANSPORT" as const)
          : ("BOOKED" as const);
      }
      return "FREE_OT" as const;
    }

    const crossesBreak = startHour < 13 && endHour > 13;
    if (endHour > 17 || crossesBreak) return "SHORT_SLOT" as const;

    const blockedByAdmin = effectiveBlocks.some((blk) => {
      if (blk.reasonType === "OPEN_OT") return false;
      if (blk.date !== dateStr) return false;
      if (blk.instructorId !== "ALL" && blk.instructorId !== instructor.id) return false;
      return startHour < blk.endHour && endHour > blk.startHour;
    });
    if (blockedByAdmin) return "ADMIN_BLOCK" as const;

    if (isMotorSelection) {
      const isFull = Array.from({ length: durationHours }, (_, offset) => startHour + offset).some(
        (h) =>
          getMotorBookingsCountForHour(instructor.id, dateStr, h) >=
          PLMR_BANK_INFO.motorMaxCandidatesPerSlot
      );
      if (isFull) return "BOOKED" as const;
      return "FREE" as const;
    }

    const overlapping = activeBookings.find((b) => {
      if (b.instructor_id !== instructor.id || b.booking_date !== dateStr) return false;
      const bStart = parseStartHour(b.start_time);
      const bEnd = bStart + Number(b.duration_hours || 1);
      return startHour < bEnd && endHour > bStart;
    });

    if (overlapping) {
      return overlapping.booking_kind.toUpperCase().includes("TRANSPORT")
        ? ("TRANSPORT" as const)
        : ("BOOKED" as const);
    }
    return "FREE" as const;
  }

  async function handleBookSlot(instructor: Instructor, startHour: number) {
    setBannerMsg(null);

    const restrictionErr = getPlmrBookingRestrictionError(durationHours);
    if (restrictionErr) {
      setBannerMsg({ type: "err", text: restrictionErr });
      return;
    }

    const currentState = getSlotState(instructor, startHour, classDate);
    if (currentState === "ADMIN_BLOCK") {
      setBannerMsg({
        type: "err",
        text: isBm
          ? "Slot ini telah disekat oleh Admin dan tidak boleh ditempah."
          : "This slot is blocked by Admin and cannot be booked.",
      });
      return;
    }
    if (currentState === "SHORT_SLOT") {
      setBannerMsg({
        type: "err",
        text: isBm
          ? "Durasi melebihi waktu slot yang dibuka. Cuba kurangkan durasi jam."
          : "Duration exceeds open slot hours. Try reducing duration.",
      });
      return;
    }
    if (durationHours < 1 || durationHours > 4) {
      setBannerMsg({
        type: "err",
        text: isBm ? "Durasi hanya dibenarkan 1 hingga 4 jam." : "Duration is allowed 1 to 4 hours.",
      });
      return;
    }

    const effectiveEnrollmentId =
      enrollmentId.trim() ||
      (isPartnerCandidate ? `PARTNER-ENR-${Date.now().toString().slice(-5)}` : "");
    const effectiveCandidateId =
      candidateId.trim() ||
      (isPartnerCandidate ? `PARTNER-CND-${Date.now().toString().slice(-5)}` : "");

    if (!effectiveEnrollmentId || !effectiveCandidateId) {
      setBannerMsg({
        type: "err",
        text: isBm
          ? "Sila isi Enrollment ID dan Candidate ID."
          : "Please fill Enrollment ID and Candidate ID.",
      });
      return;
    }

    const endHour = startHour + durationHours;
    const slotKey = `${instructor.id}-${startHour}`;
    setSubmittingSlotKey(slotKey);

    const kindLabel =
      currentState === "FREE_OT"
        ? `${bookingKind.trim()}_${phaseType}_OT`
        : `${bookingKind.trim()}_${phaseType}`;

    const { error } = await supabase.from("bookings").insert({
      enrollment_id: effectiveEnrollmentId,
      candidate_id: effectiveCandidateId,
      instructor_id: instructor.id,
      booking_kind: isTransportBooking ? `${kindLabel}_TRANSPORT` : kindLabel,
      booking_date: classDate,
      start_time: `${pad2(startHour)}:00:00`,
      end_time: `${pad2(endHour)}:00:00`,
      duration_hours: durationHours,
    });

    setSubmittingSlotKey(null);
    if (error) {
      setBannerMsg({ type: "err", text: error.message });
      return;
    }
    setBannerMsg({ type: "ok", text: isBm ? "Slot berjaya ditempah!" : "Slot booked!" });
    await onBookingCreated();
  }

  const displayedInstructors = useMemo(() => {
    const filtered = instructors.filter((inst) => {
      if (genderFilter === "FEMALE") return Boolean(inst.is_female);
      if (genderFilter === "MALE") return !inst.is_female;
      return true;
    });
    return sortByRatingThenName(filtered).sort((a, b) => {
      const diff = getSortedRatingValue(b) - getSortedRatingValue(a);
      if (diff !== 0) return diff;
      return (a.display_name || "").localeCompare(b.display_name || "", "en", {
        sensitivity: "base",
      });
    });
  }, [instructors, genderFilter, localRatings]);

  const filteredCalendarBookings = useMemo(() => {
    const weekStart = getMondayOfDate(filterDate);
    const weekEnd = getSundayOfDate(filterDate);
    return activeBookings.filter((b) => {
      if (selectedScheduleInstructor !== "ALL" && b.instructor_id !== selectedScheduleInstructor) {
        return false;
      }
      if (periodMode === "DAY") return b.booking_date === filterDate;
      if (periodMode === "WEEK") return b.booking_date >= weekStart && b.booking_date <= weekEnd;
      if (periodMode === "MONTH") return b.booking_date.startsWith(filterMonth);
      if (periodMode === "YEAR") return b.booking_date.startsWith(filterYear);
      return true;
    });
  }, [activeBookings, selectedScheduleInstructor, periodMode, filterDate, filterMonth, filterYear]);

  if (mode === "INSTRUCTOR_VIEW") {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold">{isBm ? "Jadual Pengajar" : "Instructor Schedule"}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Nama Pengajar" : "Instructor Name"}
            </label>
            <select
              value={selectedScheduleInstructor}
              onChange={(e) => setSelectedScheduleInstructor(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {role !== "INSTRUCTOR" && (
                <option value="ALL">{isBm ? "Semua Pengajar" : "All Instructors"}</option>
              )}
              {sortByRatingThenName(instructors)
                .filter((inst) =>
                  role === "INSTRUCTOR" && loggedInInstructorId ? inst.id === loggedInInstructorId : true
                )
                .map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.display_name} ({getDisplayedRatingText(inst)})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              {isBm ? "Tempoh" : "Period"}
            </label>
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as PeriodMode)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="DAY">{isBm ? "Tarikh" : "Day"}</option>
              <option value="WEEK">{isBm ? "Minggu" : "Week"}</option>
              <option value="MONTH">{isBm ? "Bulan" : "Month"}</option>
              <option value="YEAR">{isBm ? "Tahun" : "Year"}</option>
            </select>
          </div>

          {(periodMode === "DAY" || periodMode === "WEEK") && (
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {isBm ? "Tarikh" : "Date"}
              </label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          {periodMode === "MONTH" && (
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {isBm ? "Bulan" : "Month"}
              </label>
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          {periodMode === "YEAR" && (
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {isBm ? "Tahun" : "Year"}
              </label>
              <input
                type="number"
                min="2020"
                max="2035"
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCalendarBookings.map((b) => (
            <div key={b.id} className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <p className="text-xs font-extrabold text-emerald-900">
                {b.instructor_id ? instructorMap.get(b.instructor_id) ?? b.instructor_id : "-"}
              </p>
              <p className="mt-1 text-xs font-semibold">
                {b.booking_date} • {b.start_time} – {b.end_time} ({b.duration_hours}j)
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500">{b.candidate_id}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubSection("BOOK_SLOT")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
            activeSubSection === "BOOK_SLOT"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Tempah Jadual Kelas" : "Book Class Schedule"}
        </button>
        <button
          type="button"
          onClick={() => setSubSection("MY_SCHEDULE")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
            activeSubSection === "MY_SCHEDULE"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Jadual Saya" : "My Schedule"} ({activeBookings.length})
        </button>
        <button
          type="button"
          onClick={() => setSubSection("CATALOG")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
            activeSubSection === "CATALOG"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Katalog & Harga" : "Catalog & Pricing"} ({effectiveCatalog.length})
        </button>
        <button
          type="button"
          onClick={() => setSubSection("PAYMENT")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
            activeSubSection === "PAYMENT"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          {isBm ? "Pembayaran & Resit" : "Payment & Receipt"}
        </button>
        {isPlmrCandidate && (
          <button
            type="button"
            onClick={() => setSubSection("FEEDBACK_PLMR")}
            className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
              activeSubSection === "FEEDBACK_PLMR"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            {isBm ? "Review Cikgu & Aduan" : "Review Teacher & Complaint"}
          </button>
        )}
        {canManageAdminWa && (
          <button
            type="button"
            onClick={() => setSubSection("ADMIN_WA")}
            className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
              activeSubSection === "ADMIN_WA"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            {isBm ? "Sekatan & WhatsApp" : "Blocks & WhatsApp"} ({effectiveBlocks.length})
          </button>
        )}
      </div>

      {isPlmrCandidate && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950">
          {isBm
            ? `Sekatan Calon PLMR: Bayaran disahkan RM ${plmrApprovedPaidRm.toFixed(
                2
              )} • Had jam semasa: ${plmrMaxAllowedHours} jam • Deposit: Motor RM300 / Kereta RM500 / Combo RM800 • Tambah Jam min 2 jam • JPJ min 30 hari Lesen L.`
            : `Calon PLMR Limits: Approved RM ${plmrApprovedPaidRm.toFixed(
                2
              )} • Max hrs: ${plmrMaxAllowedHours} • Top-up min 2 hrs • JPJ min 30 days L licence.`}
        </div>
      )}

      {bannerMsg && (
        <div
          className={`rounded-xl border p-3 text-sm font-medium ${
            bannerMsg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {bannerMsg.text}
        </div>
      )}

      {activeSubSection === "BOOK_SLOT" && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">
                {isBm ? "Pilih Kriteria Kelas & Slot Masa" : "Select Class Criteria"}
              </h2>
              <div className="flex flex-wrap items-center gap-4">
                {isPlmrCandidate && (
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                    <input
                      type="checkbox"
                      checked={isTopUpHours}
                      onChange={(e) => setIsTopUpHours(e.target.checked)}
                    />
                    {isBm ? "Tambah Jam (Min 2 Jam)" : "Top-Up Hours (Min 2 Hrs)"}
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <input
                    type="checkbox"
                    checked={isTransportBooking}
                    onChange={(e) => setIsTransportBooking(e.target.checked)}
                  />
                  Transport
                </label>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "1. Tarikh Kelas" : "1. Class Date"}
                </label>
                <input
                  type="date"
                  value={classDate}
                  onChange={(e) => setClassDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "2. Jenis Kelas" : "2. Class Kind"}
                </label>
                <select
                  value={bookingKind}
                  onChange={(e) => setBookingKind(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                >
                  <option value="D">D</option>
                  <option value="DA">DA</option>
                  <option value="B">B</option>
                  <option value="B2">B2</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "3. Durasi (1–4 Jam)" : "3. Duration (1–4 Hrs)"}
                </label>
                <select
                  value={durationHours}
                  onChange={(e) => setDurationHours(sanitizeDuration(Number(e.target.value)))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {ALLOWED_DURATIONS.map((hr) => (
                    <option key={hr} value={hr}>
                      {hr} {isBm ? "Jam" : hr === 1 ? "Hr" : "Hrs"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "4. Tapis Jurulatih" : "4. Filter Instructor"}
                </label>
                <select
                  value={genderFilter}
                  onChange={(e) => setGenderFilter(e.target.value as "ALL" | "FEMALE" | "MALE")}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ALL">{isBm ? "Semua" : "All"}</option>
                  <option value="FEMALE">{isBm ? "Wanita Sahaja" : "Female Only"}</option>
                  <option value="MALE">{isBm ? "Lelaki Sahaja" : "Male Only"}</option>
                </select>
              </div>
            </div>

            {isPlmrCandidate && (
              <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isBm ? "Fasa Tempahan (Calon PLMR)" : "Booking Phase (Calon PLMR)"}
                  </label>
                  <select
                    value={phaseType}
                    onChange={(e) =>
                      setPhaseType(e.target.value as "KPP02" | "KPP03" | "QTI" | "JPJ")
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="KPP02">KPP02</option>
                    <option value="KPP03">KPP03</option>
                    <option value="QTI">QTI</option>
                    <option value="JPJ">JPJ (Min 30 Hari Lesen L)</option>
                  </select>
                </div>
                {phaseType === "JPJ" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      {isBm ? "Tarikh Awal Lesen L" : "Initial Lesen L Date"}
                    </label>
                    <input
                      type="date"
                      value={lpdDate}
                      onChange={(e) => setLpdDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {!isPartnerCandidate && (
              <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                {enrollments.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600">Enrollment</label>
                    <select
                      value={selectedEnrollmentId || enrollments[0].id}
                      onChange={(e) => handleEnrollmentChange(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      {enrollments.map((enr) => (
                        <option key={enr.id} value={enr.id}>
                          {enr.id.slice(0, 8)}... ({enr.candidate_id.slice(0, 8)}...)
                        </option>
                      ))}
                      <option value="MANUAL">Manual</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Enrollment ID</label>
                  <input
                    type="text"
                    value={enrollmentId}
                    onChange={(e) => setEnrollmentId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Candidate ID</label>
                  <input
                    type="text"
                    value={candidateId}
                    onChange={(e) => setCandidateId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}
          </section>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              ...
            </div>
          ) : (
            <div className="space-y-4">
              {displayedInstructors.map((inst) => {
                const slotsForInst = getVisibleSlotsForInstructor(inst.id, classDate);
                return (
                  <section
                    key={inst.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold">{inst.display_name}</h3>
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                          {getDisplayedRatingText(inst)}
                        </span>
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                          {inst.is_female
                            ? isBm
                              ? "Jurulatih Wanita"
                              : "Female"
                            : isBm
                            ? "Jurulatih Lelaki"
                            : "Male"}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {durationHours} {isBm ? "Jam" : "Hrs"}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9">
                      {slotsForInst.map((slot) => {
                        const st = getSlotState(inst, slot.hour, classDate);
                        const slotKey = `${inst.id}-${slot.hour}`;
                        const isBusy = submittingSlotKey === slotKey;
                        const isMotorKind = bookingKind === "B2" || bookingKind === "BFULL";
                        const motorCount = isMotorKind
                          ? getMotorBookingsCountForHour(inst.id, classDate, slot.hour)
                          : 0;

                        if (st === "FREE" || st === "FREE_OT") {
                          const isOt = st === "FREE_OT";
                          return (
                            <button
                              key={slot.hour}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleBookSlot(inst, slot.hour)}
                              className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center disabled:opacity-50 ${
                                isOt
                                  ? "border-indigo-400 bg-indigo-50/80 hover:bg-indigo-100"
                                  : "border-emerald-400 bg-emerald-50/60 hover:bg-emerald-100"
                              }`}
                            >
                              <span className="text-xs font-bold whitespace-pre-line">
                                {slot.label}
                              </span>
                              <span
                                className={`mt-1 text-[11px] font-bold ${
                                  isOt ? "text-indigo-700" : "text-emerald-700"
                                }`}
                              >
                                {isBusy
                                  ? "..."
                                  : isOt
                                  ? `Slot OT (${durationHours}j)`
                                  : `${isBm ? "Tempah" : "Book"} (${durationHours}j)`}
                              </span>
                              {isMotorKind && (
                                <span className="mt-0.5 text-[10px] font-semibold text-slate-600">
                                  {motorCount}/{PLMR_BANK_INFO.motorMaxCandidatesPerSlot} calon
                                </span>
                              )}
                            </button>
                          );
                        }
                        if (st === "ADMIN_BLOCK") {
                          return (
                            <div
                              key={slot.hour}
                              aria-disabled="true"
                              className="flex cursor-not-allowed flex-col items-center justify-center rounded-xl border border-amber-400 bg-amber-100 px-2 py-3 text-center"
                            >
                              <span className="text-xs font-bold whitespace-pre-line text-amber-950">
                                {slot.label}
                              </span>
                              <span className="mt-1 text-[10px] font-extrabold text-amber-900">
                                {isBm ? "DISEKAT ADMIN" : "ADMIN BLOCKED"}
                              </span>
                            </div>
                          );
                        }
                        if (st === "TRANSPORT") {
                          return (
                            <div
                              key={slot.hour}
                              className="flex flex-col items-center justify-center rounded-xl border border-amber-400 bg-amber-200/80 px-2 py-3 text-center"
                            >
                              <span className="text-xs font-bold whitespace-pre-line text-amber-950">
                                {slot.label}
                              </span>
                              <span className="mt-1 text-[11px] font-semibold text-amber-900">
                                Transport
                              </span>
                            </div>
                          );
                        }
                        if (st === "BREAK") {
                          return (
                            <div
                              key={slot.hour}
                              className="flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-2 py-3 text-center"
                            >
                              <span className="text-xs font-bold whitespace-pre-line text-rose-600">
                                {slot.label}
                              </span>
                              <span className="mt-1 text-[11px] font-semibold text-rose-500">
                                {isBm ? "Rehat" : "Break"}
                              </span>
                            </div>
                          );
                        }
                        if (st === "SHORT_SLOT") {
                          return (
                            <div
                              key={slot.hour}
                              className="flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-white px-2 py-3 text-center opacity-70"
                            >
                              <span className="text-xs font-semibold whitespace-pre-line text-slate-400">
                                {slot.label}
                              </span>
                              <span className="mt-1 text-[11px] text-slate-400">
                                {isBm ? "Tak cukup jam" : "Not enough"}
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={slot.hour}
                            className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-2 py-3 text-center"
                          >
                            <span className="text-xs font-bold whitespace-pre-line text-slate-400">
                              {slot.label}
                            </span>
                            <span className="mt-1 text-[11px] font-semibold text-slate-500">
                              {isMotorKind
                                ? isBm
                                  ? "Penuh (5/5)"
                                  : "Full (5/5)"
                                : isBm
                                ? "Ditempah"
                                : "Booked"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeSubSection === "MY_SCHEDULE" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold">
                {isBm ? "Jadual Saya" : "My Schedule"} ({activeBookings.length})
              </h2>
              {isPlmrCandidate && (
                <p className="text-xs text-slate-500">
                  {isBm
                    ? "Pembatalan Calon PLMR: ≥ 5 hari sebelum kelas boleh Auto Cancel; < 5 hari perlukan MC/Surat Khas (disahkan Admin/Superadmin) atau setuju Denda RM99 (auto add-on di Pembayaran)."
                    : "Calon PLMR Cancellation: ≥ 5 days ahead Auto Cancels; < 5 days requires MC/Special Letter (Admin approved) or RM99 Penalty (auto add-on in Payment)."}
                </p>
              )}
            </div>

            {isPlmrCandidate && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600">
                  {isBm ? "Tarikh Rujukan Hari Ini:" : "Today Ref Date:"}
                </label>
                <input
                  type="date"
                  value={referenceToday}
                  onChange={(e) => setReferenceToday(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {cancelNoticeMsg && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-indigo-950">
              {cancelNoticeMsg}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeBookings.map((b) => {
              const daysLeft = calcDaysBefore(referenceToday, b.booking_date);
              const isOpenForCancel = activeCancelBookingId === b.id;

              return (
                <div
                  key={b.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-indigo-700">{b.booking_date}</p>
                      {isPlmrCandidate && (
                        <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {daysLeft} {isBm ? "hari lagi" : "days left"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold">
                      {b.instructor_id
                        ? instructorMap.get(b.instructor_id) ?? b.instructor_id
                        : "-"}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {b.start_time} – {b.end_time} ({b.duration_hours}j) • {b.booking_kind}
                    </p>
                  </div>

                  {isPlmrCandidate && (
                    <div className="mt-3 border-t border-slate-200 pt-3">
                      {!isOpenForCancel ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCancelBookingId(b.id);
                            setMcApprovalStatus("NONE");
                            setAgreePenalty99(false);
                            setCancelNoticeMsg(null);
                          }}
                          className="w-full rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          {isBm ? "Batalkan Kelas" : "Cancel Class"}
                        </button>
                      ) : (
                        <div className="space-y-2.5 rounded-xl border border-rose-200 bg-white p-3 text-xs">
                          {daysLeft >= PLMR_BANK_INFO.cancelNoticeMinDays ? (
                            <>
                              <p className="font-bold text-emerald-800">
                                {isBm
                                  ? `Tempahan ini ${daysLeft} hari sebelum tarikh kelas (≥ 5 hari). Boleh terus Auto Cancel di jadual.`
                                  : `This booking is ${daysLeft} days ahead (≥ 5 days). Eligible for direct Auto Cancel.`}
                              </p>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleCancelBookingAction(b)}
                                  className="flex-1 rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
                                >
                                  {isBm ? "Auto Cancel Jadual" : "Auto Cancel Schedule"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveCancelBookingId(null)}
                                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-600"
                                >
                                  {isBm ? "Batal" : "Close"}
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <p className="font-extrabold text-rose-800">
                                {isBm
                                  ? `Kurang 5 hari (${daysLeft} hari). Pilih MC / Surat Khas atau Bukan MC (Denda RM${PLMR_BANK_INFO.lateCancelPenaltyRm}):`
                                  : `Less than 5 days (${daysLeft} days). Choose MC / Special Letter or No MC (RM${PLMR_BANK_INFO.lateCancelPenaltyRm} Penalty):`}
                              </p>

                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setLateCancelReasonMode("MC")}
                                  className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                                    lateCancelReasonMode === "MC"
                                      ? "bg-indigo-600 text-white"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {isBm ? "MC / Surat Khas" : "MC / Special Letter"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLateCancelReasonMode("NO_MC")}
                                  className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                                    lateCancelReasonMode === "NO_MC"
                                      ? "bg-rose-600 text-white"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {isBm ? "Bukan MC (RM99)" : "No MC (RM99)"}
                                </button>
                              </div>

                              {lateCancelReasonMode === "MC" ? (
                                <div className="space-y-2">
                                  <input
                                    type="text"
                                    value={mcFileName}
                                    onChange={(e) => setMcFileName(e.target.value)}
                                    placeholder="Nama fail MC / Surat Khas"
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleCancelBookingAction(b)}
                                    className="w-full rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-700"
                                  >
                                    {isBm
                                      ? "Hantar MC (Tunggu Pengesahan Admin)"
                                      : "Submit MC (Await Admin Approval)"}
                                  </button>

                                  {mcApprovalStatus === "PENDING_ADMIN" && (
                                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2">
                                      <p className="text-[11px] font-bold text-amber-950">
                                        {isBm
                                          ? "Status: Menunggu Pengesahan Admin/Superadmin"
                                          : "Status: Pending Admin/Superadmin Approval"}
                                      </p>
                                      <button
                                        type="button"
                                        onClick={() => handleConfirmMcAndAutoCancel(b)}
                                        className="mt-1.5 w-full rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                      >
                                        {isBm
                                          ? "Sahkan MC & Auto Cancel Jadual"
                                          : "Approve MC & Auto Cancel"}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <label className="flex items-start gap-1.5 text-[11px] font-bold text-rose-900">
                                    <input
                                      type="checkbox"
                                      checked={agreePenalty99}
                                      onChange={(e) => setAgreePenalty99(e.target.checked)}
                                      className="mt-0.5"
                                    />
                                    <span>
                                      {isBm
                                        ? `Saya bersetuju dikenakan Denda RM${PLMR_BANK_INFO.lateCancelPenaltyRm} dan auto add-on ke bahagian Pembayaran.`
                                        : `I agree to the RM${PLMR_BANK_INFO.lateCancelPenaltyRm} penalty and auto add-on in Payment.`}
                                    </span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleCancelBookingAction(b)}
                                    className="w-full rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
                                  >
                                    {isBm
                                      ? `Setuju Denda RM${PLMR_BANK_INFO.lateCancelPenaltyRm} & Batalkan`
                                      : `Agree RM${PLMR_BANK_INFO.lateCancelPenaltyRm} & Cancel`}
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => setActiveCancelBookingId(null)}
                                className="w-full rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600"
                              >
                                {isBm ? "Tutup" : "Close"}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeSubSection === "CATALOG" && (
        <CatalogSection
          lang={lang}
          role={role}
          candidateCategory={candidateCategory}
          items={effectiveCatalog}
          onAddItem={handleAddCatalogInternal}
          onUpdatePrice={handleUpdatePriceInternal}
          onApplyToPayment={(totalRm, summaryText) => {
            setSelectedCatalogPackage({
              totalRm,
              summaryText,
              rateLabel: isPartnerCandidate
                ? isBm
                  ? "Kadar Calon Rakan Niaga"
                  : "Calon Rakan Niaga Rate"
                : isBm
                ? "Kadar Calon PLMR"
                : "Calon PLMR Rate",
            });
            setSubSection("PAYMENT");
          }}
        />
      )}

      {activeSubSection === "PAYMENT" && (
        <PaymentGatePanel
          lang={lang}
          role={role}
          candidateCategory={candidateCategory}
          enrollmentId={enrollmentId}
          candidateId={candidateId}
          selectedCatalogPackage={selectedCatalogPackage}
          externalAddOns={effectiveAddOns}
          receipts={receipts}
          onUploadReceipt={onUploadReceipt}
          onVerifyReceipt={onVerifyReceipt}
          onGoToCatalog={() => setSubSection("CATALOG")}
        />
      )}

      {activeSubSection === "FEEDBACK_PLMR" && isPlmrCandidate && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">
              {isBm
                ? "Review Cikgu & Penilaian Bintang (Nisbah 5 Bintang)"
                : "Review Instructor & Star Rating (Out of 5 Stars)"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {isBm
                ? "Setiap bintang yang anda hantar akan auto dikira pada nama cikgu dalam nisbah 5 bintang dan ulasan dipamer di Superadmin."
                : "Every star you submit is auto calculated on the teacher's name out of 5 stars and the review is displayed in Superadmin."}
            </p>

            {reviewSubmittedMsg && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
                {reviewSubmittedMsg}
              </div>
            )}

            <form onSubmit={handleSubmitInstructorReview} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Pilih Cikgu" : "Select Instructor"}
                </label>
                <select
                  value={reviewInstructorId || instructors[0]?.id || ""}
                  onChange={(e) => setReviewInstructorId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  {displayedInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.display_name} — {getDisplayedRatingText(inst)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Jumlah Bintang Diberikan (1 – 5 Bintang)" : "Stars Given (1 – 5 Stars)"}
                </label>
                <div className="mt-1.5 flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewStars(star)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                        reviewStars === star
                          ? "bg-amber-400 text-slate-950"
                          : "border border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      {star} ★
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Ulasan / Review Cikgu" : "Instructor Review Comment"}
                </label>
                <textarea
                  rows={2}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder={
                    isBm
                      ? "Tulis ulasan pengalaman kelas anda..."
                      : "Write your class experience review..."
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-700"
              >
                {isBm ? "Hantar Review & Kira Bintang" : "Submit Review & Calculate Stars"}
              </button>
            </form>

            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
              <p className="text-[11px] font-extrabold text-slate-700 uppercase">
                {isBm
                  ? "Kedudukan Bintang Semasa Cikgu (Nisbah 5 Bintang)"
                  : "Current Teacher Star Ratio (/ 5.0)"}
              </p>
              {displayedInstructors.map((inst) => (
                <div
                  key={`rat-${inst.id}`}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <span className="font-bold text-slate-900">{inst.display_name}</span>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-950">
                    {getDisplayedRatingText(inst)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">
              {isBm
                ? "Submit Aduan Calon PLMR (Terus Ke Superadmin)"
                : "Submit Calon PLMR Complaint (Direct To Superadmin)"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {isBm
                ? "Aduan yang dihantar di sini akan masuk terus ke panel Superadmin untuk tindakan."
                : "Complaints submitted here go directly to the Superadmin panel."}
            </p>

            {complaintSentMsg && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
                {complaintSentMsg}
              </div>
            )}

            <form onSubmit={handleSubmitCandidateComplaint} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {isBm ? "Butiran Aduan" : "Complaint Details"}
                </label>
                <textarea
                  rows={4}
                  value={complaintText}
                  onChange={(e) => setComplaintText(e.target.value)}
                  placeholder={
                    isBm
                      ? "Nyatakan aduan atau isu anda dengan jelas..."
                      : "Describe your complaint or issue clearly..."
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
              >
                {isBm ? "Hantar Aduan Ke Superadmin" : "Send Complaint To Superadmin"}
              </button>
            </form>
          </section>
        </div>
      )}

      {activeSubSection === "ADMIN_WA" && canManageAdminWa && (
        <AdminScheduleWhatsAppPanel
          lang={lang}
          role={role}
          instructors={instructors}
          blocks={effectiveBlocks}
          onAddBlock={handleAddBlockInternal}
          onRemoveBlock={handleRemoveBlockInternal}
          transportPhone={effectiveTransportPhone}
          onChangeTransportPhone={handleTransportPhoneUpdate}
        />
      )}
    </div>
  );
}