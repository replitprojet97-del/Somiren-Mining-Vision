import { z } from "zod";

const idPattern = /^[a-zA-Z0-9_-]{1,64}$/;

export const documentTemplateFieldSchema = z.object({
  id: z.string().regex(idPattern),
  label: z.string().trim().min(1).max(120),
  type: z.enum(["text", "textarea", "date", "number", "currency"]),
  required: z.boolean().default(false),
}).strict();

const documentTemplateBlockSchema = z.discriminatedUnion("type", [
  z.object({ id: z.string().regex(idPattern), type: z.literal("heading"), text: z.string().max(300) }).strict(),
  z.object({ id: z.string().regex(idPattern), type: z.literal("paragraph"), text: z.string().max(5000) }).strict(),
  z.object({ id: z.string().regex(idPattern), type: z.literal("field"), fieldId: z.string().regex(idPattern) }).strict(),
  z.object({ id: z.string().regex(idPattern), type: z.literal("signature"), text: z.string().max(300), fieldId: z.string().regex(idPattern) }).strict(),
]);

export const documentTemplateDefinitionSchema = z.object({
  version: z.literal(1),
  nativeWord: z.object({
    assetId: z.string().uuid(),
    fileName: z.string().min(1).max(255),
    revision: z.number().int().positive(),
    tokens: z.array(z.string().max(70)).max(66),
  }).strict().optional(),
  fields: z.array(documentTemplateFieldSchema).max(60),
  sections: z.array(z.object({
    id: z.string().regex(idPattern),
    title: z.string().trim().min(1).max(200),
    blocks: z.array(documentTemplateBlockSchema).max(80),
  }).strict()).min(1).max(30),
  footer: z.string().max(500).default("SOMIREN S.A. · Document institutionnel"),
}).strict().superRefine((definition, context) => {
  const fieldIds = new Set<string>();
  for (const [index, field] of definition.fields.entries()) {
    if (fieldIds.has(field.id)) context.addIssue({ code: "custom", path: ["fields", index, "id"], message: "Field identifiers must be unique" });
    fieldIds.add(field.id);
  }
  const blockIds = new Set<string>();
  const sectionIds = new Set<string>();
  const metadataIds = new Set(["title", "reference", "recipient", "subject", "signatory", "date"]);
  const checkPlaceholders = (text: string, path: Array<string | number>) => {
    for (const match of text.matchAll(/\{\{\s*(field:)?([a-zA-Z0-9_-]{1,64})\s*\}\}/g)) {
      const fieldPrefix = Boolean(match[1]);
      const key = match[2]!;
      if ((fieldPrefix || !metadataIds.has(key)) && !fieldIds.has(key)) {
        context.addIssue({ code: "custom", path, message: `Template contains an unknown placeholder: ${key}` });
      }
    }
  };
  checkPlaceholders(definition.footer, ["footer"]);
  for (const [sectionIndex, section] of definition.sections.entries()) {
    if (sectionIds.has(section.id)) context.addIssue({ code: "custom", path: ["sections", sectionIndex, "id"], message: "Section identifiers must be unique" });
    sectionIds.add(section.id);
    checkPlaceholders(section.title, ["sections", sectionIndex, "title"]);
    for (const [blockIndex, block] of section.blocks.entries()) {
      if (blockIds.has(block.id)) context.addIssue({ code: "custom", path: ["sections", sectionIndex, "blocks", blockIndex, "id"], message: "Block identifiers must be unique" });
      blockIds.add(block.id);
      if ((block.type === "field" || block.type === "signature") && !fieldIds.has(block.fieldId)) {
        context.addIssue({ code: "custom", path: ["sections", sectionIndex, "blocks", blockIndex, "fieldId"], message: "Block refers to an unknown field" });
      }
      const blockText = block.type === "heading" || block.type === "paragraph" || block.type === "signature" ? block.text : "";
      checkPlaceholders(blockText, ["sections", sectionIndex, "blocks", blockIndex, "text"]);
    }
  }
});

