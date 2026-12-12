import { content } from "../i18n";
import type { Lead } from "./types";

export const serviceScopes = content.services.es.scopes;
const prefix = "Alcance del servicio: ";
export const scopeEntry = (scope: string) => prefix + (scope || "Por definir");

export function latestScopeEntry(activity: Lead["activity"]) {
  return activity.find(entry => entry.text.startsWith(prefix));
}

export function currentScope(lead: Lead) {
  return latestScopeEntry(lead.activity)?.text.slice(prefix.length).replace(/^Por definir$/, "") ?? "";
}
