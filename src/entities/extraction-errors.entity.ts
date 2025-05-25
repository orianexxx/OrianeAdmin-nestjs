import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { InstaContent } from './content.entity';

@Entity('extraction_errors')
export class ExtractionError {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
    nullable: false,
  })
  createdAt: Date;

  @Index()
  @Column({ type: 'varchar', name: 'code', nullable: false })
  code: string;

  @Column({ type: 'text', name: 'error', nullable: false })
  error: string;

  @ManyToOne(() => InstaContent, (instaContent) => instaContent.errors, {
    nullable: false,
  })
  @JoinColumn({ name: 'code', referencedColumnName: 'code' })
  relatedContent: InstaContent;
}
