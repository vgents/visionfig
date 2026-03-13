import * as crypto from "crypto";

/**
 * Gera um UUID v4 determinístico a partir do Google `sub` (ID único do usuário no Google).
 * Garante que o mesmo usuário Google sempre receba o mesmo UUID interno.
 */
export function googleSubToUuid(sub: string): string {
  const hash = crypto.createHash("sha256").update("google-oauth:" + sub).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
