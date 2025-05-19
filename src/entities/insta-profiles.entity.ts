import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { InstaContent } from './content.entity';
import { OrianeUser } from './oriane-user.entity';

@Entity('insta_profiles')
export class InstaProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'username', type: 'varchar', unique: true })
  username: string;

  @Column({ name: 'platform', type: 'varchar', nullable: true })
  platform: string;

  @Column({ name: 'is_verified', type: 'boolean', nullable: true })
  isVerified: boolean;

  @Column({ type: 'text', nullable: true })
  biography: string;

  @Column({ name: 'profile_pic', type: 'text', nullable: true })
  profilePic: string;

  @Column({ name: 'followers_count', type: 'integer', nullable: true })
  followersCount: number;

  @Column({ name: 'following_count', type: 'integer', nullable: true })
  followingCount: number;

  @Column({ name: 'created_at', type: 'timestamp', nullable: true })
  createdAt: Date;

  @Column({ name: 'updated_at', type: 'timestamp', nullable: true })
  updatedAt: Date;

  @Column({ name: 'engagement_rate', type: 'double precision', nullable: true })
  engagementRate: number;

  @Column({ name: 'average_likes', type: 'integer', nullable: true })
  averageLikes: number;

  @Column({ name: 'average_comments', type: 'integer', nullable: true })
  averageComments: number;

  @Column({ name: 'account_type', type: 'varchar', nullable: true })
  accountType: string;

  @Column({ name: 'is_business_account', type: 'boolean', nullable: true })
  isBusinessAccount: boolean;

  @Column({ name: 'category', type: 'varchar', nullable: true })
  category: string;

  @Column({ name: 'external_url', type: 'text', nullable: true })
  externalUrl: string;

  @Column({ name: 'public_email', type: 'varchar', nullable: true })
  publicEmail: string;

  @Column({ name: 'last_post_date', type: 'timestamp', nullable: true })
  lastPostDate: Date;

  @Column({ name: 'account_ref', type: 'varchar', nullable: true })
  accountRef: string;

  @Column({ name: 'last_updated', type: 'timestamp', nullable: true })
  lastUpdated: Date;

  @Column({ name: 'is_tracked', type: 'boolean', nullable: true })
  isTracked: boolean;

  @Column({ name: 'is_onboarded', type: 'boolean', nullable: true })
  isOnboarded: boolean;

  @Column({ name: 'full_name', type: 'varchar', nullable: true })
  fullName: string;

  @Column({ name: 'is_private', type: 'boolean', nullable: true })
  isPrivate: boolean;

  @Column({ name: 'media_count', type: 'integer', nullable: true })
  mediaCount: number;

  @ManyToOne(() => OrianeUser, { nullable: true })
  @JoinColumn({ name: 'oriane_user_id' })
  orianeUser: OrianeUser;

  @Column({
    name: 'oriane_user_id',
    type: 'uuid',
    nullable: true,
    unique: true,
  })
  orianeUserId: string;

  @Column({ name: 'user_id', type: 'varchar', nullable: true, unique: true })
  userId: string;

  @OneToMany(() => InstaContent, (content) => content.instaProfile)
  contents: InstaContent[];
}
