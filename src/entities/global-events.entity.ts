import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('global_events')
export class GlobalEvent {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: number;

  @Column({
    name: 'last_profile_collector_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  lastProfileCollectorAt: Date;

  @Column({
    name: 'last_acquisition_at',
    type: 'timestamp with time zone',
    nullable: false,
    default: () => 'CURRENT_TIMESTAMP',
  })
  lastAcquisitionAt: Date;

  @Column({
    name: 'last_extraction_at',
    type: 'timestamp with time zone',
    nullable: false,
    default: () => 'CURRENT_TIMESTAMP',
  })
  lastExtractionAt: Date;
}
