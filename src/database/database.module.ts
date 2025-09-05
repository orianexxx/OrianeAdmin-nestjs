import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { join } from 'path';
import * as fs from 'fs';
import { DatabaseService } from './database.service';
import { OrianeUser } from 'src/entities/oriane-user.entity';
import { InstaProfile } from 'src/entities/insta-profiles.entity';
import { InstaContent } from 'src/entities/content.entity';
import { GlobalEvent } from 'src/entities/global-events.entity';
import { ExtractionError } from 'src/entities/extraction-errors.entity';
import { AiError } from 'src/entities/ai-errors.entity';
import { AiWarning } from 'src/entities/ai-warnings.entity';
import { AiJob } from 'src/entities/ai-jobs.entity';
import { AiJobsRun } from 'src/entities/ai-jobs-run.entity';
import { AiResult } from 'src/entities/ai-results.entity';
import { SearchAccountJob } from 'src/entities/search-account-job.entity';
import { SearchAccountResult } from 'src/entities/search-account-result.entity';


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
