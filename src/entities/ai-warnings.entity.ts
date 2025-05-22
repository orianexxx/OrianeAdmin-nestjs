// src/ai-warnings/entities/ai-warning.entity.ts (or your preferred path)
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiJob } from '../entities/ai-jobs.entity';
import { AiJobsRun } from '..//entities/ai-jobs-run.entity';

@Entity('ai_warnings') // Table name
export class AiWarning {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @Index()
  @Column({ type: 'uuid', name: 'job_id', nullable: true })
  jobId: string | null;

  @ManyToOne(() => AiJob, { onDelete: 'SET NULL', nullable: true }) // Relationship to AiJob
  @JoinColumn({ name: 'job_id' }) // Specifies the FK column
  aiJob?: AiJob | null;

  @Column({ type: 'varchar', name: 'watched_video', nullable: true })
  watchedVideo: string | null;

  @Column({ type: 'text', name: 'warning_message', nullable: true }) // Assuming column name is warning_message
  warningMessage: string | null;

  @Index()
  @Column({ type: 'uuid', name: 'job_run_id', nullable: true })
  jobRunId: string | null;

  @ManyToOne(() => AiJobsRun, { onDelete: 'SET NULL', nullable: true }) // Relationship to AiJobsRun
  @JoinColumn({ name: 'job_run_id' }) // Specifies the FK column
  aiJobsRun?: AiJobsRun | null;
}
