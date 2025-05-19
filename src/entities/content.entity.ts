import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { ExtractionError } from './extraction-errors.entity';
import { InstaProfile } from './insta-profiles.entity';

@Entity('insta_content')
export class InstaContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'media_id', type: 'varchar', nullable: false, unique: true })
  mediaId: string;

  @Column({ name: 'user_id', type: 'varchar', nullable: false })
  userId: string;

  @ManyToOne(() => InstaProfile, (profile) => profile.contents)
  @JoinColumn({ name: 'user_id', referencedColumnName: 'user_id' })
  instaProfile: InstaProfile;

  @Column({ name: 'username', type: 'varchar', nullable: false })
  username: string;

  @Column({ name: 'status', type: 'varchar', default: 'active' })
  status: string;

  @Column({ name: 'code', type: 'varchar', nullable: false, unique: true })
  code: string;

  @Column({ name: 'caption', type: 'text', nullable: true })
  caption?: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
    default: () => 'now()',
  })
  createdAt: Date;

  @Column({ name: 'publish_date', type: 'timestamp', nullable: false })
  publishDate: Date;

  @Column({ name: 'is_monitored', type: 'boolean', default: false })
  isMonitored: boolean;

  @Column({ name: 'is_watched', type: 'boolean', default: false })
  isWatched: boolean;

  @Column({ name: 'ig_play_count', type: 'int', default: 0 })
  igPlayCount: number;

  @Column({ name: 'reshare_count', type: 'int', default: 0 })
  reshareCount: number;

  @Column({ name: 'comment_count', type: 'int', default: 0 })
  commentCount: number;

  @Column({ name: 'like_count', type: 'int', default: 0 })
  likeCount: number;

  @Column({ name: 'video_url', type: 'varchar', nullable: true })
  videoUrl?: string;

  @Column({ name: 'is_extracted', type: 'boolean', default: false })
  isExtracted: boolean;

  @Column({ name: 'is_removed', type: 'boolean', default: false })
  isRemoved: boolean;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl?: string;

  @Column({
    name: 'coauthor_producers',
    type: 'text',
    nullable: true,
    array: true,
    default: [],
  })
  coauthorProducers?: string[];

  @Column({ name: 'last_refreshed', type: 'timestamp', nullable: true })
  lastRefreshed?: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', nullable: true })
  updatedAt?: Date;

  @Column({
    name: 'monitored_by',
    type: 'varchar',
    nullable: true,
    array: true,
    default: [],
  })
  monitoredBy?: string[];

  @Column({ name: 'search_text', type: 'text', nullable: true })
  searchText?: string;

  @Column({ name: 'is_downloaded', type: 'boolean', default: false })
  isDownloaded: boolean;

  @Column({ name: 'duration', type: 'float', nullable: true })
  duration?: number;

  @Column({ name: 'is_embedded', type: 'boolean', default: false })
  isEmbedded: boolean;

  @Column({ name: 'frames', type: 'int', nullable: true })
  frames?: number;

  @Column({ name: 'is_cropped', type: 'boolean', default: false })
  isCropped: boolean;

  @Column({ name: 'cropped', type: 'boolean', default: false })
  cropped: boolean;

  @OneToMany(() => ExtractionError, (errorLog) => errorLog.relatedContent)
  errors: ExtractionError[];
}
