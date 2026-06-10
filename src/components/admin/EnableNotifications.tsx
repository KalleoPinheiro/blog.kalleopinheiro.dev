"use client";

import { useState, useTransition } from "react";
import {
  type EnablePushResult,
  enablePushNotifications,
} from "@/modules/notifications/services/push-client.service";

const MESSAGES: Record<EnablePushResult["status"], string> = {
  subscribed: "Notificações ativadas neste dispositivo.",
  denied: "Permissão de notificações negada.",
  unsupported: "Este navegador não suporta notificações push.",
  error: "Não foi possível ativar as notificações.",
};

/** Admin control to enroll the current device for Web Push (spec §5.3). */
export function EnableNotifications() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function enable() {
    setMessage(null);
    startTransition(async () => {
      const result = await enablePushNotifications();
      setMessage(MESSAGES[result.status]);
    });
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={enable}
        className="px-3 h-8 rounded-md text-[12px] gradient-border card-hover disabled:opacity-60"
        style={{ background: "var(--surface)", color: "var(--text-2)" }}
      >
        ativar notificações
      </button>
      {message ? (
        <output
          className="text-[12px] font-mono"
          style={{ color: "var(--text-3)" }}
        >
          {message}
        </output>
      ) : null}
    </div>
  );
}
