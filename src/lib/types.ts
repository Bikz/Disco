export type DiscoEntryKind = 'Improvement' | 'New' | 'Performance';

export interface DiscoHighlight {
  headline: string;
  detail: string;
}

export interface DiscoSourceCommit {
  hash: string;
  subject: string;
  committedAt: string;
  type: string;
  scope: string | null;
}

export interface DiscoEntry {
  id: string;
  title: string;
  summary: string;
  shippedAt: string;
  kind: DiscoEntryKind;
  themes: string[];
  highlights: DiscoHighlight[];
  dayTitle?: string;
  dayDescription?: string;
  sources: DiscoSourceCommit[];
}

export interface DiscoFeed {
  product: {
    name: string;
    targetRepo: string;
    generatedAt: string;
  };
  overview: {
    entries: number;
    commitsConsidered: number;
    customerVisibleCommits: number;
    shippingIntensity: string;
    mode?: 'deploy' | 'weekly';
  };
  entries: DiscoEntry[];
}
