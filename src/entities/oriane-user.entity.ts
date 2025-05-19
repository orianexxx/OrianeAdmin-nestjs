import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { InstaProfile } from './insta-profiles.entity';

@Entity('oriane_users')
export class OrianeUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    name: 'next_check_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  nextCheckAt: Date;

  @Column({ name: 'check_frequency', type: 'int' })
  checkFrequency: number;

  @Column({ name: 'priority', type: 'varchar', nullable: true })
  priority: string;

  @Column({ name: 'environment', type: 'text' })
  environment: string;

  @Column({
    name: 'last_cursor',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastCursor: Date;

  @Column({
    name: 'last_checked',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastChecked: Date;

  @Column({ name: 'username', type: 'text', unique: true })
  username: string;

  @Column({ name: 'is_creator', type: 'boolean' })
  isCreator: boolean;

  @Column({ name: 'is_deactivated', type: 'boolean', nullable: true })
  isDeactivated: boolean;

  @Column({ name: 'state_error', type: 'boolean', nullable: true })
  stateError: boolean;

  @Column({ name: 'account_status', type: 'varchar', nullable: true })
  accountStatus: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'is_watched', type: 'boolean' })
  isWatched: boolean;

  @Column({
    name: 'first_fetched',
    type: 'timestamp with time zone',
    nullable: true,
  })
  firstFetched: Date;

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
  lastFetched: Date;

  @OneToMany(() => InstaProfile, (instaProfile) => instaProfile.orianeUser)
  instaProfiles: InstaProfile[];
}
