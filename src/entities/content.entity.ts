import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { ExtractionError } from './extraction-errors.entity';
import { InstaProfile } from './insta-profiles.entity';

@Entity('insta_content')
@Index('insta_content_caption_trgm_idx', { synchronize: false })
@Index('insta_content_username_trgm_idx', { synchronize: false })
@Index('idx_insta_content_monitored_by_trgm', { synchronize: false })
@Index('idx_insta_content_code_trgm', { synchronize: false })
export class InstaContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'varchar',
    length: 255,
    name: 'media_id',
    nullable: false,
    unique: true,
  })
  mediaId: string;

  @Column({ type: 'varchar', length: 255, name: 'user_id', nullable: false })
  userId: string;

  @ManyToOne(() => InstaProfile, (profile) => profile.contents, {
    nullable: true,
  })
  @JoinColumn({ name: 'user_id', referencedColumnName: 'userId' })
  instaProfile: InstaProfile;

  @Index('idx_insta_content_username_trgm', { synchronize: false })
  @Column({ type: 'varchar', length: 255, name: 'username', nullable: false })
  username: string;

  @Column({
    type: 'varchar',
    length: 50,
    name: 'status',
    nullable: true,
    default: 'active',
  })
  status: string | null;

  @Index('insta_content_code_key', { unique: true })
  @Column({ type: 'varchar', length: 255, name: 'code', nullable: false })
  code: string;

  @Index('idx_insta_content_caption_trgm', { synchronize: false })
  @Column({ type: 'text', name: 'caption', nullable: true })
  caption?: string | null;

  @Index('idx_insta_content_created_at')
  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @Index('idx_insta_content_publish_date')
  @Column({
    name: 'publish_date',
    type: 'timestamp with time zone',
    nullable: false,
  })
  publishDate: Date;

  @Index('idx_insta_content_is_monitored')
  @Column({
    name: 'is_monitored',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  isMonitored: boolean | null;

  @Index('idx_insta_content_is_watched')
  @Column({
    name: 'is_watched',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  isWatched: boolean | null;

  @Column({
    name: 'ig_play_count',
    type: 'integer',
    nullable: true,
    default: 0,
  })
  igPlayCount: number | null;

  @Column({
    name: 'reshare_count',
    type: 'integer',
    nullable: true,
    default: 0,
  })
  reshareCount: number | null;

  @Column({
    name: 'comment_count',
    type: 'integer',
    nullable: true,
    default: 0,
  })
  commentCount: number | null;

  @Column({ name: 'like_count', type: 'integer', nullable: true, default: 0 })
  likeCount: number | null;

  @Column({ name: 'video_url', type: 'varchar', nullable: true })
  videoUrl?: string | null;

  @Index('idx_insta_content_is_extracted')
  @Column({
    name: 'is_extracted',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  isExtracted: boolean | null;

  @Column({
    name: 'is_removed',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  isRemoved: boolean | null;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl?: string | null;

  @Column({
    name: 'coauthor_producers',
    type: 'text',
    array: true,
    nullable: true,
    default: () => "'{}'",
  })
  coauthorProducers?: string[] | null;

  @Column({
    name: 'last_refreshed_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastRefreshedAt?: Date | null;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamp with time zone',
    nullable: true,
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt?: Date | null;

  @Index('idx_insta_content_monitored_by_trgm', { synchronize: false })
  @Column({
    name: 'monitored_by',
    type: 'text',
    array: true,
    nullable: true,
    default: () => "'{}'",
  })
  monitoredBy?: string[] | null;

  @Column({ name: 'search_text', type: 'text', nullable: true })
  searchText?: string | null;

  @Column({
    name: 'is_downloaded',
    type: 'boolean',
    nullable: false,
    default: true,
  })
  isDownloaded: boolean;

  @Column({ name: 'duration', type: 'real', nullable: true })
  duration?: number | null;

  @Column({
    name: 'is_embedded',
    type: 'boolean',
    nullable: false,
    default: false,
  })
  isEmbedded: boolean;

  @Column({ name: 'frames', type: 'integer', nullable: true })
  frames?: number | null;

  @Column({
    name: 'is_cropped',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  isCropped: boolean | null;

  @OneToMany(() => ExtractionError, (errorLog) => errorLog.relatedContent)
  errors: ExtractionError[];
}
