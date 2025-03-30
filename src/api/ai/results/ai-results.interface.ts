export interface InstaContent {
  image_url: string;
  code: string;
  caption: string;
  username: string;
  coauthor_producers: string[];
  monitored_by: string[];
}
export interface AiResult {
  id: string;
  job_id: string;
  monitored: string;
  watched: string;
  similarity: number;
  processed_in_secs: number;
  metadata: JSON | null;
  created_at: Date;
  monitoredContent?: InstaContent;
  watchedContent?: InstaContent;
}

export type AiResults = AiResult[];

export type AiResultPost = Omit<AiResult, 'id' | 'createdAt'>;
