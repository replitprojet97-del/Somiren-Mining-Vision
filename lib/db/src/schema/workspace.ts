import { sql } from "drizzle-orm";
import { boolean, check, integer, jsonb, numeric, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};

export const collaboratorsTable = pgTable("collaborators", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  fullName: text("full_name").notNull(),
  role: text("role").notNull(),
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  profilePhotoAssetId: uuid("profile_photo_asset_id").references((): AnyPgColumn => privateUploadsTable.id, { onDelete: "restrict" }),
  profilePhotoRemoved: boolean("profile_photo_removed").notNull().default(false),
  ...timestamps,
});

export const collaboratorSessionsTable = pgTable("collaborator_sessions", {
  id: serial("id").primaryKey(),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }).notNull().defaultNow(),
  browserName: text("browser_name"),
  osName: text("os_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const collaboratorTwoFactorTable = pgTable("collaborator_two_factor", {
  id: serial("id").primaryKey(),
  collaboratorId: integer("collaborator_id").notNull().unique().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  secretCiphertext: text("secret_ciphertext"),
  pendingSecretCiphertext: text("pending_secret_ciphertext"),
  pendingExpiresAt: timestamp("pending_expires_at", { withTimezone: true }),
  recoveryCodeHashes: jsonb("recovery_code_hashes").$type<string[]>().notNull().default([]),
  lastAcceptedStep: integer("last_accepted_step"),
  factorVersion: integer("factor_version").notNull().default(0),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  enrollmentAttempts: integer("enrollment_attempts").notNull().default(0),
  enrollmentWindowStartedAt: timestamp("enrollment_window_started_at", { withTimezone: true }),
  ...timestamps,
});

export const collaboratorLoginChallengesTable = pgTable("collaborator_login_challenges", {
  id: serial("id").primaryKey(),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  factorVersion: integer("factor_version").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workspaceRolesTable = pgTable("workspace_roles", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  permissions: jsonb("permissions").$type<string[]>().notNull().default([]),
  ...timestamps,
});

export const casesTable = pgTable("workspace_cases", {
  id: serial("id").primaryKey(),
  reference: text("reference").notNull().default("DEMO"),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  description: text("description").notNull().default(""),
  instructions: text("instructions"),
  dueDate: timestamp("due_date", { withTimezone: true }),
  status: text("status").notNull().default("pending"),
  priority: text("priority").notNull().default("normal"),
  progress: integer("progress").notNull().default(0),
  notes: text("notes"),
  assigneeId: integer("assignee_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }),
  ...timestamps,
});

export const tasksTable = pgTable("workspace_tasks", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").references(() => casesTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  comment: text("comment"),
  status: text("status").notNull().default("pending"),
  priority: text("priority").notNull().default("normal"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  assigneeId: integer("assignee_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }),
  ...timestamps,
});

export const privateUploadsTable = pgTable("workspace_private_uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  uploadedById: integer("uploaded_by_id").notNull().references((): AnyPgColumn => collaboratorsTable.id, { onDelete: "restrict" }),
  objectPath: text("object_path").notNull().unique(),
  fileName: text("file_name").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("pending"),
  purpose: text("purpose"),
  ...timestamps,
});

export const documentsTable = pgTable("workspace_documents", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").references(() => casesTable.id, { onDelete: "set null" }),
  taskId: integer("task_id").references(() => tasksTable.id, { onDelete: "set null" }),
  departmentId: integer("department_id").references((): AnyPgColumn => departmentsTable.id, { onDelete: "set null" }),
  templateId: integer("template_id").references((): AnyPgColumn => documentTemplatesTable.id, { onDelete: "set null" }),
  reference: text("reference"),
  status: text("status").notNull().default("existing"),
  documentSource: text("document_source").notNull().default("legacy"),
  title: text("title").notNull(),
  manualContent: text("manual_content"),
  contentType: text("content_type"),
  objectPath: text("object_path"),
  assetId: uuid("asset_id").references(() => privateUploadsTable.id, { onDelete: "restrict" }),
  fileName: text("file_name"),
  fileSize: integer("file_size"),
  category: text("category").notNull().default("general"),
  confidentiality: text("confidentiality").notNull().default("private"),
  uploadedById: integer("uploaded_by_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }),
  ...timestamps,
});

export type DocumentTemplateField = {
  id: string;
  label: string;
  type: "text" | "textarea" | "date" | "number" | "currency";
  required: boolean;
};

export type DocumentTemplateBlock =
  | { id: string; type: "heading"; text: string }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "field"; fieldId: string }
  | { id: string; type: "signature"; text: string; fieldId: string };

export type DocumentTemplateSection = {
  id: string;
  title: string;
  blocks: DocumentTemplateBlock[];
};

export type DocumentTemplateDefinition = {
  nativeWord?: { assetId: string; fileName: string; revision: number; tokens: string[] };
  version: 1;
  fields: DocumentTemplateField[];
  sections: DocumentTemplateSection[];
  footer: string;
};

export const departmentsTable = pgTable("workspace_departments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps,
}, table => [uniqueIndex("workspace_departments_name_lower_idx").on(sql`lower(${table.name})`)]);

