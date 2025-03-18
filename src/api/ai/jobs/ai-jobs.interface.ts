export interface AiJob {
  id: string;
  name: string;
  description: string | null;
  model: string;
  variant: string;
  params: {
    splitFrames: number;
    startFrame: number;
    endFrame: number;
  };
  monitored_videos: JSON;
  watched_videos: JSON;
  state: 'PENDING' | 'DONE' | 'STOPPED';
  number_of_permutations: number;
  permutations_processed: number;
  created_at: Date;
  finished_at: Date | null;
  finished_in: string | null;
  gpu: boolean;
}

export type AiJobs = AiJob[];

export type AiJobPost = Omit<AiJob, 'id' | 'createdAt'>;
