import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('ai_jobs_run')
export class AiJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'now()',
  })
  createdAt: Date;

  @Column({ name: 'model', type: 'varchar', nullable: false })
  model: string;

  @Column({ name: 'use_gpu', type: 'boolean', nullable: false })
  useGpu: boolean;

  @Column({ name: 'monitored_video', type: 'varchar', nullable: false })
  monitoredVideo: string;

  @Column({
    name: 'published_date',
    type: 'timestamp with time zone',
    nullable: false,
  })
  publishDate: Date;

  @Column({ name: 'threshold', type: 'real', nullable: false })
  threshold: number;
}