export const documentTemplatesTable = pgTable("workspace_document_templates", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  outputFormat: text("output_format").notNull(),
  definition: jsonb("definition").$type<DocumentTemplateDefinition>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdById: integer("created_by_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }),
  ...timestamps,
}, table => [check("workspace_document_templates_output_format_check", sql`${table.outputFormat} IN ('pdf', 'docx', 'xlsx')`)]);

export const documentTemplateDepartmentsTable = pgTable("workspace_document_template_departments", {
  templateId: integer("template_id").notNull().references(() => documentTemplatesTable.id, { onDelete: "cascade" }),
  departmentId: integer("department_id").notNull().references(() => departmentsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.templateId, table.departmentId] })]);

export const documentAssignmentsTable = pgTable("workspace_document_assignments", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull().references(() => documentsTable.id, { onDelete: "cascade" }),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  instruction: text("instruction"),
  priority: text("priority").notNull().default("normal"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  status: text("status").notNull().default("received"),
  ...timestamps,
});

export const documentReturnsTable = pgTable("workspace_document_returns", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").notNull().references(() => documentAssignmentsTable.id, { onDelete: "cascade" }),
  assetId: uuid("asset_id").notNull().unique().references(() => privateUploadsTable.id, { onDelete: "restrict" }),
  comment: text("comment"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
});

