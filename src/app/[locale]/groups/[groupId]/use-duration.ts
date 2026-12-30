import { useFormatter } from "next-intl";
import { MINUTES_PER_DAY } from "@/lib/calendar";

/** Writes a number of minutes as "50 min", "1 hr 30 min" or "2 days 4 hr". */
export function useDuration() {
  const format = useFormatter();
  return (total: number) => {
    const days = Math.floor(total / MINUTES_PER_DAY);
    const hours = Math.floor(total / 60) % 24;
    const minutes = total % 60;
    const parts = [
      days > 0 && format.number(days, { style: "unit", unit: "day", unitDisplay: "long" }),
      hours > 0 && format.number(hours, { style: "unit", unit: "hour" }),
      (minutes > 0 || total === 0) && format.number(minutes, { style: "unit", unit: "minute" }),
    ];
    return parts.filter(Boolean).join(" ");
  };
}
