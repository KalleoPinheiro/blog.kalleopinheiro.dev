import {
  type CalloutKind,
  Callout as StillVoidCallout,
} from "@still-void/ui/react";
import type { ReactNode } from "react";

/** A lib rotula em inglês ("Note"/"Warn"/"Aha!"); o blog é pt-BR. */
const LABELS: Record<CalloutKind, string> = {
  note: "nota",
  warn: "cuidado",
  aha: "insight",
};

interface CalloutProps {
  kind?: CalloutKind;
  children: ReactNode;
}

export function Callout({ kind = "note", children }: CalloutProps) {
  return (
    <StillVoidCallout kind={kind} label={LABELS[kind]}>
      {children}
    </StillVoidCallout>
  );
}
