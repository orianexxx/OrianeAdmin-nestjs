export interface AiError {
  id: string;
  created_at: Date;
  job_id: string;
  job_run_id: string;
  watched_video: string; // shortcode
  error_message: string;
}

export type AiErrors = AiError[];

export type AiErrorPost = Omit<AiError, 'id' | 'created_at'>;
