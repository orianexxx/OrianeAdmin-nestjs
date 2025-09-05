import * as fs from 'fs';
import { join } from 'path';
import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DatabaseService } from './database.service';
import { OrianeUser } from '../entities/oriane-user.entity';
import { InstaProfile } from '../entities/insta-profiles.entity';
import { InstaContent } from '../entities/content.entity';
import { GlobalEvent } from '../entities/global-events.entity';
import { ExtractionError } from '../entities/extraction-errors.entity';
import { AiError } from '../entities/ai-errors.entity';
import { AiWarning } from '../entities/ai-warnings.entity';
import { AiJob } from '../entities/ai-jobs.entity';
import { AiJobsRun } from '../entities/ai-jobs-run.entity';
import { AiResult } from '../entities/ai-results.entity';
import { SearchAccountJob } from '../entities/search-account-job.entity';
import { SearchAccountResult } from '../entities/search-account-result.entity';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: +configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_NAME'),
        entities: [
          OrianeUser,
          InstaProfile,
          InstaContent,
          GlobalEvent,
          ExtractionError,
          AiError,
          AiWarning,
          AiJob,
          AiJobsRun,
          AiResult,
          SearchAccountJob,
          SearchAccountResult,
        ],
        synchronize: false,
        ssl:
          configService.get<string>('NODE_ENV') === 'production'
            ? {
                rejectUnauthorized: true,
                ca: fs
                  .readFileSync(
                    join(__dirname, '../../certs/aws-rds-global.pem'),
                  )
                  .toString(),
              }
            : {
                rejectUnauthorized: false,
              },
      }),
    }),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, TypeOrmModule],
})
export class DatabaseModule {}
