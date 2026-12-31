"use client";

import { FirebaseError } from "firebase/app";
import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { hasCashierAccess } from "@/lib/cashier-access";
import { getFirebaseAuth } from "@/lib/firebase";

function authErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/user-not-found":
      case "auth/wrong-password":
        return "Email atau password kasir tidak sesuai.";
      case "auth/invalid-email":
        return "Format email tidak valid.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Login Google dibatalkan.";
      case "auth/popup-blocked":
        return "Popup login diblokir oleh browser. Izinkan popup lalu coba lagi.";
      case "auth/unauthorized-domain":
        return "Domain ini belum diizinkan pada Firebase Authentication.";
      case "auth/too-many-requests":
        return "Terlalu banyak percobaan login. Silakan tunggu beberapa saat.";
      case "auth/network-request-failed":
        return "Gagal terhubung ke Firebase. Periksa koneksi internet Anda.";
      default:
        return "Login belum berhasil. Periksa kembali akun kasir Anda.";
    }
  }
  return "Login belum berhasil. Silakan coba lagi.";
}

async function reportAuthError(
  auth: ReturnType<typeof getFirebaseAuth>,
  error: unknown,
  setError: (message: string) => void,
) {
  try {
    if (auth.currentUser) await signOut(auth);
  } catch {
    setError("Sesi login belum dapat diakhiri. Muat ulang halaman, lalu coba lagi.");
    return;
  }
  setError(authErrorMessage(error));
}

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const verifyingRef = useRef(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (user) => {
      if (!user || verifyingRef.current) return;
      verifyingRef.current = true;
      void hasCashierAccess(user).then(async (allowed) => {
        if (allowed) {
          router.replace("/");
          return;
        }
        await signOut(auth);
        setError("Akun ini belum terdaftar sebagai kasir atau email belum diverifikasi. Hubungi administrator.");
      }).catch(async (reason: unknown) => {
        await reportAuthError(auth, reason, setError);
      }).finally(() => {
        verifyingRef.current = false;
      });
    });
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    verifyingRef.current = true;
    const auth = getFirebaseAuth();
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      const allowed = await hasCashierAccess(credential.user);
      if (!allowed) {
        await signOut(auth);
        setError("Akun ini belum terdaftar sebagai kasir atau email belum diverifikasi. Hubungi administrator.");
        return;
      }
      setEmail("");
      setPassword("");
      router.replace("/");
    } catch (reason) {
      await reportAuthError(auth, reason, setError);
    } finally {
      verifyingRef.current = false;
      setLoading(false);
    }
  }

  async function loginWithGoogle() {
    setError("");
    setGoogleLoading(true);
    verifyingRef.current = true;
    const auth = getFirebaseAuth();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(auth, provider);
      const allowed = await hasCashierAccess(credential.user);
      if (!allowed) {
        await signOut(auth);
        setError("Akun Google ini belum terdaftar sebagai kasir Londri Kece.");
        return;
      }
      router.replace("/");
    } catch (reason) {
      await reportAuthError(auth, reason, setError);
    } finally {
      verifyingRef.current = false;
      setGoogleLoading(false);
    }
  }

  const busy = loading || googleLoading;

  return <main className="login-page">
    <div className="login-bubble login-bubble-one" aria-hidden="true" />
    <div className="login-bubble login-bubble-two" aria-hidden="true" />
    <div className="login-bubble login-bubble-three" aria-hidden="true" />
    <div className="login-sunburst" aria-hidden="true">✦</div>
    <div className="login-side-art login-side-art-left" aria-hidden="true">
      <span className="login-wash-word">WASH</span>
      <div className="login-machine"><span className="login-machine-panel"><i /><i /><i /></span><span className="login-machine-door"><i /></span><span className="login-machine-foot" /></div>
      <span className="login-laundry-basket">🧺</span>
      <span className="login-shirt">👕</span>
      <span className="login-spark login-spark-one">✦</span>
    </div>
    <div className="login-side-art login-side-art-right" aria-hidden="true">
      <span className="login-wash-word">FRESH</span>
      <div className="login-machine"><span className="login-machine-panel"><i /><i /><i /></span><span className="login-machine-door"><i /></span><span className="login-machine-foot" /></div>
      <span className="login-laundry-basket">🧺</span>
      <span className="login-shirt">🧦</span>
      <span className="login-spark login-spark-two">✦</span>
    </div>

    <section className="login-card" aria-labelledby="login-title">
      <div className="login-brand">
        <Image src="/laundry-logo.png" alt="Logo Londri Kece" width={104} height={104} priority />
        <span className="login-brand-title">LAUNDRY</span>
        <span className="login-brand-subtitle">MANAGEMENT SYSTEM</span>
        <span className="login-brand-caption">KASIR · ANTREAN · TRANSAKSI · LAPORAN</span>
      </div>
      <h1 id="login-title" className="login-title">Login Kasir</h1>
      <p className="login-description">Masuk dengan akun Google atau email kasir untuk mengelola transaksi</p>
      <form className="login-form" onSubmit={submit}>
        <label className="login-field">
          <span className="login-field-icon" aria-hidden="true">♟</span>
          <span className="visually-hidden">Email Kasir</span>
          <input
            autoComplete="email"
            autoCapitalize="none"
            name="email"
            placeholder="Email kasir"
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="login-field">
          <span className="login-field-icon login-lock-icon" aria-hidden="true">▣</span>
          <span className="visually-hidden">Password</span>
          <input
            autoComplete="current-password"
            name="password"
            placeholder="Password"
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="login-submit" type="submit" disabled={busy}>
          <span aria-hidden="true">{loading ? "◌" : "↪"}</span>
          {loading ? "Memeriksa..." : "Login"}
        </button>
      </form>
      <div className="login-divider">
        <span />
        <span>atau</span>
        <span />
      </div>
      <button className="login-google" type="button" disabled={busy} onClick={() => void loginWithGoogle()}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.11A12 12 0 0 0 12 24Z" />
          <path fill="#FBBC05" d="M5.28 14.26A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.55.38-2.26V6.63H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l4-3.11Z" />
          <path fill="#EA4335" d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.63l4 3.11C6.23 6.89 8.88 4.78 12 4.78Z" />
        </svg>
        <span>{googleLoading ? "Menghubungkan Google..." : "Masuk dengan Google"}</span>
      </button>
      <div className="login-help">
        <span />
        <span>Lupa password? <button type="button" onClick={() => setShowHelp((visible) => !visible)}>Klik di sini</button></span>
        <span />
      </div>
      {showHelp && <p className="login-help-message" role="status">Hubungi administrator untuk mengatur ulang password akun kasir di Firebase Authentication.</p>}
      <p className="login-footer">Bersih, Wangi, Harga Terjangkau</p>
    </section>
    <p className="login-page-footer">© Londri Kece · Laundry yang bikin hari lebih cerah</p>
  </main>;
}
