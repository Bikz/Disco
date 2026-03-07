export type DiscoMomentum = 'quiet' | 'steady' | 'loud';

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
  windowLabel: string;
  momentum: DiscoMomentum;
  themes: string[];
  highlights: DiscoHighlight[];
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
  };
  entries: DiscoEntry[];
}
