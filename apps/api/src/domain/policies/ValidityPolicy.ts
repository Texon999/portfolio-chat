export function formatIsoDateUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export class ValidityPolicy {
  /**
   * Un dato sigue vigente hasta el día indicado (inclusive).
   * Ej.: validUntil = "2027-01-29" es válido el 2027-01-29 y expira el 2027-01-30.
   */
  isExpired(validUntil: string | undefined, now: Date): boolean {
    if (!validUntil) return false;
    return formatIsoDateUtc(now) > validUntil;
  }
}
