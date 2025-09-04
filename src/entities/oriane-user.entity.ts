import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { InstaProfile } from './insta-profiles.entity';

export type UserPriority = 'low' | 'medium' | 'high';
export type AccountStatus =
  | 'Pending'
  | 'Active'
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

  @Column({ name: 'check_frequency', type: 'integer', nullable: false })
  checkFrequency: number;

  @Column({
    name: 'priority',
    type: 'varchar',
    nullable: true,
    default: 'medium',
  })
  priority: UserPriority | null;

  @Column({ name: 'environment', type: 'text', nullable: false })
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

  @Index('unique_username', { unique: true })
  @Index('idx_username_oriane_users')
  @Column({ name: 'username', type: 'text', nullable: false })
  username: string;

  @Index('idx_is_creator_oriane_users', { synchronize: false })
  @Column({
    name: 'is_creator',
    type: 'boolean',
    nullable: false,
    default: false,
  })
  isCreator: boolean;

  @Index('idx_oriane_users_is_deactivated')
  @Column({
    name: 'is_deactivated',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  isDeactivated: boolean | null;

  @Column({
    name: 'state_error',
    type: 'boolean',
    nullable: true,
    default: false,
  })
  stateError: boolean | null;

  @Column({
    name: 'account_status',
    type: 'varchar',
    length: 20,
    nullable: true,
    default: 'not checked',
  })
  accountStatus: AccountStatus | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @Index('idx_oriane_users_is_watched')
  @Column({
    name: 'is_watched',
    type: 'boolean',
    nullable: false,
    default: false,
  })
  isWatched: boolean;

  @Index('idx_oriane_users_first_fetched')
  @Column({
    name: 'first_fetched',
    type: 'timestamp with time zone',
    nullable: true,
  })
  firstFetched: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
  })
  // TODO: DDL says `created_at timestamp with time zone null default (now() AT TIME ZONE 'utc'::text)`.
  // If it truly can be null despite the DB default, `nullable: true` is correct.
  // @CreateDateColumn usually implies not null unless `nullable: true` is added.
  createdAt: Date | null;

  @Column({
    name: 'last_fetched',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastFetched: Date | null;

  // TEMPORARY: Commented out until database schema is updated
  // @Column({
  //   name: 'tags',
  //   type: 'text',
  //   array: true,
  //   nullable: true,
  //   default: '{}',
  // })
  // tags: string[] | null;

  @OneToMany(() => InstaProfile, (instaProfile) => instaProfile.orianeUser)
  instaProfiles: InstaProfile[];
}
