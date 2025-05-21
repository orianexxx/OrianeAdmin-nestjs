import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
import { AiJobsRun } from './ai-jobs-run.entity'; // Importa la entidad AiJobsRun
import { OneToMany } from 'typeorm'; // Asegúrate de importar OneToMany

@Entity('ai_jobs')
export class AiJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'now()',
  })
  createdAt: Date;

  @Column({ name: 'model', type: 'varchar', nullable: false })
  model: string;

  @Column({ name: 'use_gpu', type: 'boolean', nullable: false })
  useGpu: boolean;

  @Column({ name: 'monitored_video', type: 'varchar', nullable: false })
  monitoredVideo: string;

  @Column({
    name: 'published_date',
    type: 'timestamp with time zone',
    nullable: false,
  })
  publishDate: Date;

  @Column({ name: 'threshold', type: 'real', nullable: false })
  threshold: number;

  @Column({ name: 'state', type: 'varchar', nullable: false })
  status: string;

  @OneToMany(() => AiJobsRun, (run) => run.aiJob, {
    // eager: false, // Por defecto es false (lazy loading)
    // cascade: true // Opciones de cascada si las necesitas
  })
  runs: AiJobsRun[]; // Esta es la propiedad que parece estar causando el problema
}
