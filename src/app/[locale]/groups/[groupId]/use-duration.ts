import { useFormatter } from "next-intl";

/** Writes a number of minutes as "50 min" or "1 hr 30 min". */
export function useDuration() {
  const format = useFormatter();
  return (total: number) => {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    const parts = [
      hours > 0 && format.number(hours, { style: "unit", unit: "hour" }),
      (minutes > 0 || hours === 0) && format.number(minutes, { style: "unit", unit: "minute" }),
    ];
    return parts.filter(Boolean).join(" ");
  };
}
