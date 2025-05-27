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

@Entity('ai_jobs_runs')
export class AiJobsRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @Index()
  @Column({ type: 'uuid', name: 'job_id', nullable: false })
  jobId: string;

  @ManyToOne(() => AiJob, (job) => job.runs, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({ name: 'job_id' })
  aiJob: AiJob;

  @Column({ type: 'bigint', name: 'comparisons_to_process', nullable: false })
  comparisonsToProcess: number;

  @Column({
    type: 'bigint',
    name: 'comparisons_processed',
    default: 0,
    nullable: false,
  })
  comparisonsProcessed: number;

  @Column({
    type: 'bigint',
    name: 'comparisons_failed',
    default: 0,
    nullable: false,
  })
  comparisonsFailed: number;

  @Column({ type: 'varchar', name: 'last_video_code', nullable: true })
  lastVideoCode: string | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'last_published_date',
    nullable: true,
  })
  lastPublishedDate: Date | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'started_at',
    nullable: true,
  })
  startedAt: Date | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'finished_at',
    nullable: true,
  })
  finishedAt: Date | null;

  @Column({
    type: 'varchar',
    name: 'state',
    nullable: false,
  })
  state: string;

  @Column({
    type: 'bigint',
    name: 'warnings_count',
    default: 0,
    nullable: false,
  })
  warningsCount: number;

  @Column({ type: 'real', name: 'estimated_cost', default: 0, nullable: false })
  estimatedCost: number;
}
