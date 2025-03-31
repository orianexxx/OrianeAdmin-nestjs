export interface AiJob extends isAuditable {
  id: string;
  state: AiJobState;
  model: string;
  use_gpu: boolean;
  monitored_video: string;
  published_date: Date;
}

export type AiJobState =
  | 'STARTING'
  | 'EXTRACTING'
  | 'ANALYZING'
  | 'FINISHED'
  | 'FAILED'
  | 'PAUSED'
  | 'CANCELLED';

export type AiJobs = AiJob[];

export type AiJobPost = Omit<AiJob, 'id' | 'created_at' | 'finished_at'>;

export interface FramesJob extends isAuditable {
  id: string;
  started_at: Date;
  started_videos: number;
  current_videos: number;
  ended_at: Date | null;
}

// jobs_instagram_content_scraping
// jobs_frames_extraction
// jobs_ssim_model
