export interface AiJob {
  id: string;
  created_at: Date;
  model: string;
  use_gpu: boolean;
  monitored_video: string;
  watched_videos: number;
  extracted_videos: number;
  current_extracted_videos: number;
  extraction_started_at?: Date;
  extraction_finished_at?: Date;
  extraction_duration?: number;
  analyzed_videos: number;
  current_analyzed_videos: number;
  analysis_started_at?: Date;
  analysis_finished_at?: Date;
  analysis_duration?: number;
  finished_at: Date | null;
  state: AiJobState;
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
