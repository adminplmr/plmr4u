"use client";

import React, { useMemo, useState } from "react";
import { CandidateCategory, Lang, RoleType } from "@/lib/plmr4u-types";

export type CatalogCategory =
  | "PACKAGE"
  | "TOPUP_REPEAT"
  | "TRANSPORT"
  | "MERCHANDISE";

export interface CatalogItem {
  id: string;
  code: string;
  category: CatalogCategory;
  nameBm: string;
  nameEn: string;
  priceRm: number;
  partnerPriceRm?: number;
  unitLabelBm: string;
  unitLabelEn: string;
  noteBm: string;
  noteEn: string;
}

export const INITIAL_CATALOG_ITEMS: CatalogItem[] = [
  {
    id: "CAT-PKG-B2",
    code: "PKG-B2",
    category: "PACKAGE",
    nameBm: "Pakej Lesen Motosikal B2",
    nameEn: "Motorcycle B2 Licence Package",
    priceRm: 480,
    partnerPriceRm: 430,
    unitLabelBm: "Pakej Lengkap",
    unitLabelEn: "Full Package",
    noteBm: "Termasuk KPP01, latihan litar & ujian JPJ.",
    noteEn: "Includes KPP01, circuit practice & JPJ test.",
  },
  {
    id: "CAT-PKG-BFULL",
    code: "PKG-BFULL",
    category: "PACKAGE",
    nameBm: "Pakej Lesen Motosikal B (B Full)",
    nameEn: "Motorcycle B Full Licence Package",
    priceRm: 950,
    partnerPriceRm: 890,
    unitLabelBm: "Pakej Lengkap",
    unitLabelEn: "Full Package",
    noteBm: "Motosikal melebihi 500cc termasuk latihan & ujian.",
    noteEn: "Above 500cc motorcycle including training & test.",
  },
  {
    id: "CAT-PKG-DA",
    code: "PKG-DA",
    category: "PACKAGE",
    nameBm: "Pakej Lesen Kereta Automatik (DA)",
    nameEn: "Auto Car (DA) Licence Package",
    priceRm: 1550,
    partnerPriceRm: 1450,
    unitLabelBm: "Pakej Lengkap",
    unitLabelEn: "Full Package",
    noteBm: "KPP01, KPP02, KPP03 (QTI) & ujian praktikal JPJ.",
    noteEn: "KPP01, KPP02, KPP03 (QTI) & JPJ practical test.",
  },
  {
    id: "CAT-PKG-D",
    code: "PKG-D",
    category: "PACKAGE",
    nameBm: "Pakej Lesen Kereta Manual (D)",
    nameEn: "Manual Car (D) Licence Package",
    priceRm: 1450,
    partnerPriceRm: 1350,
    unitLabelBm: "Pakej Lengkap",
    unitLabelEn: "Full Package",
    noteBm: "KPP01, KPP02, KPP03 (QTI) & ujian praktikal JPJ.",
    noteEn: "KPP01, KPP02, KPP03 (QTI) & JPJ practical test.",
  },
  {
    id: "CAT-PKG-COMBO",
    code: "PKG-COMBO",
    category: "PACKAGE",
    nameBm: "Pakej Kombo Kereta (DA/D) + Motor (B2)",
    nameEn: "Combo Car (DA/D) + Motor (B2) Package",
    priceRm: 1890,
    partnerPriceRm: 1750,
    unitLabelBm: "Pakej Kombo",
    unitLabelEn: "Combo Package",
    noteBm: "Pakej jimat gabungan kelas kereta dan motosikal.",
    noteEn: "Value bundle combining car and motorcycle classes.",
  },
  {
    id: "CAT-PKG-REF",
    code: "PKG-REF",
    category: "PACKAGE",
    nameBm: "Kelas Refreshment / Pemantapan Pemanduan",
    nameEn: "Refresher / Driving Confidence Class",
    priceRm: 120,
    partnerPriceRm: 100,
    unitLabelBm: "Per 2 Jam",
    unitLabelEn: "Per 2 Hours",
    noteBm: "Sesuai untuk pemegang lesen yang lama tidak memandu.",
    noteEn: "Suitable for licence holders returning to drive.",
  },
  {
    id: "CAT-TOP-HR",
    code: "TOPUP-1H",
    category: "TOPUP_REPEAT",
    nameBm: "Tambah Jam Latihan Praktikal",
    nameEn: "Extra Practical Training Hour",
    priceRm: 60,
    partnerPriceRm: 55,
    unitLabelBm: "Per Jam",
    unitLabelEn: "Per Hour",
    noteBm: "Boleh ditempah 1 hingga 4 jam mengikut slot tersedia.",
    noteEn: "Bookable for 1 to 4 hours based on slot availability.",
  },
  {
    id: "CAT-REP-QTI",
    code: "REP-QTI",
    category: "TOPUP_REPEAT",
    nameBm: "Caj Ulangan QTI / Pra-Ujian",
    nameEn: "QTI / Pre-Test Repeat Fee",
    priceRm: 100,
    partnerPriceRm: 90,
    unitLabelBm: "Per Sesi Ulangan",
    unitLabelEn: "Per Repeat Session",
    noteBm: "Ulangan penilaian dalaman sebelum ujian JPJ.",
    noteEn: "Internal assessment repeat prior to JPJ test.",
  },
  {
    id: "CAT-REP-JPJ",
    code: "REP-JPJ",
    category: "TOPUP_REPEAT",
    nameBm: "Caj Ulangan Ujian Praktikal JPJ",
    nameEn: "JPJ Practical Test Repeat Fee",
    priceRm: 180,
    partnerPriceRm: 165,
    unitLabelBm: "Per Ujian",
    unitLabelEn: "Per Test",
    noteBm: "Termasuk penggunaan kenderaan & litar semasa ujian.",
    noteEn: "Includes vehicle & circuit use during test.",
  },
  {
    id: "CAT-TRN-LOC",
    code: "TRN-REMB",
    category: "TRANSPORT",
    nameBm: "Caj Pengangkutan (Kawasan Rembau)",
    nameEn: "Transport Fee (Rembau Area)",
    priceRm: 25,
    partnerPriceRm: 20,
    unitLabelBm: "Per Perjalanan / Hari",
    unitLabelEn: "Per Trip / Day",
    noteBm: "Pengambilan & penghantaran sekitar Rembau ke PLMR.",
    noteEn: "Pickup & drop-off around Rembau to PLMR.",
  },
  {
    id: "CAT-TRN-EXT",
    code: "TRN-LUAR",
    category: "TRANSPORT",
    nameBm: "Caj Pengangkutan (Luar Kawasan / Jarak Jauh)",
    nameEn: "Transport Fee (Extended Zone)",
    priceRm: 45,
    partnerPriceRm: 40,
    unitLabelBm: "Per Perjalanan / Hari",
    unitLabelEn: "Per Trip / Day",
    noteBm: "Tertakluk kepada jadual & laluan bas/van PLMR.",
    noteEn: "Subject to PLMR transport route & schedule.",
  },
  {
    id: "CAT-MCH-VEST",
    code: "MCH-VEST",
    category: "MERCHANDISE",
    nameBm: "Vest / Lanyard Rasmi PLMR",
    nameEn: "PLMR Official Vest / Lanyard",
    priceRm: 25,
    partnerPriceRm: 20,
    unitLabelBm: "Per Unit",
    unitLabelEn: "Per Item",
    noteBm: "Kelengkapan rasmi calon semasa sesi latihan/ujian.",
    noteEn: "Official candidate gear during training/test.",
  },
  {
    id: "CAT-MCH-BOOK",
    code: "MCH-KPP",
    category: "MERCHANDISE",
    nameBm: "Buku Teks KPP & Kad Rekod Kemajuan",
    nameEn: "KPP Textbook & Progress Record Card",
    priceRm: 35,
    partnerPriceRm: 30,
    unitLabelBm: "Per Set",
    unitLabelEn: "Per Set",
    noteBm: "Set rujukan undang-undang jalan raya & rekod kelas.",
    noteEn: "Road rules reference set & class tracking card.",
  },
];

