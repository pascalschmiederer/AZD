/**
 * The coordinator diagnostics adapters of the collector (see diagnostics.ts). A new
 * adapter is one file exporting a `DiagnosticsAdapter` and one entry here. The order
 * counts: a later adapter's capabilities override an earlier one's.
 */

import type { DiagnosticsAdapter } from "./diagnostics.ts";
import { emberDiagnostics } from "./ember.ts";
import { zeroStackDiagnostics } from "./zerostack.ts";

export const COORDINATOR_DIAGNOSTICS: readonly DiagnosticsAdapter[] = [zeroStackDiagnostics, emberDiagnostics];
