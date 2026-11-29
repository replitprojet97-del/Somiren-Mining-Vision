import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const logoCandidates = [
  path.join(moduleDirectory, "..", "assets", "somiren-letterhead.png"),
  path.join(moduleDirectory, "assets", "somiren-letterhead.png"),
];
const logoPath = logoCandidates.find(candidate => existsSync(candidate));

if (!logoPath) {
  throw new Error("The SOMIREN letterhead asset is missing from the document renderer.");
}

export const SOMIREN_NAVY = "#102E4C";
export const SOMIREN_GOLD = "#D2AF55";
export const SOMIREN_INK = "#253544";
export const SOMIREN_MUTED = "#667482";
export const SOMIREN_PALE = "#E9EEF4";
export const SOMIREN_LINE = "#CCD5DD";
export const SOMIREN_TAGLINE = "SOMIREN S.A. · Excellence minière, avenir durable";
export const SOMIREN_LETTERHEAD_BYTES = readFileSync(logoPath);
export const SOMIREN_LETTERHEAD_DATA_URI =
  `data:image/png;base64,${SOMIREN_LETTERHEAD_BYTES.toString("base64")}`;
