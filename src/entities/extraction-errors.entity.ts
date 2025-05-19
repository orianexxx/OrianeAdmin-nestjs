import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { InstaContent } from './content.entity';

@Entity('extraction_errors')
export class ExtractionError {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ type: 'timestamp with time zone' })
  created_at: Date;

  @Column({ type: 'varchar', nullable: false })
  code: string;

  @Column({ type: 'text', nullable: false })
  error: string;

  @ManyToOne(() => InstaContent, (instaContent) => instaContent.errors, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'code', referencedColumnName: 'code' })
  relatedContent: InstaContent;
}
