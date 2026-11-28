"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CandidateCategory, Lang, PLMR_BANK_INFO, RoleType } from "@/lib/plmr4u-types";

export interface ReceiptRecord {
  id: string;
  stage: string;
  amountRm: number;
  fileName: string;
  uploadedAt: string;
  status: "PENDING_ADMIN" | "APPROVED" | "REJECTED";
  candidateId?: string;
}

export interface SelectedCatalogPackage {
  totalRm: number;
  summaryText: string;
  rateLabel?: string;
}

export interface PaymentAddOnItem {
  id: string;
  label: string;
  amountRm: number;
}

interface PaymentGatePanelProps {
  lang: Lang;
  role: RoleType;
  candidateCategory?: CandidateCategory;
  enrollmentId: string;
  candidateId: string;
  selectedCatalogPackage?: SelectedCatalogPackage | null;
  externalAddOns?: PaymentAddOnItem[];
  receipts?: ReceiptRecord[];
  onUploadReceipt?: (item: Omit<ReceiptRecord, "id" | "uploadedAt" | "status">) => void;
  onVerifyReceipt?: (id: string, nextStatus: "APPROVED" | "REJECTED") => void;
  onGoToCatalog?: () => void;
}

export function PaymentGatePanel({
  lang,
  role,
  candidateCategory = "STANDARD",
  enrollmentId,
  candidateId,
  selectedCatalogPackage = null,
  externalAddOns = [],
  receipts = [],
  onUploadReceipt,
  onVerifyReceipt,
  onGoToCatalog,
}: PaymentGatePanelProps) {
  const isBm = lang === "BM";
  const isCandidate = role === "CANDIDATE";
  const isPlmrCandidate = isCandidate && candidateCategory === "STANDARD";
  const isPartnerCandidate = isCandidate && candidateCategory === "PARTNER";

  const [stage, setStage] = useState("DEPOSIT");
  const [amountRm, setAmountRm] = useState("0");
  const [fileName, setFileName] = useState("resit-bayaran-calon.pdf");
  const [localReceipts, setLocalReceipts] = useState<ReceiptRecord[]>(receipts);
  const [msg, setMsg] = useState<{ type: "ok" | "warn"; text: string } | null>(null);

  const [addOnLabel, setAddOnLabel] = useState("");
  const [addOnAmount, setAddOnAmount] = useState("");
  const [addOns, setAddOns] = useState<PaymentAddOnItem[]>([]);

  const combinedAddOns = useMemo(() => {
    return [...externalAddOns, ...addOns];
  }, [externalAddOns, addOns]);

  const basePackagePriceRm = useMemo(() => {
    if (selectedCatalogPackage && selectedCatalogPackage.totalRm > 0) {
      return selectedCatalogPackage.totalRm;
    }
    return 0;
  }, [selectedCatalogPackage]);

  const addOnTotalRm = useMemo(() => {
    return combinedAddOns.reduce((sum, item) => sum + Number(item.amountRm || 0), 0);
  }, [combinedAddOns]);

  const totalPackageWithAddOnsRm = useMemo(() => {
    return basePackagePriceRm + addOnTotalRm;
  }, [basePackagePriceRm, addOnTotalRm]);

  useEffect(() => {
    if (totalPackageWithAddOnsRm > 0) {
      setAmountRm(String(totalPackageWithAddOnsRm));
    }
  }, [totalPackageWithAddOnsRm]);

  const activeReceipts = onUploadReceipt ? receipts : localReceipts;

  const paidAmountRm = useMemo(() => {
    return activeReceipts
      .filter((r) => r.status === "APPROVED")
      .reduce((sum, r) => sum + Number(r.amountRm || 0), 0);
  }, [activeReceipts]);

  const balanceAmountRm = useMemo(() => {
    return Math.max(0, totalPackageWithAddOnsRm - paidAmountRm);
  }, [totalPackageWithAddOnsRm, paidAmountRm]);

  function handleAddOnSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const parsedAddOn = Number(addOnAmount);
    if (!Number.isFinite(parsedAddOn) || parsedAddOn <= 0) {
      setMsg({
        type: "warn",
        text: isBm
          ? "Sila masukkan nilai Add-On (RM) yang lebih besar daripada 0."
          : "Please enter a valid Add-On RM amount greater than 0.",
      });
      return;
    }

    const cleanLabel =
      addOnLabel.trim() || (isBm ? "Add-On Keperluan Semasa" : "Current Requirement Add-On");

    setAddOns((prev) => [
      ...prev,
      {
        id: `ADD-${Date.now().toString().slice(-4)}`,
        label: cleanLabel,
        amountRm: parsedAddOn,
      },
    ]);
    setAddOnLabel("");
    setAddOnAmount("");
    setMsg({
      type: "ok",
      text: isBm
        ? `Add-On "${cleanLabel}" (+RM ${parsedAddOn.toFixed(2)}) ditambah ke jumlah pembayaran.`
        : `Add-On "${cleanLabel}" (+RM ${parsedAddOn.toFixed(2)}) added to payment total.`,
    });
  }

  function handleRemoveAddOn(id: string) {
    setAddOns((prev) => prev.filter((item) => item.id !== id));
  }

  function handleSubmitReceipt(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const parsed = Number(amountRm);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setMsg({
        type: "warn",
        text: isBm ? "Sila masukkan jumlah bayaran (RM) yang sah." : "Please enter a valid RM amount.",
      });
      return;
    }

    const payload: Omit<ReceiptRecord, "id" | "uploadedAt" | "status"> = {
      stage,
      amountRm: parsed,
      fileName: fileName.trim() || "resit-bayaran.pdf",
      candidateId: candidateId.trim() || enrollmentId.trim() || undefined,
    };

    if (onUploadReceipt) {
      onUploadReceipt(payload);
    } else {
      setLocalReceipts((prev) => [
        {
          ...payload,
          id: `RCP-${String(prev.length + 1).padStart(3, "0")}`,
          uploadedAt: "2026-11-28",
          status: "PENDING_ADMIN",
        },
        ...prev,
      ]);
    }

    setMsg({
      type: "ok",
      text: isBm
        ? "Resit bayaran berjaya dihantar untuk pengesahan Admin/Superadmin."
        : "Payment receipt submitted for Admin/Superadmin verification.",
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            {isBm ? "Pembayaran & Pengesahan Resit" : "Payment & Receipt Verification"}
          </h2>
          <p className="text-xs text-slate-500">
            {isPartnerCandidate
              ? isBm
                ? "Calon Rakan Niaga: Tiada sekatan fasa/jam Calon PLMR — buat bayaran, add-on & muat naik resit."
                : "Calon Rakan Niaga: No Calon PLMR phase/hour limits — payment, add-on & receipt upload."
              : isPlmrCandidate
              ? isBm
                ? "Calon PLMR: Bayaran deposit & fasa disahkan diperlukan untuk membuka tempahan KPP02 / KPP03 / QTI."
                : "Calon PLMR: Approved deposit & phase payments unlock KPP02 / KPP03 / QTI bookings."
              : isBm
              ? "Muat naik resit bayaran untuk pengesahan staf."
              : "Upload payment receipt for staff verification."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onGoToCatalog && (
            <button
              type="button"
              onClick={onGoToCatalog}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
            >
              {isBm ? "Pilih Pakej Di Katalog" : "Choose Package In Catalog"}
            </button>
          )}
          {isPartnerCandidate && (
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-900">
              {isBm ? "CALON RAKAN NIAGA" : "RAKAN NIAGA"}
            </span>
          )}
          {isPlmrCandidate && (
            <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-950">
              {isBm ? "CALON PLMR" : "CALON PLMR"}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
        <p className="font-extrabold text-indigo-950">
          {isBm ? "Maklumat Akaun Bank Rasmi Pembayaran:" : "Official Payment Bank Account:"}{" "}
          <span className="font-mono text-sm text-indigo-700">
            {PLMR_BANK_INFO.bankName} {PLMR_BANK_INFO.accountNumber}
          </span>{" "}
          — <span className="font-bold text-slate-900">{PLMR_BANK_INFO.accountHolder}</span>
        </p>
      </div>

      {isCandidate && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-slate-900">
                {isBm ? "Pakej / Item Dipilih Dari Katalog" : "Package / Items Selected From Catalog"}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {selectedCatalogPackage && selectedCatalogPackage.summaryText
                  ? `${selectedCatalogPackage.summaryText}${
                      selectedCatalogPackage.rateLabel ? ` (${selectedCatalogPackage.rateLabel})` : ""
                    }`
                  : isBm
                  ? "Kosong — tiada pakej dipilih lagi. Pilih pakej di Katalog & Harga."
                  : "Empty — no package selected yet. Choose a package in Catalog & Pricing."}
              </p>
            </div>
            {onGoToCatalog && (
              <button
                type="button"
                onClick={onGoToCatalog}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
              >
                {basePackagePriceRm > 0
                  ? isBm
                    ? "Ubah Pakej Di Katalog"
                    : "Change Package In Catalog"
                  : isBm
                  ? "Pilih Pakej Sekarang"
                  : "Select Package Now"}
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-bold text-slate-500 uppercase">
                {isBm ? "Harga Pakej (+ Add-On)" : "Package Price (+ Add-On)"}
              </p>
              <p className="mt-1 text-lg font-extrabold text-indigo-950">
                RM {totalPackageWithAddOnsRm.toFixed(2)}
              </p>
              {addOnTotalRm > 0 && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Pakej: RM {basePackagePriceRm.toFixed(2)} + Add-On: RM {addOnTotalRm.toFixed(2)}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <p className="text-[11px] font-bold text-emerald-800 uppercase">
                {isBm ? "Bayaran Telah Dibuat" : "Paid Amount"}
              </p>
              <p className="mt-1 text-lg font-extrabold text-emerald-700">
                RM {paidAmountRm.toFixed(2)}
              </p>
            </div>

            <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5">
              <p className="text-[11px] font-bold text-amber-900 uppercase">
                {isBm ? "Baki" : "Balance"}
              </p>
              <p className="mt-1 text-lg font-extrabold text-amber-950">
                RM {balanceAmountRm.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <p className="text-xs font-extrabold text-slate-900">
              {isBm
                ? "Add-On Harga Mengikut Keperluan Semasa"
                : "Price Add-On For Current Requirements"}
            </p>
            <form onSubmit={handleAddOnSubmit} className="mt-2 grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={addOnLabel}
                onChange={(e) => setAddOnLabel(e.target.value)}
                placeholder={
                  isBm
                    ? "Butiran Add-On (cth: Ujian Litar / Fail)"
                    : "Add-On item (e.g. Circuit / File)"
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="number"
                min="1"
                step="1"
                value={addOnAmount}
                onChange={(e) => setAddOnAmount(e.target.value)}
                placeholder={isBm ? "Jumlah Add-On (RM)" : "Add-On Amount (RM)"}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                {isBm ? "+ Tambah Add-On" : "+ Add-On"}
              </button>
            </form>

            {combinedAddOns.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                {combinedAddOns.map((item) => {
                  const isManualItem = addOns.some((x) => x.id === item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-slate-800">
                        {item.label} —{" "}
                        <span className="font-extrabold text-indigo-700">
                          +RM {item.amountRm.toFixed(2)}
                        </span>
                      </span>
                      {isManualItem && (
                        <button
                          type="button"
                          onClick={() => handleRemoveAddOn(item.id)}
                          className="text-[11px] font-bold text-rose-600 hover:underline"
                        >
                          {isBm ? "Buang" : "Remove"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {msg && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-bold ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-300 bg-amber-50 text-amber-950"
          }`}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSubmitReceipt} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-bold text-slate-700">
            {isBm ? "Fasa / Item Bayaran" : "Payment Stage / Item"}
          </label>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
          >
            <option value="DEPOSIT">DEPOSIT</option>
            <option value="KPP02">KPP02</option>
            <option value="KPP03">KPP03</option>
            <option value="QTI">QTI</option>
            <option value="JPJ">JPJ</option>
            <option value="PAKEJ_ADDON">Pakej & Add-On</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            {isBm ? "Jumlah Bayaran (RM)" : "Amount (RM)"}
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={amountRm}
            onChange={(e) => setAmountRm(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            {isBm ? "Nama Fail Resit" : "Receipt File Name"}
          </label>
          <input
            type="text"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            {isBm ? "Hantar Resit Bayaran" : "Submit Payment Receipt"}
          </button>
        </div>
      </form>

      <div className="space-y-2 pt-2">
        <h3 className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
          {isBm ? "Senarai Resit & Status Pengesahan" : "Receipts & Verification Status"}
        </h3>
        {activeReceipts.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
          >
            <div>
              <p className="font-bold text-slate-900">
                {r.id} • {r.stage} • RM {r.amountRm.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-500">
                {r.fileName} ({r.uploadedAt})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  r.status === "APPROVED"
                    ? "bg-emerald-100 text-emerald-800"
                    : r.status === "REJECTED"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-amber-200 text-amber-950"
                }`}
              >
                {r.status === "APPROVED"
                  ? isBm
                    ? "DISAHKAN"
                    : "APPROVED"
                  : r.status === "REJECTED"
                  ? isBm
                    ? "DITOLAK"
                    : "REJECTED"
                  : isBm
                  ? "MENUNGGU PENGESAHAN"
                  : "PENDING VERIFICATION"}
              </span>
              {(role === "ADMIN1" || role === "SUPERADMIN") &&
                r.status === "PENDING_ADMIN" &&
                onVerifyReceipt && (
                  <>
                    <button
                      type="button"
                      onClick={() => onVerifyReceipt(r.id, "APPROVED")}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      {isBm ? "Sahkan" : "Approve"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onVerifyReceipt(r.id, "REJECTED")}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      {isBm ? "Tolak" : "Reject"}
                    </button>
                  </>
                )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}