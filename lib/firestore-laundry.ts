import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { getFirestoreDb } from "./firebase";
import { calculateDiscount, calculatePrice, validateTransaction } from "./pricing";
import { SERVICE_IDS, type PaymentStatus, type TariffConfig, type Transaction, type WorkStatus } from "./types";

export type PublicTracking = {
  customerName: string;
  status: WorkStatus;
  serviceName: string;
  createdAt: string;
};

export const defaultTariffs: TariffConfig = {
  services: [
    { id: "cuci-setrika", name: "Cuci Kering Setrika", pricePerKg: 10000 },
    { id: "cuci-kering", name: "Cuci Kering Saja", pricePerKg: 7000 },
    { id: "setrika", name: "Setrika Saja", pricePerKg: 7000 },
  ],
  expressFee: 5000,
  discountPercent: 0,
};

function normalizeTariffs(tariffs: TariffConfig): TariffConfig {
  const discountPercent = tariffs.discountPercent;
  return {
    ...tariffs,
    discountPercent: typeof discountPercent === "number"
      && Number.isInteger(discountPercent)
      && discountPercent >= 0
      && discountPercent <= 100
      ? discountPercent
      : 0,
  };
}

function randomSixDigitCode(): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String(100_000 + (values[0] % 900_000));
}

function generateTransactionId(): string {
  const datePart = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
  return `TRX-${datePart}-${suffix}`;
}

export async function fetchTariffs(): Promise<TariffConfig> {
  const db = getFirestoreDb();
  const ref = doc(db, "settings", "tariffs");
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return normalizeTariffs(snap.data() as TariffConfig);
  }
  await setDoc(ref, defaultTariffs);
  return defaultTariffs;
}

export async function saveTariffsToFirestore(input: TariffConfig): Promise<TariffConfig> {
  if (!Array.isArray(input.services) || input.services.length !== SERVICE_IDS.length) {
    throw new Error("Daftar tarif layanan tidak valid.");
  }
  const validServices = SERVICE_IDS.every((id) => input.services.some((service) =>
    service.id === id
    && typeof service.name === "string"
    && Number.isInteger(service.pricePerKg)
    && service.pricePerKg >= 0
  ));
  if (!validServices
    || !Number.isInteger(input.expressFee)
    || input.expressFee < 0
    || !Number.isInteger(input.discountPercent)
    || input.discountPercent < 0
    || input.discountPercent > 100) {
    throw new Error("Tarif harus berupa rupiah bulat nonnegatif dan diskon harus berupa persentase bulat dari 0 sampai 100.");
  }

  const cleanTariffs: TariffConfig = {
    services: input.services.map((service) => ({
      id: service.id,
      name: service.name.trim(),
      pricePerKg: service.pricePerKg,
    })),
    expressFee: input.expressFee,
    discountPercent: input.discountPercent,
  };

  const db = getFirestoreDb();
  await setDoc(doc(db, "settings", "tariffs"), cleanTariffs);
  return cleanTariffs;
}

export async function fetchTransactions(): Promise<Transaction[]> {
  const db = getFirestoreDb();
  const q = query(collection(db, "transactions"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((item) => item.data() as Transaction);
}

export async function createTransactionInFirestore(
  input: unknown,
  tariffs: TariffConfig,
): Promise<Transaction> {
  const validation = validateTransaction(input);
  if (!validation.ok) throw new Error(validation.message);

  const { customerName, phone, notes, serviceId, weight, express } = validation.value;
  const service = tariffs.services.find((item) => item.id === serviceId);
  if (!service) throw new Error("Jenis layanan tidak ditemukan.");

  const subtotal = calculatePrice(weight, serviceId, express, tariffs);
  const discountAmount = calculateDiscount(subtotal, tariffs.discountPercent);
  const db = getFirestoreDb();

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const trackingCode = randomSixDigitCode();
    const candidate: Transaction = {
      id: generateTransactionId(),
      trackingCode,
      customerName,
      phone,
      notes,
      serviceId,
      serviceName: service.name,
      weight,
      express,
      unitRate: service.pricePerKg,
      expressFee: express ? tariffs.expressFee : 0,
      subtotal,
      discountPercent: tariffs.discountPercent,
      discountAmount,
      total: subtotal - discountAmount,
      workStatus: "Diproses",
      paymentStatus: "Belum Bayar",
      createdAt: new Date().toISOString(),
    };

    try {
      await runTransaction(db, async (tx) => {
        const trackingRef = doc(db, "tracking", trackingCode);
        const existingTracking = await tx.get(trackingRef);
        if (existingTracking.exists()) {
          throw new Error("TRACKING_CODE_COLLISION");
        }
        tx.set(doc(db, "transactions", candidate.id), candidate);
        const publicTracking: PublicTracking = {
          customerName: candidate.customerName,
          status: candidate.workStatus,
          serviceName: candidate.serviceName,
          createdAt: candidate.createdAt,
        };
        tx.set(trackingRef, publicTracking);
      });
      return candidate;
    } catch (error) {
      if (error instanceof Error && error.message === "TRACKING_CODE_COLLISION") {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Kode pelacakan unik belum dapat dibuat. Silakan coba lagi.");
}

export async function updateTransactionStatusInFirestore(
  item: Transaction,
  field: "workStatus" | "paymentStatus",
  paymentMethod?: string,
): Promise<Transaction> {
  const updated: Transaction = { ...item };

  if (field === "workStatus") {
    if (item.workStatus !== "Diproses") throw new Error("Perubahan status tidak diizinkan.");
    updated.workStatus = "Selesai" as WorkStatus;
  } else if (field === "paymentStatus") {
    if (item.paymentStatus !== "Belum Bayar" || !["Tunai", "QRIS", "Transfer"].includes(paymentMethod ?? "")) {
      throw new Error("Perubahan status tidak diizinkan.");
    }
    updated.paymentStatus = "Lunas" as PaymentStatus;
    updated.paymentMethod = paymentMethod;
  }

  const db = getFirestoreDb();
  const batch = writeBatch(db);
  const txRef = doc(db, "transactions", item.id);

  if (field === "workStatus") {
    batch.update(txRef, { workStatus: "Selesai" });
    if (item.trackingCode && /^\d{6}$/.test(item.trackingCode)) {
      batch.update(doc(db, "tracking", item.trackingCode), { status: "Selesai" });
    }
  } else {
    batch.update(txRef, {
      paymentStatus: "Lunas",
      paymentMethod,
    });
  }

  await batch.commit();
  return updated;
}

export async function fetchPublicTracking(code: string): Promise<PublicTracking> {
  const trimmed = code.trim();
  if (!/^\d{6}$/.test(trimmed)) {
    throw new Error("Kode pelacakan tidak ditemukan.");
  }
  const db = getFirestoreDb();
  const snap = await getDoc(doc(db, "tracking", trimmed));
  if (!snap.exists()) {
    throw new Error("Kode pelacakan tidak ditemukan.");
  }
  return snap.data() as PublicTracking;
}
