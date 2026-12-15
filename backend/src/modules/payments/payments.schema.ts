import { z } from "zod";

export const MOCK_PAYMENT_METHODS = [
  "SIM_UPI",
  "SIM_CARD",
  "SIM_NETBANKING",
  "SIM_WALLET",
] as const;

export type MockPaymentMethod = (typeof MOCK_PAYMENT_METHODS)[number];

export const PAYMENT_SIMULATION_OUTCOMES = [
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
] as const;

export type PaymentSimulationOutcome = (typeof PAYMENT_SIMULATION_OUTCOMES)[number];

const DIGIT_CREDENTIAL_RE = /\b\d{10,19}\b/;
const VPA_OR_EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\b/i;

function containsRealFinancialIdentifier(text: string): boolean {
  return DIGIT_CREDENTIAL_RE.test(text) || VPA_OR_EMAIL_RE.test(text);
}

export const paymentOrderIdParamsSchema = z.object({
  orderId: z.string().uuid("orderId must be a valid UUID."),
});

export const createPaymentOrderSchema = z
  .object({
    bookingId: z.string().uuid("bookingId must be a valid UUID."),
    mockMethod: z.enum(MOCK_PAYMENT_METHODS).default("SIM_UPI"),
  })
  .strict();

export type CreatePaymentOrderInput = z.infer<typeof createPaymentOrderSchema>;

export const simulatePaymentSchema = z
  .object({
    outcome: z.enum(PAYMENT_SIMULATION_OUTCOMES),
    mockMethod: z.enum(MOCK_PAYMENT_METHODS).optional(),
    reason: z
      .string()
      .trim()
      .min(2, "Simulation note must be at least 2 characters.")
      .max(160, "Simulation note cannot exceed 160 characters.")
      .refine(
        (val) => !containsRealFinancialIdentifier(val),
        "Do not submit real card numbers, account digits, or UPI handles to the simulator."
      )
      .optional(),
  })
  .strict();

export type SimulatePaymentInput = z.infer<typeof simulatePaymentSchema>;
