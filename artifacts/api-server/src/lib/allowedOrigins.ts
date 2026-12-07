type OriginPolicy = {
  extraOrigins?: string;
  development?: boolean;
  developmentDomains?: string[];
};

/** Match complete origins, never substrings such as "localhost.attacker.test". */
export function createOriginPolicy(options: OriginPolicy) {
  const allowed = new Set([
    "https://somiren.com",
    "https://www.somiren.com",
    ...(options.extraOrigins ?? "").split(",").map(value => value.trim()).filter(Boolean),
  ]);
  const developmentHosts = new Set(
    (options.developmentDomains ?? []).flatMap(value => value.split(","))
      .map(value => value.trim().toLowerCase()).filter(Boolean),
  );
  return (origin: string): boolean => {
    let parsed: URL;
    try { parsed = new URL(origin); } catch { return false; }
    if (parsed.origin !== origin || !["http:", "https:"].includes(parsed.protocol)) return false;
    if (allowed.has(origin)) return true;
    if (!options.development) return false;
    if (["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)) return true;
    return parsed.protocol === "https:" && !parsed.port && developmentHosts.has(parsed.hostname);
  };
}
