import { z } from "zod";
import { format, isMatch } from "date-fns";
import { nigerianStates } from "@/data/nigerianStates";

export const itemTypes = ["documents", "parcel", "fragile", "bulky-freight", "other"] as const;
export type ItemType = (typeof itemTypes)[number];
export const itemTypeLabels: Record<ItemType, string> = {
  documents: "Documents",
  parcel: "Parcel / Package",
  fragile: "Fragile item",
  "bulky-freight": "Bulky cargo / Freight",
  other: "Other",
};

export const pickupTimes = ["morning", "afternoon", "evening", "any"] as const;
export type PickupTime = (typeof pickupTimes)[number];
export const pickupTimeLabels: Record<PickupTime, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  any: "Any time",
};

export const destinationTypes = ["nigeria", "international"] as const;
export type DestinationType = (typeof destinationTypes)[number];
export const destinationLabels: Record<DestinationType, string> = {
  nigeria: "Within Nigeria",
  international: "International",
};

export const DESCRIPTION_MIN_LENGTH = 3;
export const DESCRIPTION_MAX_LENGTH = 300;
export const INSTRUCTIONS_MAX_LENGTH = 300;
export const PACKAGE_COUNT_MAX = 999;

const DATE_FORMAT = "yyyy-MM-dd";

export const todayDateString = () => format(new Date(), DATE_FORMAT);

const stripPhone = (value: string) => value.replace(/[\s-]/g, "");
const isNigerianPhone = (value: string) => /^(0\d{10}|\+234\d{10})$/.test(stripPhone(value));
const isInternationalPhone = (value: string) => /^\+?\d{7,15}$/.test(value.replace(/[\s\-().]/g, ""));
const parseNumber = (value: string) => {
  const cleaned = value.replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN;
};
const isEmail = (value: string) => z.string().email().safeParse(value).success;
const oneOf = (options: readonly string[]) => (value: string) => options.includes(value);

const requiredText = (message: string) => z.string().trim().min(1, message);
const optionalText = () => z.string().trim();
const optionalPositiveNumber = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || parseNumber(value) > 0, message);

const NIGERIAN_PHONE_MESSAGE = "Enter a Nigerian phone number, for example 0803 123 4567 or +234 803 123 4567.";