interface CatalogSectionProps {
  lang: Lang;
  role: RoleType;
  candidateCategory?: CandidateCategory;
  items: CatalogItem[];
  onAddItem?: (item: Omit<CatalogItem, "id">) => void;
  onUpdatePrice?: (id: string, nextPriceRm: number, nextPartnerPriceRm?: number) => void;
  onApplyToPayment?: (totalRm: number, summaryLabel: string) => void;
}

export function CatalogSection({
  lang,
  role,
  candidateCategory = "STANDARD",
  items,
  onAddItem,
  onUpdatePrice,
  onApplyToPayment,
}: CatalogSectionProps) {
  const isBm = lang === "BM";
  const canEditCatalog = role === "ADMIN1" || role === "SUPERADMIN";
  const isPartnerCandidate = role === "CANDIDATE" && candidateCategory === "PARTNER";
  const canAccessPartnerRate =
    role === "ADMIN1" || role === "SUPERADMIN" || isPartnerCandidate;

  const [selectedCategory, setSelectedCategory] = useState<"ALL" | CatalogCategory>("ALL");
  const [usePartnerRate, setUsePartnerRate] = useState<boolean>(isPartnerCandidate);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [partnerPriceEdits, setPartnerPriceEdits] = useState<Record<string, string>>({});

  const [newCode, setNewCode] = useState("");
  const [newCategory, setNewCategory] = useState<CatalogCategory>("PACKAGE");
  const [newNameBm, setNewNameBm] = useState("");
  const [newNameEn, setNewNameEn] = useState("");
  const [newPriceRm, setNewPriceRm] = useState("100");
  const [newPartnerPriceRm, setNewPartnerPriceRm] = useState("90");
  const [newUnitBm, setNewUnitBm] = useState("Per Unit");
  const [newNoteBm, setNewNoteBm] = useState("");
  const [catalogMsg, setCatalogMsg] = useState<string | null>(null);

  const effectiveUsePartnerRate =
    canAccessPartnerRate && (isPartnerCandidate || usePartnerRate);

  const filteredItems = useMemo(() => {
    if (selectedCategory === "ALL") return items;
    return items.filter((i) => i.category === selectedCategory);
  }, [items, selectedCategory]);

  function getEffectivePrice(item: CatalogItem): number {
    if (effectiveUsePartnerRate && typeof item.partnerPriceRm === "number") {
      return item.partnerPriceRm;
    }
    return item.priceRm;
  }

  function setQty(id: string, nextQty: number) {
    const clean = Math.max(0, Math.min(20, Math.floor(nextQty)));
    setQuantities((prev) => ({ ...prev, [id]: clean }));
  }

  const selectedSummary = useMemo(() => {
    let totalRm = 0;
    const parts: string[] = [];
    for (const item of items) {
      const qty = quantities[item.id] ?? 0;
      if (qty > 0) {
        const unitPrice = getEffectivePrice(item);
        totalRm += unitPrice * qty;
        parts.push(`${item.code} x${qty}`);
      }
    }
    return { totalRm, summaryText: parts.join(", ") };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, quantities, effectiveUsePartnerRate]);

  function handleSaveRowPrice(item: CatalogItem) {
    if (!onUpdatePrice) return;
    const rawStd = priceEdits[item.id] ?? String(item.priceRm);
    const parsedStd = Number(rawStd);
    if (!Number.isFinite(parsedStd) || parsedStd < 0) {
      setCatalogMsg(isBm ? "Harga Calon PLMR (RM) tidak sah." : "Invalid Calon PLMR RM price.");
      return;
    }

    const rawPartner =
      partnerPriceEdits[item.id] ??
      (typeof item.partnerPriceRm === "number" ? String(item.partnerPriceRm) : "");
    let parsedPartner: number | undefined = undefined;
    if (rawPartner.trim() !== "") {
      const numPartner = Number(rawPartner);
      if (!Number.isFinite(numPartner) || numPartner < 0) {
        setCatalogMsg(
          isBm ? "Harga Calon Rakan Niaga (RM) tidak sah." : "Invalid Calon Rakan Niaga RM price."
        );
        return;
      }
      parsedPartner = numPartner;
    }

    onUpdatePrice(item.id, parsedStd, parsedPartner);
    setCatalogMsg(
      isBm
        ? `Harga ${item.code} dikemas kini: Calon PLMR RM ${parsedStd.toFixed(2)}${
            typeof parsedPartner === "number"
              ? ` | Calon Rakan Niaga RM ${parsedPartner.toFixed(2)}`
              : ""
          }.`
        : `Price for ${item.code} updated: Calon PLMR RM ${parsedStd.toFixed(2)}${
            typeof parsedPartner === "number"
              ? ` | Calon Rakan Niaga RM ${parsedPartner.toFixed(2)}`
              : ""
          }.`
    );
  }

  function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    if (!onAddItem) return;
    const parsedPrice = Number(newPriceRm);
    if (!newCode.trim() || !newNameBm.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setCatalogMsg(
        isBm
          ? "Sila isi Kod, Nama Item, dan Harga RM yang sah."
          : "Please fill Code, Item Name, and valid RM Price."
      );
      return;
    }

    let parsedPartner: number | undefined = undefined;
    if (newPartnerPriceRm.trim() !== "") {
      const numPartner = Number(newPartnerPriceRm);
      if (!Number.isFinite(numPartner) || numPartner < 0) {
        setCatalogMsg(
          isBm ? "Harga Calon Rakan Niaga tidak sah." : "Invalid Calon Rakan Niaga price."
        );
        return;
      }
      parsedPartner = numPartner;
    }

    onAddItem({
      code: newCode.trim().toUpperCase(),
      category: newCategory,
      nameBm: newNameBm.trim(),
      nameEn: newNameEn.trim() || newNameBm.trim(),
      priceRm: parsedPrice,
      partnerPriceRm: parsedPartner,
      unitLabelBm: newUnitBm.trim() || "Per Unit",
      unitLabelEn: newUnitBm.trim() || "Per Unit",
      noteBm: newNoteBm.trim() || "Item katalog PLMR4U.",
      noteEn: newNoteBm.trim() || "PLMR4U catalog item.",
    });
    setNewCode("");
    setNewNameBm("");
    setNewNameEn("");
    setNewPriceRm("100");
    setNewPartnerPriceRm("90");
    setNewNoteBm("");
    setCatalogMsg(
      isBm ? "Item baharu berjaya ditambah ke Katalog." : "New item added to Catalog."
    );
  }

  function categoryBadge(cat: CatalogCategory): string {
    if (cat === "PACKAGE") return isBm ? "PAKEJ" : "PACKAGE";
    if (cat === "TOPUP_REPEAT") return isBm ? "TAMBAH JAM / ULANGAN" : "TOP-UP / REPEAT";
    if (cat === "TRANSPORT") return isBm ? "PENGANGKUTAN" : "TRANSPORT";
    return "MERCHANDISE";
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {isBm
                ? "Katalog Harga Pakej, Tambah Jam, Ulangan, Pengangkutan & Merchandise"
                : "Catalog: Packages, Top-Up Hours, Repeat Fees, Transport & Merchandise"}
            </h2>
            <p className="text-xs text-slate-500">
              {isBm
                ? "Rujukan kadar rasmi PLMR Rembau & kalkulator anggaran item."
                : "Official PLMR Rembau rate reference & item cost estimator."}
            </p>
          </div>

          {canAccessPartnerRate ? (
            <button
              type="button"
              onClick={() => setUsePartnerRate((prev) => !prev)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                effectiveUsePartnerRate
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                  : "border-indigo-200 bg-indigo-50/70 text-indigo-950 hover:bg-indigo-100"
              }`}
            >
              <span>{effectiveUsePartnerRate ? "✓" : "○"}</span>
              <span>
                {effectiveUsePartnerRate
                  ? isBm
                    ? "Kadar Calon Rakan Niaga: AKTIF"
                    : "Calon Rakan Niaga Rate: ACTIVE"
                  : isBm
                  ? "Tukar Ke Kadar Calon Rakan Niaga"
                  : "Switch to Calon Rakan Niaga Rate"}
              </span>
            </button>
          ) : (
            <span className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-600">
              {isBm ? "Kadar Calon PLMR" : "Calon PLMR Rate"}
            </span>
          )}
        </div>

        {catalogMsg && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
            {catalogMsg}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["ALL", isBm ? "Semua" : "All"],
              ["PACKAGE", isBm ? "Pakej" : "Packages"],
              ["TOPUP_REPEAT", isBm ? "Tambah Jam & Ulangan" : "Top-Up & Repeat"],
              ["TRANSPORT", isBm ? "Pengangkutan" : "Transport"],
              ["MERCHANDISE", "Merchandise"],
            ] as ["ALL" | CatalogCategory, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedCategory(key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                selectedCategory === key
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const displayPrice = getEffectivePrice(item);
            const hasPartnerDiscount =
              effectiveUsePartnerRate &&
              typeof item.partnerPriceRm === "number" &&
              item.partnerPriceRm !== item.priceRm;
            const qty = quantities[item.id] ?? 0;
            const editStdVal = priceEdits[item.id] ?? String(item.priceRm);
            const editPartnerVal =
              partnerPriceEdits[item.id] ??
              (typeof item.partnerPriceRm === "number" ? String(item.partnerPriceRm) : "");

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  hasPartnerDiscount
                    ? "border-emerald-300 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-900">
                      {categoryBadge(item.category)}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      {item.code}
                    </span>
                  </div>

                  <h3 className="mt-2 text-sm font-extrabold text-slate-900">
                    {isBm ? item.nameBm : item.nameEn}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {isBm ? item.noteBm : item.noteEn}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-200 pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-base font-extrabold text-emerald-700">
                        RM {displayPrice.toFixed(2)}
                      </span>
                      {hasPartnerDiscount && (
                        <span className="ml-2 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          RAKAN NIAGA
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {isBm ? item.unitLabelBm : item.unitLabelEn}
                    </span>
                  </div>

                  {canAccessPartnerRate &&
                    (hasPartnerDiscount ? (
                      <p className="mt-0.5 text-[11px] text-slate-500 line-through">
                        {isBm ? "Harga Calon PLMR" : "Calon PLMR Rate"}: RM {item.priceRm.toFixed(2)}
                      </p>
                    ) : (
                      typeof item.partnerPriceRm === "number" && (
                        <p className="mt-0.5 text-[11px] font-semibold text-indigo-700">
                          {isBm ? "Kadar Calon Rakan Niaga" : "Calon Rakan Niaga Rate"}: RM{" "}
                          {item.partnerPriceRm.toFixed(2)}
                        </p>
                      )
                    ))}

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      {isBm ? "Kuantiti" : "Qty"}:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQty(item.id, qty - 1)}
                        className="h-7 w-7 rounded-lg border border-slate-300 bg-white text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                      >
                        -
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-extrabold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty(item.id, qty + 1)}
                        className="h-7 w-7 rounded-lg border border-slate-300 bg-white text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {canEditCatalog && onUpdatePrice && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600">
                            {isBm ? "Calon PLMR (RM)" : "Calon PLMR (RM)"}
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editStdVal}
                            onChange={(e) =>
                              setPriceEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-emerald-700">
                            {isBm ? "Rakan Niaga (RM)" : "Rakan Niaga (RM)"}
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={editPartnerVal}
                            placeholder="-"
                            onChange={(e) =>
                              setPartnerPriceEdits((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="mt-0.5 w-full rounded-lg border border-emerald-300 bg-white px-2 py-1 font-mono text-xs"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveRowPrice(item)}
                        className="w-full rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                      >
                        {isBm
                          ? "Simpan Harga Calon PLMR & Rakan Niaga"
                          : "Save Calon PLMR & Rakan Niaga RM"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Ringkasan Anggaran Item Dipilih */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div>
            <p className="text-xs font-extrabold text-indigo-950">
              {isBm ? "Anggaran Jumlah Pilihan" : "Selected Items Estimate"} (
              {effectiveUsePartnerRate
                ? isBm
                  ? "Kadar Calon Rakan Niaga"
                  : "Calon Rakan Niaga Rate"
                : isBm
                ? "Kadar Calon PLMR"
                : "Calon PLMR Rate"}
              ):{" "}
              <span className="text-base text-indigo-700">
                RM {selectedSummary.totalRm.toFixed(2)}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {selectedSummary.summaryText
                ? selectedSummary.summaryText
                : isBm
                ? "Tekan + pada mana-mana item untuk mengira jumlah anggaran."
                : "Press + on any item to estimate total cost."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {selectedSummary.totalRm > 0 && (
              <button
                type="button"
                onClick={() => setQuantities({})}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {isBm ? "Kosongkan" : "Clear"}
              </button>
            )}
            {onApplyToPayment && selectedSummary.totalRm > 0 && (
              <button
                type="button"
                onClick={() =>
                  onApplyToPayment(selectedSummary.totalRm, selectedSummary.summaryText)
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                {isBm ? "Guna Jumlah Ke Pembayaran" : "Use Amount in Payment"}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Tambah Item Katalog Baharu (ADMIN1 & SUPERADMIN sahaja) */}
      {canEditCatalog && onAddItem && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-900">
            {isBm
              ? "Tambah Item Katalog Baharu (ADMIN1 / SUPERADMIN)"
              : "Add New Catalog Item (ADMIN1 / SUPERADMIN)"}
          </h3>

          <form onSubmit={handleCreateItem} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="block text-[11px] font-bold text-slate-700">
                {isBm ? "Kod" : "Code"}
              </label>
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="PKG-GDL"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700">
                {isBm ? "Kategori" : "Category"}
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as CatalogCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="PACKAGE">{isBm ? "Pakej" : "Package"}</option>
                <option value="TOPUP_REPEAT">
                  {isBm ? "Tambah Jam / Ulangan" : "Top-Up / Repeat"}
                </option>
                <option value="TRANSPORT">{isBm ? "Pengangkutan" : "Transport"}</option>
                <option value="MERCHANDISE">Merchandise</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700">
                {isBm ? "Nama Item (BM)" : "Item Name (BM)"}
              </label>
              <input
                type="text"
                value={newNameBm}
                onChange={(e) => setNewNameBm(e.target.value)}
                placeholder="Contoh: Pakej Lesen GDL"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700">
                {isBm ? "Harga Calon PLMR (RM)" : "Calon PLMR Rate (RM)"}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={newPriceRm}
                onChange={(e) => setNewPriceRm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-700">
                {isBm ? "Harga Rakan Niaga (RM)" : "Rakan Niaga Rate (RM)"}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={newPartnerPriceRm}
                onChange={(e) => setNewPartnerPriceRm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-emerald-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700">
                {isBm ? "Unit" : "Unit"}
              </label>
              <input
                type="text"
                value={newUnitBm}
                onChange={(e) => setNewUnitBm(e.target.value)}
                placeholder="Per Pakej / Per Jam"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700">
                {isBm ? "Catatan" : "Note"}
              </label>
              <input
                type="text"
                value={newNoteBm}
                onChange={(e) => setNewNoteBm(e.target.value)}
                placeholder="Butiran ringkas item..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                {isBm ? "Tambah Ke Katalog" : "Add To Catalog"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}