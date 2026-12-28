/** The product name lives only here. Change it once and every screen follows. */
export const APP_NAME = "Hotel Desk";
export const APP_VERSION = "1.0.0";

export const CURRENCIES = ["ETB", "USD", "EUR", "GBP", "SOS", "KES", "DJF", "SAR", "AED"];
export const TIME_ZONES = [
  "Africa/Addis_Ababa",
  "Africa/Nairobi",
  "Africa/Mogadishu",
  "Africa/Djibouti",
  "Africa/Cairo",
  "Asia/Riyadh",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
];
export const DEFAULT_TIME_ZONE = TIME_ZONES[0];

export const PAYMENT_TYPES = ["Cash", "Ebirr", "Cbe"] as const;
export const MEAL_PLANS = ["CP", "EP", "MAP", "AP"] as const;
export const SEGMENTS = ["Walk-in", "Phone", "Group"] as const;
export const PAYMENT_MODES = ["Pay at Hotel", "Postpaid", "Prepaid"] as const;
export const ID_TYPES = ["", "National ID", "Passport", "Driving Licence"] as const;
export const GENDERS = ["", "Female", "Male"] as const;
export const SERVICES = ["Laundry", "Breakfast", "Airport pickup", "Extra bed", "Other"] as const;
export const EXPENSE_CATEGORIES = [
  "Electricity", "Water", "Internet", "Food supplies", "Cleaning supplies",
  "Maintenance", "Transport", "Salary", "Other",
] as const;
