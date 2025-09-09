import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { SearchAccountResult } from './search-account-result.entity';

export enum SearchAccountJobStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('search_account_jobs')
export class SearchAccountJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  updatedAt: Date;

  @Index('idx_search_account_jobs_status')
  @Column({
    type: 'enum',
    enum: SearchAccountJobStatus,
    default: SearchAccountJobStatus.PENDING,
    nullable: false,
  })
  status: SearchAccountJobStatus;

  @Column({ type: 'text', array: true, nullable: false })
  keywords: string[];

  @Column({ type: 'int', name: 'total_keywords', nullable: false })
  totalKeywords: number;

  @Column({ type: 'int', name: 'processed_keywords', default: 0, nullable: false })
  processedKeywords: number;

  @Column({ type: 'int', name: 'total_found_accounts', default: 0, nullable: false })
  totalFoundAccounts: number;

  @Column({ type: 'int', name: 'filtered_accounts', default: 0, nullable: false })
  filteredAccounts: number;

  @Column({ type: 'varchar', name: 'csv_file_url', nullable: true })
  csvFileUrl: string;

  @Column({ type: 'varchar', name: 'error_message', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', name: 'job_data', nullable: true, select: false })
  jobData: any;

  @Column({
    name: 'started_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  startedAt: Date;

  @Column({
    name: 'completed_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  completedAt: Date;

  @OneToMany(() => SearchAccountResult, (result) => result.job, {
    cascade: true,
  })
  results: SearchAccountResult[];
}
