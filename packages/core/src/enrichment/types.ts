import type { DiscoEnrichmentProvider, DiscoEntry } from '../types';

export interface AIDayResult {
  dayTitle: string;
  dayDescription: string;
  entries: Array<{ id: string; title: string; summary: string }>;
}

export interface ResolvedEnrichmentProvider {
  provider: DiscoEnrichmentProvider;
  model: string;
  maxConcurrency: number;
  timeoutMs: number;
  baseUrl?: string;
}

export interface EnrichmentRequest {
  dayKey: string;
  productName: string;
  entries: DiscoEntry[];
}

export interface EnrichmentAdapter {
  provider: DiscoEnrichmentProvider;
  enrichDayGroup(request: EnrichmentRequest): Promise<AIDayResult | null>;
}
