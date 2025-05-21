import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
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
  })
  createdAt: Date;

  @Column({ type: 'uuid', name: 'job_id' })
  jobId: string;

  @ManyToOne(() => AiJob, (job) => job.id, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'job_id' })
  aiJob: AiJob;

  @Column({ type: 'bigint', name: 'comparisons_to_process', default: 0 }) // Coincide con comparisons_to_process (bigint)
  comparisonsToProcess: number; // TypeORM maneja la conversión de bigint a number si está dentro del rango seguro de JS, o a string si es necesario.

  @Column({ type: 'bigint', name: 'comparisons_processed', default: 0 }) // Coincide con comparisons_processed (bigint)
  comparisonsProcessed: number;

  @Column({ type: 'bigint', name: 'comparisons_failed', default: 0 }) // Coincide con comparisons_failed (bigint)
  comparisonsFailed: number;

  @Column({ type: 'varchar', name: 'last_video_code', nullable: true }) // Coincide con last_video_code (character varying)
  lastVideoCode: string | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'last_published_date',
    nullable: true,
  }) // Coincide con last_published_date (timestamp with time zone)
  lastPublishedDate: Date | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'started_at',
    nullable: true,
  }) // Coincide con started_at (timestamp with time zone)
  startedAt: Date | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'finished_at',
    nullable: true,
  }) // Coincide con finished_at (timestamp with time zone)
  finishedAt: Date | null;

  @Column({
    type: 'varchar',
    name: 'state',
    nullable: true,
    default: 'PENDING',
  }) // Coincide con state (character varying)
  state: string | null;

  @Column({ type: 'bigint', name: 'warnings_count', default: 0 }) // Coincide con warnings_count (bigint)
  warningsCount: number;

  @Column({ type: 'real', name: 'estimated_cost', nullable: true }) // Coincide con estimated_cost (real)
  estimatedCost: number | null;
}
