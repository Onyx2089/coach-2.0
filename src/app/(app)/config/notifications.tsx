"use client";

import { useEffect, useState, useTransition } from "react";
import { sendTestPush, subscribePush, unsubscribePush } from "./push-actions";

type State = "loading" | "unsupported" | "ios" | "denied" | "off" | "on";

const button =
  "min-h-11 cursor-pointer border border-cyan px-4 text-sm font-bold tracking-[2px] disabled:cursor-wait disabled:opacity-60";

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Abonnement de cet appareil à la notification du soir. */
export function Notifications({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let alive = true;
    (async () => {
      let next: State;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        // Sur iPhone, les notifications n'existent que dans l'appli installée sur l'écran d'accueil.
        next = /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "unsupported";
      } else if (Notification.permission === "denied") {
        next = "denied";
      } else {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        next = (await reg.pushManager.getSubscription()) ? "on" : "off";
      }
      if (alive) setState(next);
    })().catch(() => alive && setState("unsupported"));
    return () => {
      alive = false;
    };
  }, []);

  const enable = () =>
    start(async () => {
      setMessage("");
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
        await subscribePush(JSON.parse(JSON.stringify(sub)));
        setState("on");
      } catch {
        if (Notification.permission === "denied") setState("denied");
        else setMessage("Activation impossible, réessaie.");
      }
    });

  const disable = () =>
    start(async () => {
      setMessage("");
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) {
        await unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    });

  const test = () =>
    start(async () => {
      setMessage(await sendTestPush());
    });

  if (state === "loading") return <p className="text-ink-soft">…</p>;
  if (state === "unsupported") return <p className="text-ink-soft">Ce navigateur ne gère pas les notifications.</p>;
  if (state === "ios") {
    return (
      <p className="leading-normal text-ink-soft">
        Sur iPhone, installe d’abord l’appli : Partager › Sur l’écran d’accueil. Ouvre-la depuis l’écran d’accueil et
        reviens ici.
      </p>
    );
  }
  if (state === "denied") {
    return (
      <p className="leading-normal text-ink-soft">
        Les notifications sont bloquées pour ce site. Autorise-les dans les réglages du téléphone ou du navigateur, puis
        recharge la page.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[15px]">{state === "on" ? "Activées sur cet appareil." : "Désactivées sur cet appareil."}</p>
      <div className="flex flex-wrap gap-2.5">
        {state === "on" ? (
          <>
            <button type="button" onClick={test} disabled={pending} className={`${button} bg-cyan text-night hover:bg-cyan-light`}>
              ENVOYER UN ESSAI
            </button>
            <button type="button" onClick={disable} disabled={pending} className={`${button} bg-transparent text-cyan hover:bg-cyan/10`}>
              DÉSACTIVER
            </button>
          </>
        ) : (
          <button type="button" onClick={enable} disabled={pending} className={`${button} bg-cyan text-night hover:bg-cyan-light`}>
            ACTIVER
          </button>
        )}
      </div>
      <span role="status" className="text-sm text-ink-soft">
        {pending ? "…" : message}
      </span>
    </div>
  );
}
