import type { SourceDescriptor, SourceSpec } from "../types";

/**
 * Pure source selection. Decides remote vs bundled fallback from a spec and a
 * remote-availability flag. Never throws for a valid spec.
 *
 * Rules:
 * - No remoteUrl configured  -> fallback (no network).
 * - remoteUrl present but remote not available -> fallback.
 * - remoteUrl present and available -> remote.
 */
export function resolveSource(
  spec: SourceSpec,
  remoteAvailable: boolean,
): SourceDescriptor {
  if (spec.remoteUrl !== undefined && remoteAvailable) {
    return { kind: "remote", url: spec.remoteUrl };
  }
  return { kind: "fallback", ref: spec.fallback };
}

/** Whether a remote fetch should even be attempted for this spec. */
export function hasRemote(spec: SourceSpec): boolean {
  return spec.remoteUrl !== undefined;
}
