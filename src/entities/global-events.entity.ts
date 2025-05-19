import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('global_events')
export class GlobalEvents {
  @PrimaryGeneratedColumn('increment')
  id: string;

  @Column({
    name: 'last_profile_collector_at',
    type: 'timestamp with time zone',
    nullable: false,
  })
  lastProfileCollectorAt: Date;

  @Column({
    name: 'last_acquisition_at',
    type: 'timestamp with time zone',
    nullable: false,
  })
  last_acquisition_at: Date;

  @Column({
    name: 'last_extraction_at',
    type: 'timestamp with time zone',
    nullable: false,
  })
  lastExtractionAt: Date;
}
