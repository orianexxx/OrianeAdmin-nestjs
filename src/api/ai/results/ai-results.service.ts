import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { SupabaseService } from '../../../database/supabase.service';
import type { AiResult, AiResultPost, AiResults } from './ai-results.interface';
import { readFileSync } from 'fs';
import * as path from 'path';

@Injectable()
export class AiResultsService {
  constructor(private readonly db: SupabaseService) {}

  async getAiResults(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    let query = this.db
      .getClient()
      .from('ai_results')
      .select('*', { count: 'estimated' })
      .order('created_at', { ascending: false });

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    const { count, error: countError } = await query;

    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (offset >= count) {
      return { data: [], total: count };
    }

    query = query.range(offset, Math.min(offset + limit - 1, count - 1));

    const { data, error } = await query;

    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    return { data, total: count ?? 0 };
  }

  async getAiMatches(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: AiResults; total: number }> {
    let query = this.db
      .getClient()
      .from('ai_results')
      .select('*', { count: 'estimated' })
      .gte('similarity', 75)
      .order('created_at', { ascending: false });

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    const { count, error: countError } = await query;

    if (countError) {
      throw new HttpException(
        countError.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    if (offset >= count) {
      return { data: [], total: count };
    }

    query = query.range(offset, Math.min(offset + limit - 1, count - 1));

    const { data, error } = await query;

    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    return { data, total: count ?? 0 };
  }

  async fakeAIResults(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: any[]; total: number }> {
    try {
      const filePath = path.join(__dirname, 'fake-ai-results.json');
      const rawData = readFileSync(filePath, 'utf8');
      let results: any[] = JSON.parse(rawData);

      if (search) {
        results = results.filter((item) =>
          item.name.toLowerCase().includes(search.toLowerCase()),
        );
      }

      results.sort(
        (a, b) =>
          new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime(),
      );

      const total = results.length;

      const paginatedResults = results.slice(offset, offset + limit);

      return { data: paginatedResults, total };
    } catch (error) {
      console.error('Error reading fake AI results JSON:', error);
      throw new Error('Failed to load fake AI results');
    }
  }

  async fakeAIMatches(
    offset: number,
    limit: number,
    search?: string,
  ): Promise<{ data: any[]; total: number }> {
    try {
      const filePath = path.join(__dirname, 'fake-ai-results.json');
      const rawData = readFileSync(filePath, 'utf8');
      let results: any[] = JSON.parse(rawData);

      // Filtrado por búsqueda en el campo name si se proporciona 'search'
      if (search) {
        results = results.filter((item) =>
          item.name.toLowerCase().includes(search.toLowerCase()),
        );
      }

      // Filtrado por similarity según el campo 'expected'
      results = results.filter((item) => {
        if (item.expected === 'Match') {
          return item.similarity > 75;
        } else if (item.expected === 'Kind of matches') {
          return item.similarity >= 50 && item.similarity <= 75;
        }
        return true;
      });

      // Ordenar por uploadDate de forma descendente
      results.sort(
        (a, b) =>
          new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime(),
      );

      const total = results.length;
      const paginatedResults = results.slice(offset, offset + limit);

      return { data: paginatedResults, total };
    } catch (error) {
      console.error('Error reading fake AI results JSON:', error);
      throw new Error('Failed to load fake AI results');
    }
  }

  async getAiResult(id: string): Promise<AiResult | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_results')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundException(`Result with ID ${id} not found`);
      }
      throw new Error(error.message);
    }
    return data;
  }

  async postAiResult(job: AiResultPost): Promise<AiResult | null> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_results')
      .insert(job)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async putAiResult(job: AiResult): Promise<AiResult> {
    const supabase = this.db.getClient();
    const { data, error } = await supabase
      .from('ai_results')
      .update(job)
      .eq('id', job.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (!data)
      throw new NotFoundException(`Result with ID ${job.id} not found`);
    return data;
  }

  async deleteAiResult(id: string): Promise<void> {
    const supabase = this.db.getClient();
    const { error } = await supabase.from('ai_results').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}
