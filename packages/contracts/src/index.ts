import { z } from "zod";

/**
 * Shared, versioned contracts for Northstar Workbench.
 * These schemas are the boundary between browser, API, workers and the
 * desktop preload bridge. Model output is never trusted as a command:
 * every external payload is validated here first.
 */

export const CONTRACT_VERSION = "1.0.0" as const;
export const POLICY_VERSION = "policy-2026.12.1" as const;

export const PermissionState = z.enum([
  "verified_current",
  "stale",
  "revoked",
  "unknown",
]);
export type PermissionState = z.infer<typeof PermissionState>;

export const JobState = z.enum([
  "created",
  "queued",
  "planning",
  "awaiting_approval",
  "authorized",
  "preparing_sandbox",
  "executing",
  "validating",
  "review_ready",
  "cancel_requested",
  "cancelled",
  "failed",
  "expired",
  "policy_blocked",
]);
export type JobState = z.infer<typeof JobState>;

export const TERMINAL_JOB_STATES: readonly JobState[] = [
  "review_ready",
  "cancelled",
  "failed",
  "expired",
  "policy_blocked",
];

export const ClaimStatus = z.enum([
  "supported",
  "partially_supported",
  "conflicting",
  "stale",
  "unverified",
  "unsupported",
]);
export type ClaimStatus = z.infer<typeof ClaimStatus>;

export const IdSchema = z.string().min(1).max(128);
export const TenantScopedSchema = z.object({ tenantId: IdSchema });

export const WorkspaceCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  retentionProfile: z.enum(["standard", "strict", "ephemeral"]).default("standard"),
});
export type WorkspaceCreate = z.infer<typeof WorkspaceCreateSchema>;

export const QuestionCreateSchema = z.object({
  workspaceId: IdSchema,
  sourceIds: z.array(IdSchema).min(1),
  query: z.string().trim().min(3).max(2000),
});
export type QuestionCreate = z.infer<typeof QuestionCreateSchema>;

export const CapabilityRequestSchema = z.object({
  writableRoots: z.array(z.string().min(1).max(256)).max(16),
  commands: z.array(z.string().min(1).max(256)).max(32),
  networkDestinations: z.array(z.string().min(1).max(256)).max(16),
  maxRuntimeSec: z.number().int().min(1).max(3600),
  maxCpuMillicores: z.number().int().min(100).max(16000),
  maxMemoryMb: z.number().int().min(128).max(65536),
});
export type CapabilityRequest = z.infer<typeof CapabilityRequestSchema>;

export const ApprovalDecisionSchema = z.object({
  planId: IdSchema,
  planDigest: z.string().min(8).max(128),
  decision: z.enum(["approve", "reject"]),
  policyVersion: z.string().min(1),
});
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;

export const JobCreateSchema = z.object({
  planId: IdSchema,
  approvalId: IdSchema,
  idempotencyKey: z.string().min(8).max(128),
});
export type JobCreate = z.infer<typeof JobCreateSchema>;

/** Standard problem+json style error envelope (RFC 9457 shape). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  requestId: string;
  code: string;
}

export function problem(status: number, code: string, title: string, detail: string, requestId: string): ProblemDetails {
  return { type: `https://northstar.example/problems/${code}`, title, status, detail, requestId, code };
}