export const documentDraftSchema = z.object({
  title: z.string().trim().min(1).max(300),
  reference: z.string().trim().max(120).default(""),
  recipient: z.string().max(300).default(""),
  subject: z.string().max(500).default(""),
  signatory: z.string().max(300).default(""),
  documentDate: z.string().max(40).default(""),
  departmentId: z.number().int().positive(),
  caseId: z.number().int().positive().nullable().default(null),
  taskId: z.number().int().positive().nullable().default(null),
  values: z.record(z.string(), z.string().max(50000, "Un champ du document dépasse 50 000 caractères.")).default({}),
}).strict().superRefine((draft, context) => {
  if (Object.values(draft.values).reduce((total, value) => total + value.length, 0) > 250000) {
    context.addIssue({ code: "custom", path: ["values"], message: "Le document dépasse 250 000 caractères au total. Répartissez le contenu dans plusieurs documents." });
  }
});

export type DocumentTemplateField = z.infer<typeof documentTemplateFieldSchema>;
export type DocumentTemplateBlock = z.infer<typeof documentTemplateBlockSchema>;
export type DocumentTemplateDefinition = z.infer<typeof documentTemplateDefinitionSchema>;
export type DocumentDraft = z.infer<typeof documentDraftSchema>;

export function validateDocumentDraft(definition: DocumentTemplateDefinition, input: unknown): DocumentDraft {
  const draft = documentDraftSchema.parse(input);
  const allowed = new Set(definition.fields.map(field => field.id));
  for (const fieldId of Object.keys(draft.values)) {
    if (!allowed.has(fieldId)) throw new Error("Draft contains a value for an unknown template field");
  }
  const missing = definition.fields.find(field => field.required && !draft.values[field.id]?.trim());
  if (missing) throw new Error(`Required field is missing: ${missing.label}`);
  return draft;
}

export function resolveTemplateText(text: string, draft: DocumentDraft): string {
  const metadata: Record<string, string> = {
    title: draft.title,
    reference: draft.reference,
    recipient: draft.recipient,
    subject: draft.subject,
    signatory: draft.signatory,
    date: draft.documentDate,
  };
  return text.replace(/\{\{\s*(field:)?([a-zA-Z0-9_-]{1,64})\s*\}\}/g, (_token, fieldPrefix: string | undefined, key: string) =>
    fieldPrefix ? draft.values[key] ?? "" : metadata[key] ?? draft.values[key] ?? "");
}

