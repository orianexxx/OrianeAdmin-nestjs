export interface AiJob {
  id: string;
  created_at: Date;
  model: string;
  use_gpu: boolean;
  monitored_video: string;
  published_date: Date;
  threshold: number;
}

export interface AiJobRun {
  id: string;
  created_at: Date;
  job_id: string;
  comparisons_to_process: number;
  comparisons_processed: number;
  comparisons_failed: number;
  last_video_code: string | null;
  last_published_date: Date | null;
  started_at: Date | null;
  finished_at: Date | null;
  state: AiJobState;
}

export type AiJobState = 'STARTING' | 'RUNNING' | 'FINISHED' | 'FAILED';

export type AiJobs = AiJob[];
export type AiJobRuns = AiJobRun[];

export type AiJobPost = Omit<AiJob, 'id' | 'created_at'>;
export type AiJobRunPost = Omit<AiJobRun, 'id' | 'created_at'>;
