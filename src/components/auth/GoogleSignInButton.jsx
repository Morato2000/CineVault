import { useEffect, useRef, useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { supabase } from "../../services/supabaseClient";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GSI_SRC = "https://accounts.google.com/gsi/client";

function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let s = document.querySelector(`script[src="${GSI_SRC}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = GSI_SRC;
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () => resolve(), { once: true });
    s.addEventListener("error", () => reject(new Error("Google script failed")), { once: true });
  });
}

async function makeNonce() {
  const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { raw, hashed };
}

function GoogleSignInButton({ onSuccess, onError, onFallback, disabled, label, className }) {
  const wrapRef = useRef(null);
  const gsiRef = useRef(null);
  const cb = useRef({});
  cb.current = { onSuccess, onError };
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;

    (async () => {
      try {
        await loadGsi();
        if (cancelled || !wrapRef.current) return;
        const { raw, hashed } = await makeNonce();

        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          nonce: hashed,
          callback: async ({ credential }) => {
            setBusy(true);
            const { error } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: credential,
              nonce: raw,
            });
            setBusy(false);
            if (error) cb.current.onError?.(error.message);
            else cb.current.onSuccess?.();
          },
        });

        const width = Math.min(400, Math.max(200, Math.floor(wrapRef.current.offsetWidth)));
        window.google.accounts.id.renderButton(gsiRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width,
        });
        setReady(true);
      } catch {
        // Script blocked or failed: the visible button falls back to the redirect flow.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const active = ready && !disabled && !busy;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={ready ? undefined : onFallback}
        disabled={disabled || busy}
        tabIndex={ready ? -1 : 0}
        className={className}
      >
        <FcGoogle className="h-5 w-5" />
        {busy ? "Signing in..." : label}
      </button>

      {/* Google's real button, invisible, sitting on top of ours */}
      <div
        ref={gsiRef}
        className={`absolute inset-0 flex items-center justify-center overflow-hidden ${
          active ? "opacity-[0.01]" : "pointer-events-none opacity-0"
        }`}
      />
    </div>
  );
}

export default GoogleSignInButton;