export interface AiResult {
  id: string;
  created_at: Date;
  job_id: string;
  job_run_id: string;
  model: string;
  monitored_video: string; // shortcode
  watched_video: string; // shortcode
  similarity: number; // 0-1 model similarity score
  avg_similarity: number; // 0-1 frames similarity average
  std_similarity: number; // 0-1 frames similarity standard deviation
  max_similarity: number; // 0-1 frames similarity max
  frame_results: JSON[]; // array of JSON objects with frame_number and similarity score
  processed_in_secs: number; // time taken to process the video
}

export type AiResults = AiResult[];

export type AiResultPost = Omit<AiResult, 'id' | 'created_at'>;
