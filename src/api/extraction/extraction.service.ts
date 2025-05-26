// import {
//   Injectable,
//   OnModuleInit,
//   HttpException,
//   HttpStatus,
//   Logger,
// } from '@nestjs/common';
// import { ConfigService } from '@nestjs/config';
// import { AwsSqsService } from '../../aws/aws.sqs.service';
// import { SupabaseService } from '../../database/supabase.service';
// import { SupabaseClient } from '@supabase/supabase-js';

// @Injectable()
// export class ExtractionService implements OnModuleInit {
//   private readonly logger = new Logger(ExtractionService.name);
//   private readonly supabase: SupabaseClient;
//   private readonly awsSqs: AwsSqsService;
//   private readonly dbBatchSize: number;
//   private readonly sqsBatchSize: number;

//   constructor(
//     private readonly dbService: SupabaseService,
//     private readonly config: ConfigService,
//   ) {
//     this.supabase = this.dbService.getClient();
//     this.dbBatchSize = this.config.get<number>('DB_BATCH_SIZE', 1000);
//     this.sqsBatchSize = this.config.get<number>('SQS_BATCH', 100);

//     const queueUrl = this.config.get<string>('AWS_SQS_FRAMES_URL');
//     if (!queueUrl) {
//       throw new Error('Missing AWS_SQS_EXTRACT_URL in environment');
//     }
//     this.awsSqs = new AwsSqsService(this.config, queueUrl);
//   }

//   async onModuleInit() {
//     await this.awsSqs.onModuleInit();
//   }

//   /**
//    * Verify a code exists in insta_content.
//    */
//   async verifyCodeExists(code: string): Promise<boolean> {
//     try {
//       const { data, error } = await this.supabase
//         .from('insta_content')
//         .select('code', { head: true, count: 'exact' })
//         .eq('code', code);
//       if (error) {
//         this.logger.error(`verifyCodeExists supabase error: ${error.message}`);
//         throw error;
//       }
//       return (data as any)?.length === 1;
//     } catch (err) {
//       await this.recordError(code, `verifyCodeExists error: ${err.message}`);
//       throw new HttpException(
//         'Error verifying code existence',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//   }

//   /**
//    * Verify a code has already been extracted.
//    */
//   async verifyExtractionByCode(code: string): Promise<boolean> {
//     try {
//       const { data, error } = await this.supabase
//         .from('insta_content')
//         .select('is_extracted')
//         .eq('code', code)
//         .maybeSingle();
//       if (error) {
//         this.logger.error(
//           `verifyExtractionByCode supabase error: ${error.message}`,
//         );
//         throw error;
//       }
//       return data?.is_extracted === true;
//     } catch (err) {
//       await this.recordError(
//         code,
//         `verifyExtractionByCode error: ${err.message}`,
//       );
//       throw new HttpException(
//         'Error verifying extraction status',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//   }

//   /**
//    * Send a single code to SQS for extraction.
//    */
//   async extractVideosByCode(
//     code: string,
//     platform = 'instagram',
//   ): Promise<{ status: string; message: string }> {
//     const errors: Array<{ code: string; error: string }> = [];
//     try {
//       if (!(await this.verifyCodeExists(code))) {
//         throw new HttpException('Code not found', HttpStatus.NOT_FOUND);
//       }

//       await this.awsSqs.sendMessage({ items: [{ platform, code }] });
//       return { status: 'success', message: `Extraction started for ${code}` };
//     } catch (err) {
//       const msg =
//         err instanceof HttpException
//           ? (err.getResponse() as string)
//           : `extractVideosByCode error: ${err.message}`;
//       this.logger.error(msg);
//       errors.push({ code, error: msg });
//       await this.insertErrors(errors);
//       throw new HttpException(
//         'Error dispatching extraction job',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//   }

