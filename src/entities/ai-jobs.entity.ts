import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { AiJobsRun } from './ai-jobs-run.entity';

@Entity('ai_jobs')
export class AiJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @Column({ type: 'varchar', name: 'model', nullable: false })
  model: string;

  @Column({ type: 'boolean', name: 'use_gpu', default: false, nullable: false })
  useGpu: boolean;

  @Index('idx_ai_jobs_monitored_video')
  @Column({ type: 'varchar', name: 'monitored_video', nullable: false })
  monitoredVideo: string;

  @Column({
    name: 'published_date',
    type: 'timestamp with time zone',
    nullable: false,
  })
  publishedDate: Date;

  @Column({
    name: 'threshold',
    type: 'real',
    default: 0.5,
    nullable: false,
  })
  threshold: number;

  @OneToMany(() => AiJobsRun, (run) => run.aiJob, {
    // cascade: true, // Define cascade behavior if needed (e.g., if deleting an AiJob should delete its AiJobsRuns)
    // eager: false,  // Default is lazy loading
  })
  runs: AiJobsRun[];
}
