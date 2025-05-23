export interface AiWarning {
  id: string;
  created_at: Date;
  job_id: string;
  job_run_id: string;
  watched_video: string; // shortcode
  warning_message: string;
}
export type AiWarnings = AiWarning[];
export type AiWarningPost = Omit<AiWarning, 'id' | 'created_at'>;