export const pickupRequestSchema = z
  .object({
    senderName: requiredText("Enter your full name."),
    senderPhone: requiredText("Enter your phone number.").refine(isNigerianPhone, NIGERIAN_PHONE_MESSAGE),
    senderEmail: requiredText("Enter your email address.").refine(
      isEmail,
      "Enter a valid email address, for example name@example.com.",
    ),
    pickupAddress: requiredText("Enter the pickup address."),
    pickupCity: requiredText("Enter the city or town."),
    pickupState: z.string().refine(oneOf(nigerianStates), "Choose the state."),
    pickupLandmark: optionalText(),

    receiverName: requiredText("Enter the receiver's full name."),
    receiverPhone: requiredText("Enter the receiver's phone number."),
    receiverEmail: optionalText().refine(
      (value) => value === "" || isEmail(value),
      "Enter a valid email address, for example name@example.com, or leave it empty.",
    ),
    destination: z.string().refine(oneOf(destinationTypes), "Choose where the shipment is going."),
    domesticAddress: optionalText(),
    domesticCity: optionalText(),
    domesticState: z.string(),
    internationalAddress: optionalText(),
    internationalCity: optionalText(),
    internationalCountry: optionalText(),

    itemType: z.string().refine(oneOf(itemTypes), "Choose the type of item."),
    packageCount: requiredText("Enter the number of packages.").refine(
      (value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= PACKAGE_COUNT_MAX,
      `Enter a whole number from 1 to ${PACKAGE_COUNT_MAX}.`,
    ),
    weightKg: requiredText("Enter the total weight in kg.").refine(
      (value) => parseNumber(value) > 0,
      "Enter a weight greater than 0, for example 2.5.",
    ),
    lengthCm: optionalPositiveNumber("Enter a length greater than 0, or leave it empty."),
    widthCm: optionalPositiveNumber("Enter a width greater than 0, or leave it empty."),
    heightCm: optionalPositiveNumber("Enter a height greater than 0, or leave it empty."),
    declaredValue: optionalText().refine(
      (value) => value === "" || parseNumber(value) >= 0,
      "Enter the value as a number, for example 10,000, or leave it empty.",
    ),
    description: z
      .string()
      .trim()
      .min(DESCRIPTION_MIN_LENGTH, `Describe the goods in at least ${DESCRIPTION_MIN_LENGTH} characters.`)
      .max(DESCRIPTION_MAX_LENGTH, `Keep the description to ${DESCRIPTION_MAX_LENGTH} characters or fewer.`),

    pickupDate: requiredText("Choose a pickup date.").refine(
      (value) => isMatch(value, DATE_FORMAT) && value >= todayDateString(),
      "Choose today or a later date.",
    ),
    pickupTime: z.string().refine(oneOf(pickupTimes), "Choose a preferred time."),
    specialInstructions: optionalText().refine(
      (value) => value.length <= INSTRUCTIONS_MAX_LENGTH,
      `Keep the instructions to ${INSTRUCTIONS_MAX_LENGTH} characters or fewer.`,
    ),
    consent: z.boolean().refine((value) => value, "Please confirm the details and agree to be contacted."),
  })
  .superRefine((values, ctx) => {
    const requireField = (path: string, valid: boolean, message: string) => {
      if (!valid) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    };

    if (values.destination === "nigeria") {
      if (values.receiverPhone !== "") {
        requireField("receiverPhone", isNigerianPhone(values.receiverPhone), NIGERIAN_PHONE_MESSAGE);
      }
      requireField("domesticAddress", values.domesticAddress !== "", "Enter the delivery address.");
      requireField("domesticCity", values.domesticCity !== "", "Enter the city or town.");
      requireField("domesticState", oneOf(nigerianStates)(values.domesticState), "Choose the state.");
    }

    if (values.destination === "international") {
      if (values.receiverPhone !== "") {
        requireField(
          "receiverPhone",
          isInternationalPhone(values.receiverPhone),
          "Enter the phone number with the country code, for example +44 20 7946 0000.",
        );
      }
      requireField("internationalAddress", values.internationalAddress !== "", "Enter the delivery address.");
      requireField("internationalCity", values.internationalCity !== "", "Enter the city.");
      requireField("internationalCountry", values.internationalCountry !== "", "Enter the country.");
    }
  });

export type PickupFormValues = z.infer<typeof pickupRequestSchema>;

export const pickupFormDefaults: PickupFormValues = {
  senderName: "",
  senderPhone: "",
  senderEmail: "",
  pickupAddress: "",
  pickupCity: "",
  pickupState: "",
  pickupLandmark: "",
  receiverName: "",
  receiverPhone: "",
  receiverEmail: "",
  destination: "nigeria",
  domesticAddress: "",
  domesticCity: "",
  domesticState: "",
  internationalAddress: "",
  internationalCity: "",
  internationalCountry: "",
  itemType: "",
  packageCount: "",
  weightKg: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  declaredValue: "",
  description: "",
  pickupDate: "",
  pickupTime: "",
  specialInstructions: "",
  consent: false,
};

export const PICKUP_FORM_NAME = "pickup-request";
export const PICKUP_HONEYPOT_FIELD = "bot-field";
export const PICKUP_EMAIL_SUBJECT_PREFIX = "New Pickup Request";
const PICKUP_EMAIL_SUBJECT_MAX_LENGTH = 80;

export const buildPickupEmailSubject = (senderName: string) => {
  const name = senderName
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const subject = name === "" ? PICKUP_EMAIL_SUBJECT_PREFIX : `${PICKUP_EMAIL_SUBJECT_PREFIX} from ${name}`;
  return Array.from(subject).slice(0, PICKUP_EMAIL_SUBJECT_MAX_LENGTH).join("").trimEnd();
};

const SUBMIT_TIMEOUT_MS = 15000;

export const pickupPayloadFields = [
  "senderName",
  "senderPhone",
  "email",
  "senderAddress",
  "senderCity",
  "senderState",
  "senderLandmark",
  "receiverName",
  "receiverPhone",
  "receiverEmail",
  "destinationType",
  "receiverAddress",
  "receiverCity",
  "receiverState",
  "receiverCountry",
  "itemType",
  "packageCount",
  "weightKg",
  "packageLength",
  "packageWidth",
  "packageHeight",
  "declaredValue",
  "description",
  "pickupDate",
  "pickupTime",
  "instructions",
  "consent",
] as const;

export type PickupPayloadField = (typeof pickupPayloadFields)[number];
export type PickupRequestPayload = Record<PickupPayloadField, string>;

const numberText = (value: string) => (value === "" ? "" : String(parseNumber(value)));
const toInternationalNigerianPhone = (value: string) => {
  const digits = stripPhone(value);
  return digits.startsWith("0") ? `+234${digits.slice(1)}` : digits;
};

export const toPickupRequestPayload = (values: PickupFormValues): PickupRequestPayload => {
  const isDomestic = values.destination === "nigeria";

  return {
    senderName: values.senderName,
    senderPhone: toInternationalNigerianPhone(values.senderPhone),
    email: values.senderEmail,
    senderAddress: values.pickupAddress,
    senderCity: values.pickupCity,
    senderState: values.pickupState,
    senderLandmark: values.pickupLandmark,
    receiverName: values.receiverName,
    receiverPhone: isDomestic
      ? toInternationalNigerianPhone(values.receiverPhone)
      : values.receiverPhone.replace(/[\s\-().]/g, ""),
    receiverEmail: values.receiverEmail,
    destinationType: destinationLabels[values.destination as DestinationType],
    receiverAddress: isDomestic ? values.domesticAddress : values.internationalAddress,
    receiverCity: isDomestic ? values.domesticCity : values.internationalCity,
    receiverState: isDomestic ? values.domesticState : "",
    receiverCountry: isDomestic ? "" : values.internationalCountry,
    itemType: itemTypeLabels[values.itemType as ItemType],
    packageCount: String(Number(values.packageCount)),
    weightKg: numberText(values.weightKg),
    packageLength: numberText(values.lengthCm),
    packageWidth: numberText(values.widthCm),
    packageHeight: numberText(values.heightCm),
    declaredValue: numberText(values.declaredValue),
    description: values.description,
    pickupDate: values.pickupDate,
    pickupTime: pickupTimeLabels[values.pickupTime as PickupTime],
    instructions: values.specialInstructions,
    consent: values.consent ? "Yes" : "No",
  };
};

export const submitPickupRequest = async (payload: PickupRequestPayload): Promise<void> => {
  const body = new URLSearchParams();
  body.append("form-name", PICKUP_FORM_NAME);
  body.append("subject", buildPickupEmailSubject(payload.senderName));
  body.append(PICKUP_HONEYPOT_FIELD, "");
  pickupPayloadFields.forEach((field) => body.append(field, payload[field]));

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);

  try {
    const response = await fetch("/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error("Pickup request was not accepted.");
    }
  } finally {
    window.clearTimeout(timeout);
  }
};
