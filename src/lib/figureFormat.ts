/**
 * Figures short enough for the kit's figure box (`Figure`, 32px JetBrains Mono),
 * which has no room for five decimals or a ten-digit count at 1,330 wide.
 */

/**
 * A headline figure box's dollars: $136.56, $1.4K, and under a dollar two
 * significant figures ($0.0031). Five decimals on every figure ran
 * "$136.55800" out of its box (Anthony, 17 December 2026: "the money does
 * not fit"). Tables keep their precise cents. Shared by every admin screen that puts
 * spend or tokens in a figure box (Running costs, an agent, a user, a system admin).
 */
export function formatUsdFigure(value: number | undefined) {
  const safeValue = value ?? 0;
  if (safeValue === 0) return "$0";
  const dollars = (options: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", ...options }).format(safeValue);
  if (Math.abs(safeValue) >= 1000) return dollars({ notation: "compact", maximumFractionDigits: 1 });
  if (Math.abs(safeValue) >= 1) return dollars({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return dollars({ maximumSignificantDigits: 2 });
}

/** A headline figure box's count, shortened (63M); the line under it keeps the exact count where it matters. */
export function formatCountFigure(value: number | undefined) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value ?? 0);
}
