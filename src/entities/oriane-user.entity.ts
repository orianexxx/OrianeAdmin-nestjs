import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { InstaProfile } from './insta-profiles.entity';

export type UserPriority = 'low' | 'medium' | 'high';
export type AccountStatus =
  | 'Pending'
  | 'Checked'
  | 'Error'
  | 'Deactivated'
  | 'Unchecked';

@Entity('oriane_users')
export class OrianeUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    name: 'next_check_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  nextCheckAt: Date | null;

  @Column({ name: 'check_frequency', type: 'int' })
  checkFrequency: number;

  @Column({ name: 'priority', type: 'varchar', default: 'medium' })
  priority: UserPriority;

  @Column({ name: 'environment', type: 'text' })
  environment: string;

  @Column({
    name: 'last_cursor',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastCursor: Date | null;

  @Column({
    name: 'last_checked',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastChecked: Date | null;

  @Index('idx_username_oriane_users')
  @Column({ name: 'username', type: 'text', unique: true })
  username: string;

  @Index('idx_is_creator_oriane_users')
  @Column({ name: 'is_creator', type: 'boolean' })
  isCreator: boolean;

  @Index('idx_is_deactivated_oriane_users')
  @Column({ name: 'is_deactivated', type: 'boolean', default: false })
  isDeactivated: boolean;

  @Column({ name: 'state_error', type: 'boolean', default: false })
  stateError: boolean;

  @Column({ name: 'account_status', type: 'varchar' })
  accountStatus: AccountStatus;

  @Column({ name: 'error_message', type: 'text' })
  errorMessage: string;

  @Index('idx_is_watched_oriane_users')
  @Column({ name: 'is_watched', type: 'boolean', default: false })
  isWatched: boolean;

  @Column({
    name: 'first_fetched',
    type: 'timestamp with time zone',
    nullable: true,
  })
  firstFetched: Date | null;

  @Index('idx_created_at_oriane_users')
  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'last_fetched',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastFetched: Date | null;

  @OneToMany(() => InstaProfile, (instaProfile) => instaProfile.orianeUser)
  instaProfiles: InstaProfile[];
}