export const executiveRequestsTable = pgTable("workspace_executive_requests", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(), description: text("description").notNull().default(""),
  status: text("status").notNull().default("new"), priority: text("priority").notNull().default("normal"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  assigneeId: integer("assignee_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }),
  ...timestamps,
});
export const meetingsTable = pgTable("workspace_meetings", {
  id: serial("id").primaryKey(), title: text("title").notNull(), description: text("description").notNull().default(""),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(), endsAt: timestamp("ends_at", { withTimezone: true }),
  headquartersTimezone: text("headquarters_timezone").notNull().default("Europe/Madrid"), meetingUrl: text("meeting_url"),
  videoAssetId: uuid("video_asset_id").references(() => privateUploadsTable.id, { onDelete: "restrict" }), ...timestamps,
});
export const meetingParticipantsTable = pgTable("workspace_meeting_participants", {
  id: serial("id").primaryKey(), meetingId: integer("meeting_id").notNull().references(() => meetingsTable.id, { onDelete: "cascade" }),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }), ...timestamps,
});
export const conversationsTable = pgTable("workspace_conversations", {
  id: serial("id").primaryKey(),
  subject: text("subject").notNull(),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  recipientDepartmentId: integer("recipient_department_id").references(() => departmentsTable.id, { onDelete: "set null" }),
  recipientName: text("recipient_name"),
  ...timestamps,
});
export const messagesTable = pgTable("workspace_messages", {
  id: serial("id").primaryKey(), conversationId: integer("conversation_id").notNull().references(() => conversationsTable.id, { onDelete: "cascade" }),
  senderId: integer("sender_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }), body: text("body").notNull(),
  audioAssetId: uuid("audio_asset_id").references(() => privateUploadsTable.id, { onDelete: "restrict" }),
  transcript: text("transcript"), translation: text("translation"),
  sourceLanguage: text("source_language"), targetLanguage: text("target_language"),
  senderServiceName: text("sender_service_name"),
  senderServiceSignature: text("sender_service_signature"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const strategicNotesTable = pgTable("workspace_strategic_notes", {
  id: serial("id").primaryKey(), title: text("title").notNull(), body: text("body").notNull().default(""), isShared: boolean("is_shared").notNull().default(false),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }), ...timestamps,
});
export const contactsTable = pgTable("workspace_contacts", {
  id: serial("id").primaryKey(), fullName: text("full_name").notNull(), email: text("email"), phone: text("phone"), organization: text("organization"), collaboratorId: integer("collaborator_id").references(() => collaboratorsTable.id, { onDelete: "cascade" }), ...timestamps,
});
export const financialRecordsTable = pgTable("workspace_financial_records", {
  id: serial("id").primaryKey(), collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  salaryStatus: text("salary_status").notNull(), periodLabel: text("period_label").notNull(), communicatedDelayReason: text("communicated_delay_reason"), ...timestamps,
  amount: numeric("amount", { precision: 14, scale: 2 }),
  currency: text("currency"),
  transferInstructions: text("transfer_instructions"),
  payrollServiceName: text("payroll_service_name").notNull().default("Service paie"),
  payrollServiceSignature: text("payroll_service_signature").notNull().default("Somiren S.A. · Service paie"),
  transferRequestedAt: timestamp("transfer_requested_at", { withTimezone: true }),
  transferRequestStatus: text("transfer_request_status"),
  conditionsReportedAt: timestamp("conditions_reported_at", { withTimezone: true }),
});
export const paymentsTable = pgTable("workspace_payments", {
  id: serial("id").primaryKey(), collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  periodLabel: text("period_label").notNull(), status: text("status").notNull(), paidAt: timestamp("paid_at", { withTimezone: true }), ...timestamps,
});
export const arrearsTable = pgTable("workspace_arrears", {
  id: serial("id").primaryKey(), collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  periodLabel: text("period_label").notNull(), status: text("status").notNull(), communicatedReason: text("communicated_reason"), ...timestamps,
  amount: numeric("amount", { precision: 14, scale: 2 }),
  currency: text("currency"),
  transferInstructions: text("transfer_instructions"),
  payrollServiceName: text("payroll_service_name").notNull().default("Service paie"),
  payrollServiceSignature: text("payroll_service_signature").notNull().default("Somiren S.A. · Service paie"),
  transferRequestedAt: timestamp("transfer_requested_at", { withTimezone: true }),
  transferRequestStatus: text("transfer_request_status"),
  conditionsReportedAt: timestamp("conditions_reported_at", { withTimezone: true }),
});
export const paymentRequirementsTable = pgTable("workspace_payment_requirements", {
  id: serial("id").primaryKey(), collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(), details: text("details").notNull().default(""), status: text("status").notNull().default("pending"), ...timestamps,
});
export const paymentRequirementDocumentsTable = pgTable("workspace_payment_requirement_documents", {
  id: serial("id").primaryKey(), requirementId: integer("requirement_id").notNull().references(() => paymentRequirementsTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(), objectPath: text("object_path"), contentType: text("content_type"), submittedById: integer("submitted_by_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }), ...timestamps,
});

export const notificationsTable = pgTable("workspace_notifications", {
  id: serial("id").primaryKey(),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  targetPath: text("target_path"),
  isRead: boolean("is_read").notNull().default(false),
  ...timestamps,
});

export const activityLogsTable = pgTable("workspace_activity_logs", {
  id: serial("id").primaryKey(),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "restrict" }),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id"),
  action: text("action").notNull(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const videoAuthorizationsTable = pgTable("workspace_video_authorizations", {
  id: serial("id").primaryKey(),
  collaboratorId: integer("collaborator_id").notNull().references(() => collaboratorsTable.id, { onDelete: "cascade" }),
  meetingTitle: text("meeting_title").notNull(),
  meetingUrl: text("meeting_url").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  isRevoked: boolean("is_revoked").notNull().default(false),
  ...timestamps,
});

export const insertCollaboratorSchema = createInsertSchema(collaboratorsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type Collaborator = typeof collaboratorsTable.$inferSelect;
export type WorkspaceCase = typeof casesTable.$inferSelect;
export type WorkspaceTask = typeof tasksTable.$inferSelect;
export type WorkspaceDocument = typeof documentsTable.$inferSelect;
export type WorkspaceNotification = typeof notificationsTable.$inferSelect;