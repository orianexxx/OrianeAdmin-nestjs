export interface AiError {
  id: string;
  job_id: string;
  created_at: Date;
  video: string;
}

export type AiErrors = AiError[];

export type AiErrorPost = Omit<AiError, 'id' | 'createdAt'>;
