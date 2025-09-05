import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

async function createSearchAccountTables() {
  const logger = new Logger('CreateSearchAccountTables');
  
  try {
    logger.log('🚀 Starting database migration for search account tables...');
    
    const app = await NestFactory.createApplicationContext(AppModule);
    const databaseService = app.get(DatabaseService);
    
    // Check if tables already exist
    logger.log('📋 Checking if search_account_jobs table exists...');
    const jobTableExists = await databaseService.executeQuery(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_name = 'search_account_jobs' 
      AND table_schema = 'public';
    `);
    
    const resultTableExists = await databaseService.executeQuery(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_name = 'search_account_results' 
      AND table_schema = 'public';
    `);
    
    if (jobTableExists.length > 0 && resultTableExists.length > 0) {
      logger.log('✅ Search account tables already exist, no migration needed');
      await app.close();
      return;
    }
    
    logger.log('🔧 Reading migration SQL file...');
    const migrationPath = path.join(__dirname, '..', 'migrations', 'create-search-account-tables.sql');
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    logger.log('🔧 Creating search account tables...');
    await databaseService.executeQuery(migrationSQL);
    
    logger.log('✅ Successfully created search account tables!');
    
    // Verify the tables were created
    logger.log('🔍 Verifying table creation...');
    const jobTableVerify = await databaseService.executeQuery(`
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'search_account_jobs' 
      AND table_schema = 'public'
      ORDER BY ordinal_position;
    `);
    
    const resultTableVerify = await databaseService.executeQuery(`
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'search_account_results' 
      AND table_schema = 'public'
      ORDER BY ordinal_position;
    `);
    
    logger.log(`✅ search_account_jobs table created with ${jobTableVerify.length} columns`);
    logger.log(`✅ search_account_results table created with ${resultTableVerify.length} columns`);
    
    await app.close();
    logger.log('🎉 Database migration completed successfully!');
    
  } catch (error) {
    logger.error('❌ Error running database migration:', error.message);
    logger.error(error.stack);
    process.exit(1);
  }
}

createSearchAccountTables();
