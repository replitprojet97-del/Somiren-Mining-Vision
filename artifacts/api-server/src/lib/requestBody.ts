import express, { type ErrorRequestHandler, type RequestHandler } from "express";

const documentPaths = [
  /^\/api\/admin\/document-management\/templates(?:\/[1-9]\d*(?:\/render)?)?\/?$/,
  /^\/api\/admin\/document-management\/documents\/generated\/?$/,
  /^\/api\/admin\/document-assignments\/?$/,
];

/** Only authorised document editing receives a larger body budget. */
export function createJsonBodyParser(authorizeDocument: RequestHandler): RequestHandler {
  const small = express.json({ limit: "32kb" });
  const document = express.json({ limit: "1mb" });
  return (req, res, next) => {
    if (!["POST", "PATCH", "PUT"].includes(req.method) || !documentPaths.some(path => path.test(req.path))) {
      small(req, res, next); return;
    }
    authorizeDocument(req, res, error => {
      if (error) { next(error); return; }
      document(req, res, next);
    });
  };
}

export const jsonBodyErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (error?.type === "entity.too.large") {
    res.status(413).json({ error: "Le contenu dépasse la taille autorisée pour cet envoi. Le brouillon n’a pas été modifié." });
  } else if (error?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Le contenu transmis n’est pas un document JSON valide." });
  } else next(error);
};
