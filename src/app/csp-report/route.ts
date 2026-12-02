import { discardCspReport } from "@/lib/security-headers";

export function POST(): Response {
  return discardCspReport();
}
