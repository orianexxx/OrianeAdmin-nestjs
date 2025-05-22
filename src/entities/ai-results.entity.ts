import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiJob } from './ai-jobs.entity';
import { AiJobsRun } from './ai-jobs-run.entity';

@Entity('ai_results')
export class AiResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'job_id' })
  jobId: string;

  @ManyToOne(() => AiJob, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'job_id' })
  aiJob?: AiJob;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;

  @Column({ type: 'varchar', name: 'monitored_video' })
  monitoredVideo: string;

  @Column({ type: 'varchar', name: 'watched_video' })
  watchedVideo: string;

  @Column({ type: 'real', name: 'avg_similarity' })
  avgSimilarity: number;

  @Column({ type: 'real', name: 'processed_in_secs' })
  processedInSecs: number;

  @Column({ type: 'jsonb', name: 'frame_results' })
  frameResults: Array<{ frame_number: number; similarity: number }>;

  @Column({ type: 'real', name: 'max_similarity' })
  maxSimilarity: number;

  @Column({ type: 'varchar' })
  model: string;

  @Column({ type: 'real' })
  similarity: number;

  @Column({ type: 'real', name: 'std_similarity' })
  stdSimilarity: number;

  @Index()
  @Column({ type: 'uuid', name: 'job_run_id' })
  jobRunId: string;

  @ManyToOne(() => AiJobsRun, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'job_run_id' })
  aiJobsRun?: AiJobsRun;
}
