const HEALTH_TERMS = /(gesund|arzt|ärzt|medizin|diagnos|krank|krankenkasse|pflege|physio|erkält|heuschnupfen|angst|rücken|zahn|niere|heuschnupfen|icd|therap|medikament|reha)/i;

export function isSensitiveHealthText(...values: Array<string | null | undefined>) {
  return values.some((value) => Boolean(value && HEALTH_TERMS.test(value)));
}

export function protectedFamilyLabel(input: {
  label: string;
  category?: string | null;
  notes?: string | null;
  sensitive?: boolean;
  protectedHealthContext?: boolean;
}) {
  // Keine Abdeckung in der App (Klaus 30.11.2026): der Tresor verschlüsselt; verdeckt wird nur, was hinausgeht (KI, Teilen, Kalender-Notizen).
  return input.label;
}

export function protectedFamilySummary(input: {
  text: string;
  sensitive?: boolean;
  protectedHealthContext?: boolean;
}) {
  return input.text; // keine Abdeckung in der App (Klaus 30.11.2026)
}
