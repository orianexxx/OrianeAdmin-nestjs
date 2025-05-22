import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity('global_events')
export class GlobalEvent {
  @PrimaryColumn({ type: 'bigint' })
  id: number;

  @Column({
    name: 'last_profile_collector_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastProfileCollectorAt: Date | null;

  @Column({
    name: 'last_acquisition_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastAcquisitionAt: Date | null;

  @Column({
    name: 'last_extraction_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastExtractionAt: Date | null;
}
