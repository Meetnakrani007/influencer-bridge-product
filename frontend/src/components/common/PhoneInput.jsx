import { useEffect, useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const COUNTRY_CODES = [
  { code: "+91", label: "+91 IN", maxLength: 10, placeholder: "9876543210" },
  { code: "+1", label: "+1 US", maxLength: 10, placeholder: "4155550199" },
  { code: "+44", label: "+44 UK", maxLength: 11, placeholder: "7700900077" },
  { code: "+971", label: "+971 AE", maxLength: 9, placeholder: "501234567" },
  { code: "+61", label: "+61 AU", maxLength: 9, placeholder: "412345678" },
  { code: "+65", label: "+65 SG", maxLength: 8, placeholder: "81234567" },
];

const SORTED_CODES = [...COUNTRY_CODES].sort(
  (a, b) => b.code.length - a.code.length
);

function parsePhoneValue(raw) {
  const value = String(raw || "").trim();
  if (!value) return { code: "+91", digits: "" };

  const compact = value.replace(/[\s\-()]/g, "");
  for (const entry of SORTED_CODES) {
    if (compact.startsWith(entry.code)) {
      return {
        code: entry.code,
        digits: compact.slice(entry.code.length).replace(/\D/g, ""),
      };
    }
  }

  const digitsOnly = compact.replace(/\D/g, "");
  if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    return { code: "+91", digits: digitsOnly.slice(2) };
  }
  return { code: "+91", digits: digitsOnly };
}

export default function PhoneInput({
  id,
  value = "",
  onChange,
  placeholder,
  required = false,
  disabled = false,
  className,
}) {
  const parsed = useMemo(() => parsePhoneValue(value), [value]);
  const [countryCode, setCountryCode] = useState(parsed.code);
  const [localDigits, setLocalDigits] = useState(parsed.digits);

  useEffect(() => {
    const next = parsePhoneValue(value);
    setCountryCode(next.code);
    setLocalDigits(next.digits);
  }, [value]);

  const activeMeta =
    COUNTRY_CODES.find((c) => c.code === countryCode) || COUNTRY_CODES[0];

  const emit = (nextCode, nextDigits) => {
    const clean = String(nextDigits || "")
      .replace(/\D/g, "")
      .slice(0, (COUNTRY_CODES.find((c) => c.code === nextCode)?.maxLength || 15));
    setCountryCode(nextCode);
    setLocalDigits(clean);
    onChange?.(clean ? `${nextCode}${clean}` : "");
  };

  return (
    <div className={cn("flex w-full items-center gap-2", className)}>
      <div className="w-24 shrink-0">
        <Select
          value={countryCode}
          disabled={disabled}
          onValueChange={(nextCode) => emit(nextCode, localDigits)}
        >
          <SelectTrigger className="w-full px-2.5 text-xs tabular-nums">
            <SelectValue>{countryCode}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {COUNTRY_CODES.map((entry) => (
              <SelectItem key={entry.code} value={entry.code} className="text-xs">
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        disabled={disabled}
        required={required}
        maxLength={activeMeta.maxLength}
        placeholder={placeholder || activeMeta.placeholder}
        value={localDigits}
        onChange={(e) => emit(countryCode, e.target.value)}
        className="flex-1 tabular-nums"
      />
    </div>
  );
}
