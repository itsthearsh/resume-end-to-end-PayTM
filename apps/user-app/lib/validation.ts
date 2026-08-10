import { z } from "zod";

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number");

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters");

export const credentialsSchema = z.object({
  phone: phoneSchema,
  password: passwordSchema,
});

export const signupSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Enter a valid email").max(120),
  phone: phoneSchema,
  password: passwordSchema,
});
