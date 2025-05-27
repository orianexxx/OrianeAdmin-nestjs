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

@Entity('ai_warnings')
export class AiWarning {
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

  @ManyToOne(() => AiJob, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: false,
  })
  @JoinColumn({ name: 'job_id' })
  aiJob: AiJob;

  @Column({ type: 'varchar', name: 'watched_video', nullable: false })
  watchedVideo: string;

  @Column({ type: 'text', name: 'warning_message', nullable: false })
  warningMessage: string;

  @Index()
  @Column({ type: 'uuid', name: 'job_run_id', nullable: true })
  jobRunId: string | null;

  @ManyToOne(() => AiJobsRun, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'job_run_id' })
  aiJobsRun?: AiJobsRun | null;
}
