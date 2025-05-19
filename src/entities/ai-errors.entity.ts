import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { InstaContent } from './content.entity';

@Entity('ai_errors')
export class AiError {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'now()',
  })
  createdAt: Date;

  @Column({ name: 'job_id', type: 'uuid', nullable: false })
  jobId: string;

  @Column({ name: 'watched_video', type: 'varchar', nullable: false })
  watchedVideo: string;

  @Column({ name: 'error_message', type: 'text', nullable: false })
  error_message: string;

  @Column({ name: 'job_run_id', type: 'uuid', nullable: true })
  jobRunId: string;

  @ManyToOne(() => InstaContent, (instaContent) => instaContent.errors, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'job_id', referencedColumnName: 'id' })
  relatedContent: InstaContent;
}
