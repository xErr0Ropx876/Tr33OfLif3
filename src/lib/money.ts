// Exact BigInt decimal-string monetary & base-quantity arithmetic for React Web PWA.
// Never converts arbitrarily large paise values through IEEE-754 Number / float64.

const DECIMAL_INT_RE = /^-?(0|[1-9]\d*)$/;

export function isValidDecimalIntString(raw: unknown): raw is string {
  return typeof raw === 'string' && DECIMAL_INT_RE.test(raw.trim());
}

export function parsePaiseBigInt(raw: string | bigint | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'bigint') return raw;
  const trimmed = raw.trim();
  if (!trimmed || !DECIMAL_INT_RE.test(trimmed)) return null;
  return BigInt(trimmed);
}

export function addPaiseStrings(a: string | null | undefined, b: string | null | undefined): string {
  const va = parsePaiseBigInt(a) ?? 0n;
  const vb = parsePaiseBigInt(b) ?? 0n;
  return (va + vb).toString(10);
}

export function subPaiseStrings(a: string | null | undefined, b: string | null | undefined): string {
  const va = parsePaiseBigInt(a) ?? 0n;
  const vb = parsePaiseBigInt(b) ?? 0n;
  return (va - vb).toString(10);
}

export function absPaiseBigInt(v: bigint): bigint {
  return v < 0n ? -v : v;
}

/**
 * Formats integer paise (arbitrary precision decimal string or bigint) using Indian digit grouping
 * strictly via string manipulation — safe beyond Number.MAX_SAFE_INTEGER and Long.MAX_VALUE.
 */
export function formatIndianGroupingDigits(intDigits: string): string {
  const clean = intDigits.replace(/^0+(?=\d)/, '');
  if (clean.length <= 3) return clean;
  const lastThree = clean.slice(-3);
  let rest = clean.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(',')},${lastThree}`;
}

export function formatPaiseInr(
  paise: string | bigint | null | undefined,
  options: { showPlus?: boolean; showZeroPaiseDecimals?: boolean; unavailableText?: string } = {}
): string {
  const parsed = parsePaiseBigInt(paise);
  if (parsed === null) {
    return options.unavailableText ?? 'UNAVAILABLE';
  }
  const isNeg = parsed < 0n;
  const mag = isNeg ? -parsed : parsed;
  const rupeesPart = (mag / 100n).toString(10);
  const paisePart = (mag % 100n).toString(10).padStart(2, '0');
  const groupedRupees = formatIndianGroupingDigits(rupeesPart);
  const sign = isNeg ? '-' : options.showPlus && mag > 0n ? '+' : '';
  if (paisePart === '00' && !options.showZeroPaiseDecimals) {
    return `${sign}₹${groupedRupees}`;
  }
  return `${sign}₹${groupedRupees}.${paisePart}`;
}

/**
 * Converts user decimal rupee string (e.g. "12400.50") to exact integer paise decimal string
 * using string splitting (never float multiplication).
 */
export function rupeesInputToPaiseStr(rawRupees: string): string | null {
  const cleaned = rawRupees.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;
  const sign = match[1] ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fracRaw = match[3] || '';
  const fracPadded = (fracRaw + '00').slice(0, 2);
  const paise = sign * (whole * 100n + BigInt(fracPadded));
  return paise.toString(10);
}

/**
 * Formats compact chart bar ratio between 0 and 1 using exact BigInt division so huge amounts render cleanly.
 */
export function computeBarHeightPercent(valuePaise: string, maxAbsPaise: bigint): number {
  if (maxAbsPaise <= 0n) return 15;
  const val = parsePaiseBigInt(valuePaise);
  if (val === null) return 0;
  const absVal = val < 0n ? -val : val;
  if (absVal === 0n) return 10;
  const pct = Number((absVal * 100n) / maxAbsPaise);
  return Math.max(16, Math.min(100, pct));
}

export function formatBaseQtyDisplay(qtyBaseStr: string | null | undefined, baseUnit: string): string {
  const parsed = parsePaiseBigInt(qtyBaseStr);
  if (parsed === null) return '0';
  if (baseUnit === 'mg') {
    const kg = parsed / 1_000_000n;
    const remMg = parsed % 1_000_000n;
    if (kg >= 1n) {
      return `${formatIndianGroupingDigits(kg.toString(10))}${remMg > 0n ? '.' + remMg.toString(10).padStart(6, '0').slice(0, 2) : ''} kg`;
    }
    const g = parsed / 1_000n;
    if (g >= 1n) return `${formatIndianGroupingDigits(g.toString(10))} g`;
    return `${formatIndianGroupingDigits(parsed.toString(10))} mg`;
  }
  if (baseUnit === 'ml') {
    const l = parsed / 1_000n;
    const remMl = parsed % 1_000n;
    if (l >= 1n) {
      return `${formatIndianGroupingDigits(l.toString(10))}${remMl > 0n ? '.' + remMl.toString(10).padStart(3, '0').slice(0, 2) : ''} L`;
    }
    return `${formatIndianGroupingDigits(parsed.toString(10))} ml`;
  }
  return `${formatIndianGroupingDigits(parsed.toString(10))} count`;
}
