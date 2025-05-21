// src/ai-results/entities/ai-result.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiJob } from './ai-jobs.entity'; // Adjust path
import { AiJobsRun } from './ai-jobs-run.entity'; // Adjust path

@Entity('ai_results') // Database table name from your screenshot
export class AiResult {
  @PrimaryGeneratedColumn('uuid') // Matches: id (uuid)
  id: string;

  @Index() // Foreign keys are good candidates for indexing
  @Column({ type: 'uuid', name: 'job_id' }) // Matches: job_id (uuid)
  jobId: string;

  // Optional: Define relations if you want to navigate from AiResult to AiJob/AiJobsRun
  @ManyToOne(() => AiJob, { onDelete: 'SET NULL', nullable: true }) // Or 'CASCADE', 'NO ACTION'
  @JoinColumn({ name: 'job_id' })
  aiJob?: AiJob;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' }) // Matches: created_at (timestamp with time zone)
  createdAt: Date;

  @Column({ type: 'varchar', name: 'monitored_video' }) // Matches: monitored_video (character varying)
  monitoredVideo: string;

  @Column({ type: 'varchar', name: 'watched_video' }) // Matches: watched_video (character varying)
  watchedVideo: string;

  @Column({ type: 'real', name: 'avg_similarity' }) // Matches: avg_similarity (real)
  avgSimilarity: number;

  @Column({ type: 'real', name: 'processed_in_secs' }) // Matches: processed_in_secs (real)
  processedInSecs: number;

  @Column({ type: 'jsonb', name: 'frame_results' }) // Matches: frame_results (jsonb)
  frameResults: Array<{ frame_number: number; similarity: number }>; // Define a more specific type if possible

  @Column({ type: 'real', name: 'max_similarity' }) // Matches: max_similarity (real)
  maxSimilarity: number;

  @Column({ type: 'varchar' }) // Matches: model (character varying)
  model: string;

  @Column({ type: 'real' }) // Matches: similarity (real)
  similarity: number;

  @Column({ type: 'real', name: 'std_similarity' }) // Matches: std_similarity (real)
  stdSimilarity: number;

  @Index() // Foreign keys are good candidates for indexing
  @Column({ type: 'uuid', name: 'job_run_id' }) // Matches: job_run_id (uuid)
  jobRunId: string;

  @ManyToOne(() => AiJobsRun, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'job_run_id' })
  aiJobsRun?: AiJobsRun;
}
