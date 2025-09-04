import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { Logger } from '@nestjs/common';

async function addTagsColumn() {
  const logger = new Logger('AddTagsColumn');
  
  try {
    logger.log('🚀 Starting database fix for oriane_users table...');
    
    const app = await NestFactory.createApplicationContext(AppModule);
    const databaseService = app.get(DatabaseService);
    
    // Check if column already exists
    logger.log('📋 Checking if tags column exists...');
    const columnExists = await databaseService.executeQuery(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'oriane_users' 
      AND column_name = 'tags'
      AND table_schema = 'public';
    `);
    
    if (columnExists.length > 0) {
      logger.log('✅ tags column already exists, no changes needed');
    } else {
      logger.log('🔧 Adding tags column to oriane_users table...');
      
      await databaseService.executeQuery(`
        ALTER TABLE oriane_users 
        ADD COLUMN tags TEXT[] DEFAULT '{}'::TEXT[];
      `);
      
      logger.log('✅ Successfully added tags column!');
    }
    
    // Verify the fix
    logger.log('🔍 Verifying the table structure...');
    const tableInfo = await databaseService.executeQuery(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns 
      WHERE table_name = 'oriane_users' 
      AND column_name = 'tags'
      AND table_schema = 'public';
    `);
    
    if (tableInfo.length > 0) {
      logger.log('✅ tags column verified:', tableInfo[0]);
    } else {
      logger.error('❌ tags column still not found after adding it');
    }
    
    await app.close();
    logger.log('🎉 Database fix completed successfully!');
    
  } catch (error) {
    logger.error('❌ Error fixing database:', error.message);
    logger.error(error.stack);
    process.exit(1);
  }
}

// Run the fix
addTagsColumn();