//   /**
//    * Fetches all rows needing extraction and dispatches them in SQSBATCH‐sized messages.
//    */
//   async extractAllVideos(): Promise<{
//     message: string;
//     total: number;
//     dispatched: number;
//   }> {
//     const errors: Array<{ code: string; error: string }> = [];
//     let totalSent = 0;
//     // 1) count
//     const { count, error: countErr } = await this.supabase
//       .from('insta_content')
//       .select('code', { head: true, count: 'exact' })
//       .eq('is_downloaded', true)
//       .eq('is_extracted', false);
//     if (countErr) {
//       this.logger.error(`count supabase error: ${countErr.message}`);
//       throw new HttpException(
//         'Error fetching total count',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//     const totalToProcess = count ?? 0;
//     if (totalToProcess === 0) {
//       return { message: 'No new content to extract', total: 0, dispatched: 0 };
//     }
//     // 2) paginate thru DB
//     for (let offset = 0; offset < totalToProcess; offset += this.dbBatchSize) {
//       const { data, error } = await this.supabase
//         .from('insta_content')
//         .select('code')
//         .eq('is_downloaded', true)
//         .eq('is_extracted', false)
//         .range(offset, offset + this.dbBatchSize - 1);
//       if (error) {
//         this.logger.error(
//           `fetch batch supabase error @${offset}: ${error.message}`,
//         );
//         throw new HttpException(
//           'Error fetching content batch',
//           HttpStatus.INTERNAL_SERVER_ERROR,
//         );
//       }
//       if (!data?.length) break;
//       // 3) chunk into SQS_BATCH
//       const codes = data.map((r) => r.code);
//       for (let i = 0; i < codes.length; i += this.sqsBatchSize) {
//         const chunk = codes.slice(i, i + this.sqsBatchSize);
//         try {
//           await this.awsSqs.sendMessage({
//             items: chunk.map((code) => ({ platform: 'instagram', code })),
//           });
//           totalSent += chunk.length;
//         } catch (err) {
//           const msg = `SQS sendMessage failed for [${chunk.join(',')}]: ${err.message}`;
//           this.logger.error(msg);
//           chunk.forEach((code) => errors.push({ code, error: msg }));
//         }
//       }
//     }
//     // 4) update last_extraction_at
//     const { error: updateErr } = await this.supabase
//       .from('global_events')
//       .update({ last_extraction_at: new Date().toISOString() })
//       .eq('id', 0);
//     if (updateErr) {
//       const msg = `update last_extraction_at failed: ${updateErr.message}`;
//       this.logger.error(msg);
//       errors.push({ code: null, error: msg });
//     }
//     // 5) record all errors
//     if (errors.length) {
//       await this.insertErrors(errors);
//     }
//     return {
//       message: `Extraction started for ${totalSent} items`,
//       total: totalToProcess,
//       dispatched: totalSent,
//     };
//   }

//   /**
//    * Inserts one or more rows into extraction_errors.
//    */
//   private async insertErrors(
//     errors: Array<{ code: string | null; error: string }>,
//   ): Promise<void> {
//     try {
//       await this.supabase.from('extraction_errors').insert(
//         errors.map((e) => ({
//           code: e.code,
//           error: e.error,
//           created_at: new Date().toISOString(),
//         })),
//       );
//     } catch (err) {
//       this.logger.error(`Failed to persist extraction_errors: ${err.message}`);
//       // don't throw further, we don't want to block the main flow
//     }
//   }

//   /**
//    * Convenience wrapper to record a single error immediately.
//    */
//   private async recordError(code: string, message: string): Promise<void> {
//     await this.insertErrors([{ code, error: message }]);
//   }

//   /**
//    * Fetch extraction progress via RPC.
//    */
//   async getExtractionProgress() {
//     try {
//       const { data, error } = await this.supabase.rpc('extraction_progress');
//       if (error) throw error;
//       const { total, downloaded, extracted, embedded } = data as any;
//       const pct = (n: number) =>
//         total > 0 ? Math.round((n / total) * 10000) / 100 : 0;
//       return {
//         total,
//         downloaded,
//         extracted,
//         embedded,
//         download_progress: pct(downloaded),
//         extraction_progress: pct(extracted),
//         embeddings_progress: pct(embedded),
//       };
//     } catch (err) {
//       this.logger.error(`getExtractionProgress error: ${err.message}`);
//       throw new HttpException(
//         'Error fetching extraction progress',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//   }

//   /**
//    * Get the last extraction timestamp.
//    */
//   async getLastExtractionTimestamp(): Promise<string | null> {
//     const { data, error } = await this.supabase
//       .from('global_events')
//       .select('last_extraction_at')
//       .eq('id', 0)
//       .single();
//     if (error) {
//       this.logger.error(`getLastExtractionTimestamp error: ${error.message}`);
//       throw new HttpException(
//         'Error fetching last extraction timestamp',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//     return data?.last_extraction_at ?? null;
//   }
// }