export const starterDocumentTemplates: Array<{
  title: string;
  category: string;
  outputFormat: "pdf" | "docx" | "xlsx";
  definition: DocumentTemplateDefinition;
}> = [
  {
    title: "Lettre officielle",
    category: "lettre",
    outputFormat: "docx",
    definition: {
      version: 1,
      fields: [
        { id: "body", label: "Contenu de la lettre", type: "textarea", required: true },
        { id: "signatory", label: "Nom du signataire", type: "text", required: true },
      ],
      sections: [{
        id: "corps",
        title: "Corps de la lettre",
        blocks: [
          { id: "salutation", type: "paragraph", text: "Monsieur, Madame," },
          { id: "contenu", type: "field", fieldId: "body" },
          { id: "formule", type: "paragraph", text: "Veuillez agréer, Monsieur, Madame, l’expression de nos salutations distinguées." },
          { id: "signature", type: "signature", text: "Pour SOMIREN S.A.", fieldId: "signatory" },
        ],
      }],
      footer: "SOMIREN S.A. · Direction générale",
    },
  },
  {
    title: "Note interne",
    category: "note",
    outputFormat: "docx",
    definition: {
      version: 1,
      fields: [
        { id: "recipient", label: "Destinataire", type: "text", required: true },
        { id: "body", label: "Contenu", type: "textarea", required: true },
        { id: "signatory", label: "Rédacteur ou signataire", type: "text", required: false },
      ],
      sections: [{
        id: "note",
        title: "Note",
        blocks: [
          { id: "destinataire", type: "field", fieldId: "recipient" },
          { id: "objet", type: "paragraph", text: "Objet : {{subject}}" },
          { id: "contenu", type: "field", fieldId: "body" },
          { id: "signature", type: "signature", text: "Établi par", fieldId: "signatory" },
        ],
      }],
      footer: "SOMIREN S.A. · Note interne",
    },
  },
  {
    title: "Rapport",
    category: "rapport",
    outputFormat: "pdf",
    definition: {
      version: 1,
      fields: [
        { id: "summary", label: "Synthèse", type: "textarea", required: true },
        { id: "findings", label: "Constats", type: "textarea", required: false },
        { id: "recommendations", label: "Recommandations", type: "textarea", required: false },
        { id: "signatory", label: "Responsable", type: "text", required: false },
      ],
      sections: [{
        id: "rapport",
        title: "Rapport",
        blocks: [
          { id: "synthese", type: "field", fieldId: "summary" },
          { id: "constats-title", type: "heading", text: "Constats" },
          { id: "constats", type: "field", fieldId: "findings" },
          { id: "recommandations-title", type: "heading", text: "Recommandations" },
          { id: "recommandations", type: "field", fieldId: "recommendations" },
          { id: "signature", type: "signature", text: "Responsable", fieldId: "signatory" },
        ],
      }],
      footer: "SOMIREN S.A. · Rapport institutionnel",
    },
  },
  {
    title: "État financier",
    category: "finance",
    outputFormat: "xlsx",
    definition: {
      version: 1,
      fields: [
        { id: "period", label: "Période", type: "text", required: true },
        { id: "amount", label: "Montant", type: "currency", required: true },
        { id: "currency", label: "Devise", type: "text", required: true },
        { id: "notes", label: "Observations", type: "textarea", required: false },
      ],
      sections: [{
        id: "situation",
        title: "Situation financière",
        blocks: [
          { id: "periode", type: "field", fieldId: "period" },
          { id: "montant", type: "field", fieldId: "amount" },
          { id: "devise", type: "field", fieldId: "currency" },
          { id: "observations", type: "field", fieldId: "notes" },
        ],
      }],
      footer: "SOMIREN S.A. · Document financier confidentiel",
    },
  },
  {
    title: "Avis juridique",
    category: "juridique",
    outputFormat: "docx",
    definition: {
      version: 1,
      fields: [
        { id: "question", label: "Question examinée", type: "textarea", required: true },
        { id: "analysis", label: "Analyse", type: "textarea", required: true },
        { id: "conclusion", label: "Conclusion", type: "textarea", required: true },
        { id: "signatory", label: "Conseiller juridique", type: "text", required: false },
      ],
      sections: [{
        id: "avis",
        title: "Avis juridique",
        blocks: [
          { id: "question-title", type: "heading", text: "Question examinée" },
          { id: "question", type: "field", fieldId: "question" },
          { id: "analyse-title", type: "heading", text: "Analyse" },
          { id: "analyse", type: "field", fieldId: "analysis" },
          { id: "conclusion-title", type: "heading", text: "Conclusion" },
          { id: "conclusion", type: "field", fieldId: "conclusion" },
          { id: "signature", type: "signature", text: "Conseiller juridique", fieldId: "signatory" },
        ],
      }],
      footer: "SOMIREN S.A. · Avis juridique confidentiel",
    },
  },
  {
    title: "Compte rendu de réunion",
    category: "compte-rendu",
    outputFormat: "docx",
    definition: {
      version: 1,
      fields: [
        { id: "participants", label: "Participants", type: "textarea", required: true },
        { id: "discussion", label: "Points abordés", type: "textarea", required: true },
        { id: "decisions", label: "Décisions et actions", type: "textarea", required: false },
        { id: "signatory", label: "Rédacteur", type: "text", required: false },
      ],
      sections: [{
        id: "reunion",
        title: "Compte rendu",
        blocks: [
          { id: "date", type: "paragraph", text: "Date : {{date}}" },
          { id: "participants-title", type: "heading", text: "Participants" },
          { id: "participants", type: "field", fieldId: "participants" },
          { id: "discussion-title", type: "heading", text: "Points abordés" },
          { id: "discussion", type: "field", fieldId: "discussion" },
          { id: "decisions-title", type: "heading", text: "Décisions et actions" },
          { id: "decisions", type: "field", fieldId: "decisions" },
          { id: "signature", type: "signature", text: "Rédigé par", fieldId: "signatory" },
        ],
      }],
      footer: "SOMIREN S.A. · Compte rendu",
    },
  },
];
