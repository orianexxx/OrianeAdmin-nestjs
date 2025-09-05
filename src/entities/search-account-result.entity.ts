import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SearchAccountJob } from './search-account-job.entity';

@Entity('search_account_results')
export class SearchAccountResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @Index('idx_search_account_results_job_id')
  @Column({ type: 'uuid', name: 'job_id', nullable: false })
  jobId: string;

  @Column({ type: 'varchar', nullable: false })
  keyword: string;

  @Index('idx_search_account_results_username')
  @Column({ type: 'varchar', nullable: false })
  username: string;

  @Column({ type: 'varchar', name: 'user_pk', nullable: false })
  userPk: string;

  @Column({ type: 'varchar', name: 'full_name', nullable: true })
  fullName: string;

  @Column({ type: 'boolean', name: 'is_private', nullable: false })
  isPrivate: boolean;

  @Column({ type: 'varchar', name: 'profile_pic_url', nullable: true })
  profilePicUrl: string;

  @Column({ type: 'boolean', name: 'is_verified', nullable: false })
  isVerified: boolean;

  @Column({ type: 'int', name: 'media_count', nullable: false })
  mediaCount: number;

  @Column({ type: 'int', name: 'follower_count', nullable: false })
  followerCount: number;

  @Column({ type: 'int', name: 'following_count', nullable: false })
  followingCount: number;

  @Column({ type: 'text', nullable: true })
  biography: string;

  @Column({ type: 'varchar', name: 'external_url', nullable: true })
  externalUrl: string;

  @Column({ type: 'varchar', name: 'account_type', nullable: true })
  accountType: string;

  @Column({ type: 'boolean', name: 'is_business', nullable: false })
  isBusiness: boolean;

  @Column({ type: 'varchar', nullable: true })
  category: string;

  @Column({ type: 'boolean', name: 'passed_filter', default: false, nullable: false })
  passedFilter: boolean;

  @Column({ type: 'varchar', name: 'filter_reason', nullable: true })
  filterReason: string;

  @ManyToOne(() => SearchAccountJob, (job) => job.results, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'job_id' })
  job: SearchAccountJob;
}
