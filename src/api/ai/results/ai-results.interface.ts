export interface AiResult {
  id: string;
  job_id: string;
  monitored: string;
  watched: string;
  similarity: number;
  processed_in_secs: number;
  metadata: JSON | null;
  created_at: Date;
}

export type AiResults = AiResult[];

export type AiResultPost = Omit<AiResult, 'id' | 'createdAt'>;
