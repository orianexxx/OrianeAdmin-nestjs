import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { InstaContent } from './content.entity';
import { OrianeUser } from './oriane-user.entity';

@Entity('insta_profiles')
export class InstaProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('insta_profiles_username_key', { unique: true })
  @Column({ type: 'varchar', length: 255, name: 'username', nullable: false })
  username: string;

  @Column({ type: 'varchar', length: 255, name: 'platform', nullable: true })
  platform: string | null;

  @Column({ type: 'boolean', name: 'is_verified', nullable: true })
  isVerified: boolean | null;

  @Column({ type: 'text', nullable: true })
  biography: string | null;

  @Column({ name: 'profile_pic', type: 'text', nullable: true })
  profilePic: string | null;

  @Column({ name: 'followers_count', type: 'integer', nullable: true })
  followersCount: number | null;

  @Column({ name: 'following_count', type: 'integer', nullable: true })
  followingCount: number | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp without time zone',
    nullable: true,
  })
  createdAt: Date | null;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamp without time zone',
    nullable: true,
  })
  updatedAt: Date | null;

  @Column({ name: 'engagement_rate', type: 'double precision', nullable: true })
  engagementRate: number | null;

  @Column({ name: 'average_likes', type: 'integer', nullable: true })
  averageLikes: number | null;

  @Column({ name: 'average_comments', type: 'integer', nullable: true })
  averageComments: number | null;

  @Column({
    name: 'account_type',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  accountType: string | null;

  @Column({ name: 'is_business_account', type: 'boolean', nullable: true })
  isBusinessAccount: boolean | null;

  @Column({ name: 'category', type: 'varchar', length: 255, nullable: true })
  category: string | null;

  @Column({ name: 'external_url', type: 'text', nullable: true })
  externalUrl: string | null;

  @Column({
    name: 'public_email',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  publicEmail: string | null;

  @Column({
    name: 'last_post_date',
    type: 'timestamp without time zone',
    nullable: true,
  })
  lastPostDate: Date | null;

  @Column({ name: 'account_ref', type: 'varchar', length: 255, nullable: true })
  accountRef: string | null;

  @Column({
    name: 'last_updated',
    type: 'timestamp without time zone',
    nullable: true,
  })
  lastUpdated: Date | null;

  @Column({ name: 'is_tracked', type: 'boolean', nullable: true })
  isTracked: boolean | null;

  @Column({ name: 'is_onboarded', type: 'boolean', nullable: true })
  isOnboarded: boolean | null;

  @Column({ name: 'full_name', type: 'varchar', length: 255, nullable: true })
  fullName: string | null;

  @Column({ name: 'is_private', type: 'boolean', nullable: true })
  isPrivate: boolean | null;

  @Column({ name: 'media_count', type: 'integer', nullable: true })
  mediaCount: number | null;

  @Index('insta_profiles_oriane_user_id_key', { unique: true })
  @Column({ name: 'oriane_user_id', type: 'uuid', nullable: true })
  orianeUserId: string | null;

  @ManyToOne(() => OrianeUser, (orianeUser) => orianeUser.instaProfiles, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'oriane_user_id' })
  orianeUser: OrianeUser | null;

  @Index('idx_insta_profiles_user_id')
  @Index('insta_profiles_user_id_key', { unique: true })
  @Column({ name: 'user_id', type: 'varchar', nullable: true })
  userId: string | null;

  @OneToMany(() => InstaContent, (content) => content.instaProfile)
  contents: InstaContent[];
}
