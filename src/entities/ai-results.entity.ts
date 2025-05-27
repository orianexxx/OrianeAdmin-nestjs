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
import { InstaContent } from './content.entity';

@Entity('ai_results')
export class AiResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('idx_ai_results_job_id')
  @Column({ type: 'uuid', name: 'job_id', nullable: true })
  jobId: string | null;

  // Relation to AiJob
  @ManyToOne(() => AiJob, (job) => job.id, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'job_id' })
  aiJob?: AiJob | null;

  @Index('idx_ai_results_created_at')
  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @Index('idx_ai_results_monitored_video')
  @Column({ type: 'varchar', name: 'monitored_video', nullable: false })
  monitoredVideo: string;

  @ManyToOne(() => InstaContent, {
    onDelete: 'NO ACTION',
    onUpdate: 'NO ACTION',
  })
  @JoinColumn({ name: 'monitored_video', referencedColumnName: 'code' })
  monitoredInstaContent?: InstaContent;

  @Index('idx_ai_results_watched_video')
  @Column({ type: 'varchar', name: 'watched_video', nullable: false })
  watchedVideo: string;

  @ManyToOne(() => InstaContent, {
    onDelete: 'NO ACTION',
    onUpdate: 'NO ACTION',
  })
  @JoinColumn({ name: 'watched_video', referencedColumnName: 'code' })
  watchedInstaContent?: InstaContent;

  @Column({ type: 'real', name: 'avg_similarity', nullable: true })
  avgSimilarity: number | null;

  @Column({ type: 'real', name: 'processed_in_secs', nullable: true })
  processedInSecs: number | null;

  @Column({ type: 'jsonb', name: 'frame_results', nullable: true })
  frameResults: Array<{ frame_number: number; similarity: number }> | null;

  @Index('idx_ai_results_max_similarity')
  @Column({ type: 'real', name: 'max_similarity', nullable: true })
  maxSimilarity: number | null;

  @Column({
    type: 'varchar',
    name: 'model',
    nullable: false,
    default: 'FCM',
  })
  model: string;

  @Column({ type: 'real', nullable: false })
  similarity: number;

  @Column({ type: 'real', name: 'std_similarity', nullable: true })
  stdSimilarity: number | null;

  @Index()
  @Column({ type: 'uuid', name: 'job_run_id', nullable: true })
  jobRunId: string | null;

  @ManyToOne(() => AiJobsRun, (run) => run.id, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'job_run_id' })
  aiJobsRun?: AiJobsRun | null;
}
