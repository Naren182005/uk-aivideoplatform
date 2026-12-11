import { z } from "zod";

export const COUNTRIES = [
  "India",
  "Bangladesh",
  "United States",
  "United Kingdom",
  "Canada",
  "Australia",
  "Singapore",
  "United Arab Emirates",
  "Other",
];

export const INTEREST_OPTIONS = [
  "Drama",
  "Thriller",
  "Romance",
  "Comedy",
  "Sci-Fi",
  "Mystery",
  "Action",
  "Slice of Life",
];

export const CREATOR_CATEGORIES = [
  "Drama",
  "Comedy",
  "Thriller & Mystery",
  "Romance",
  "Sci-Fi & Fantasy",
  "Documentary & Real Stories",
  "Animation",
];

export function getPasswordStrength(password) {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score++;

  if (score <= 1) return { score: 1, label: "Weak", color: "#dc2626", pct: 25 };
  if (score === 2) return { score: 2, label: "Fair", color: "#d97706", pct: 50 };
  if (score === 3) return { score: 3, label: "Good", color: "#0f766e", pct: 75 };
  return { score: 4, label: "Strong", color: "#15803d", pct: 100 };
}

export function calculateAge(dobStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobStr);
  if (!match) return -1;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (dob.getUTCFullYear() !== year || dob.getUTCMonth() !== month - 1 || dob.getUTCDate() !== day) return -1;
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const mDiff = now.getUTCMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < day)) age--;
  return age;
}

const passwordRule = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password must contain at least one letter and one number.");

export const viewerFormSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required."),
    email: z.string().trim().email("Enter a valid email address."),
    password: passwordRule,
    confirmPassword: z.string(),
    country: z.string().min(2, "Select your country."),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth.")
      .refine((v) => calculateAge(v) >= 13, "You must be at least 13 years old."),
    interests: z.array(z.string()).optional().default([]),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: "You must accept the Terms and Privacy Policy." }) }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const creatorFormSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required."),
    creatorName: z.string().trim().min(2, "Creator/channel name is required.").max(60),
    email: z.string().trim().email("Enter a valid email address."),
    password: passwordRule,
    confirmPassword: z.string(),
    country: z.string().min(2, "Select your country."),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth.")
      .refine((v) => calculateAge(v) >= 18, "Creators must be at least 18 years old."),
    category: z.string().min(2, "Select a content category."),
    bio: z.string().trim().min(1, "Short bio is required.").max(300, "Bio must be 300 characters or fewer."),
    socialLink: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || /^https?:\/\/.+/i.test(v), "Enter a valid URL starting with http:// or https://"),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the Terms, Privacy Policy and Creator Guidelines." }),
    }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });
