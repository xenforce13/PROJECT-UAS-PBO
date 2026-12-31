import { FirebaseError } from "firebase/app";
import { doc, getDoc } from "firebase/firestore";
import type { User } from "firebase/auth";
import { getFirestoreDb } from "./firebase";

export async function hasCashierAccess(user: User): Promise<boolean> {
  if (!user.email || !user.emailVerified) return false;

  try {
    const cashier = await getDoc(doc(getFirestoreDb(), "cashiers", user.email));
    if (!cashier.exists()) return false;

    const data = cashier.data();
    return data.enabled === true && data.email === user.email;
  } catch (error) {
    if (error instanceof FirebaseError && error.code === "permission-denied") return false;
    throw error;
  }
}
