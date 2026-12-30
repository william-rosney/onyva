import { dayOf, parseDay, parseTime, timeOf } from "@/lib/calendar";
import { instantAt } from "@/lib/zoned-time";
import { activityInput, type ActivityInput } from "@/server/access";
import type { Activity } from "../load";
import type { ActivityFormErrors, ActivityFormValues } from "./activity-form-state";

type Reading = { values: ActivityFormValues } & (
  { input: ActivityInput; errors?: undefined } | { input?: undefined; errors: ActivityFormErrors }
);

/** Reads what was typed, with the date and time in the Group's timezone. */
export function readActivityForm(
  formData: FormData,
  timezone: string,
  now: Date = new Date(),
): Reading {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const values: ActivityFormValues = {
    title: text("title"),
    description: text("description"),
    date: text("date"),
    time: text("time"),
    endDate: text("endDate"),
    endTime: text("endTime"),
    place: text("place"),
    link: text("link"),
    cost: text("cost"),
    travel: text("travel"),
    illustration: text("illustration") || "generic",
  };

  const errors: ActivityFormErrors = {};
  const day = parseDay(values.date);
  const time = parseTime(values.time);
  if (!day) errors.date = "dateInvalid";
  if (!time) errors.time = "timeInvalid";
  const startsAt = day && time ? instantAt(day, time, timezone) : null;
  if (day && day < dayOf(now, timezone)) errors.date = "datePast";
  else if (day && time && !startsAt) errors.time = "timeSkipped";
  else if (startsAt && startsAt <= now) errors.time = "timePast";

  const endDay = parseDay(values.endDate);
  const endTime = parseTime(values.endTime);
  const endsAt = endDay && endTime ? instantAt(endDay, endTime, timezone) : null;
  if (values.endDate || values.endTime) {
    if (!endDay) errors.endDate = "dateInvalid";
    else if (day && endDay < day) errors.endDate = "endNotAfterStart";
    if (!endTime) errors.endTime = "timeInvalid";
    else if (endDay && !endsAt) errors.endTime = "timeSkipped";
    else if (!errors.endDate && startsAt && endsAt && endsAt <= startsAt) {
      errors.endTime = "endNotAfterStart";
    }
  }

  const cost = values.cost.replace(/\s/g, "").replace(",", ".");
  if (cost && !/^\d{1,6}(\.\d{1,2})?$/.test(cost)) errors.cost = "costInvalid";
  if (values.travel && !/^\d{1,5}$/.test(values.travel)) errors.travel = "travelInvalid";

  const parsed = activityInput.safeParse({
    title: values.title,
    description: values.description,
    startsAt: startsAt ?? now,
    endsAt: startsAt && endsAt && endsAt > startsAt ? endsAt : undefined,
    place: values.place,
    link: withProtocol(values.link) || undefined,
    costCents: cost && !errors.cost ? Math.round(Number(cost) * 100) : undefined,
    travelMinutes: values.travel && !errors.travel ? Number(values.travel) : undefined,
    illustration: values.illustration,
  });
  for (const { path, code } of parsed.error?.issues ?? []) {
    if (path[0] === "title") errors.title = code === "too_big" ? "titleTooLong" : "titleRequired";
    else if (path[0] === "description") errors.description = "descriptionTooLong";
    else if (path[0] === "place") errors.place = "placeTooLong";
    else if (path[0] === "link") errors.link = "linkInvalid";
    // The rest can only come from a forged request.
    else if (path[0] === "illustration") throw parsed.error;
  }

  if (!parsed.success || Object.keys(errors).length > 0) return { values, errors };
  return { values, input: parsed.data };
}

/** People type "example.com". Anything with a protocol is left as it is, to be checked. */
const withProtocol = (link: string) => (!link || /^\w+:/.test(link) ? link : `https://${link}`);

/** An Activity as the form shows it. */
export function toFormValues(
  activity: Activity,
  timezone: string,
  locale: string,
): ActivityFormValues {
  const { costCents, travelMinutes, endsAt } = activity;
  const cost = costCents === null ? "" : (costCents / 100).toFixed(costCents % 100 ? 2 : 0);
  return {
    title: activity.title,
    description: activity.description ?? "",
    date: dayOf(activity.startsAt, timezone),
    time: timeOf(activity.startsAt, timezone),
    endDate: endsAt ? dayOf(endsAt, timezone) : "",
    endTime: endsAt ? timeOf(endsAt, timezone) : "",
    place: activity.place ?? "",
    link: activity.link ?? "",
    cost: locale === "fr" ? cost.replace(".", ",") : cost,
    travel: travelMinutes === null ? "" : String(travelMinutes),
    illustration: activity.illustration,
  };
}
