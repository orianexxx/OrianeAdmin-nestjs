export interface AiJob {
  id: string;
  created_at: Date;
  model: string;
  use_gpu: boolean;
  monitored_video: string;
  watched_videos: number;
  fetched_videos: number;
  extracted_videos: number;
  current_fetched_videos: number;
  current_extracted_videos: number;
  analyzed_videos: number;
  finished_at?: Date;
  state: string;
}

export type AiJobs = AiJob[];

export type AiJobPost = Omit<AiJob, 'id' | 'created_at' | 'finished_at'>;
