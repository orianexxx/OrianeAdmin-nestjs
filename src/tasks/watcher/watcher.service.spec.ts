import { Test, TestingModule } from '@nestjs/testing';
import { WatcherService } from './watcher.service';
import { HttpService } from '@nestjs/axios';
import { SupabaseService } from 'src/database/supabase.service';
import { of, throwError } from 'rxjs';
import { AxiosResponse } from 'axios';

describe('WatcherService', () => {
  let service: WatcherService;
  let httpService: Partial<HttpService>;
  let supabaseService: Partial<SupabaseService>;
  let supabaseClientMock: any;

  // Spies for logger
  let loggerLogSpy: jest.SpyInstance;
  let loggerErrorSpy: jest.SpyInstance;
  let loggerWarnSpy: jest.SpyInstance;

  beforeEach(async () => {
    // Create a simple mock object for the Supabase client.
    supabaseClientMock = {
      from: jest.fn(),
    };

    supabaseService = {
      getClient: jest.fn(() => supabaseClientMock),
    };

    httpService = {
      post: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WatcherService,
        { provide: HttpService, useValue: httpService },
        { provide: SupabaseService, useValue: supabaseService },
      ],
    }).compile();

    service = module.get<WatcherService>(WatcherService);
    loggerLogSpy = jest
      .spyOn(service['logger'], 'log')
      .mockImplementation(() => {});
    loggerErrorSpy = jest
      .spyOn(service['logger'], 'error')
      .mockImplementation(() => {});
    loggerWarnSpy = jest
      .spyOn(service['logger'], 'warn')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Helper to set up the Supabase client chain for a given table name.
  const mockSupabaseChain = (table: string, chainReturn: any) => {
    supabaseClientMock.from.mockImplementation((t: string) => {
      if (t === table) {
        return chainReturn;
      }
      // Default fallback (if needed)
      return {};
    });
  };

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should log an error and exit if fetching protected content fails', async () => {
    // Simulate an error when fetching protected_content.
    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({
            data: null,
            error: { message: 'protected error' },
          }),
        ),
      })),
    });

    await service.handleCron();
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Error fetching protected content'),
      expect.anything(),
    );
  });

  it('should warn and exit if no protected content is found', async () => {
    // Return empty array for protected_content.
    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() => Promise.resolve({ data: [], error: null })),
      })),
    });

    await service.handleCron();
    expect(loggerWarnSpy).toHaveBeenCalledWith('No protected content found');
  });

  it('should log an error and exit if fetching watched content fails', async () => {
    // Simulate valid protected content.
    const protectedData = [{ id: 'prot1', code: 'pcode' }];
    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: protectedData, error: null }),
        ),
      })),
    });
    // Simulate error for watched_content.
    mockSupabaseChain('watched_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: null, error: { message: 'watched error' } }),
        ),
      })),
    });

    await service.handleCron();
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Error fetching watched content'),
      expect.anything(),
    );
  });

  it('should warn and exit if no watched content is found', async () => {
    // Valid protected content.
    const protectedData = [{ id: 'prot1', code: 'pcode' }];
    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: protectedData, error: null }),
        ),
      })),
    });
    // Return empty array for watched_content.
    mockSupabaseChain('watched_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() => Promise.resolve({ data: [], error: null })),
      })),
    });

    await service.handleCron();
    expect(loggerWarnSpy).toHaveBeenCalledWith('No watched content found');
  });

  it('should skip processing if code combination already exists', async () => {
    // Valid protected and watched content.
    const protectedData = [{ id: 'prot1', code: 'pcode' }];
    const watchedData = [{ id: 'wat1', code: 'wcode' }];
    const combination = 'pcodewcode';

    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: protectedData, error: null }),
        ),
      })),
    });
    mockSupabaseChain('watched_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: watchedData, error: null }),
        ),
      })),
    });
    // For ai_results, simulate that the combination exists.
    mockSupabaseChain('ai_results', {
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          limit: jest.fn(() => ({
            maybeSingle: jest.fn(() =>
              Promise.resolve({
                data: { code_combination: combination },
                error: null,
              }),
            ),
          })),
        })),
      })),
      // Also provide an insert in case it is called, but it shouldn't be.
      insert: jest.fn(),
    });

    await service.handleCron();
    expect(loggerLogSpy).toHaveBeenCalledWith(
      `Combination ${combination} already processed. Skipping.`,
    );
    // Ensure API is not called.
    expect(httpService.post).not.toHaveBeenCalled();
  });

  it('should insert into ai_errors if the API call fails (throws an error)', async () => {
    // Valid protected and watched content.
    const protectedData = [{ id: 'prot1', code: 'pcode' }];
    const watchedData = [{ id: 'wat1', code: 'wcode' }];
    const combination = 'pcodewcode';

    // Setup protected_content.
    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: protectedData, error: null }),
        ),
      })),
    });
    // Setup watched_content.
    mockSupabaseChain('watched_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: watchedData, error: null }),
        ),
      })),
    });
    // For ai_results, simulate that no record exists.
    mockSupabaseChain('ai_results', {
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          limit: jest.fn(() => ({
            maybeSingle: jest.fn(() =>
              Promise.resolve({ data: null, error: null }),
            ),
          })),
        })),
      })),
      insert: jest.fn(), // not used in this case
    });
    // For ai_errors, capture the insert.
    const aiErrorsInsertMock = jest.fn(() => Promise.resolve({ error: null }));
    mockSupabaseChain('ai_errors', {
      insert: aiErrorsInsertMock,
    });
    // Simulate API call throwing an error.
    (httpService.post as jest.Mock).mockReturnValue(
      throwError(() => new Error('API failure')),
    );

    await service.handleCron();
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining(`API call failed for combination ${combination}`),
      expect.anything(),
    );
    expect(aiErrorsInsertMock).toHaveBeenCalledWith({
      code_combination: combination,
      error_message: 'API failure',
      protected_id: 'prot1',
      watched_id: 'wat1',
    });
  });

  it('should insert into ai_errors if the API response contains an error', async () => {
    // Valid protected and watched content.
    const protectedData = [{ id: 'prot1', code: 'pcode' }];
    const watchedData = [{ id: 'wat1', code: 'wcode' }];
    const combination = 'pcodewcode';

    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: protectedData, error: null }),
        ),
      })),
    });
    mockSupabaseChain('watched_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: watchedData, error: null }),
        ),
      })),
    });
    // For ai_results, simulate that no record exists.
    mockSupabaseChain('ai_results', {
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          limit: jest.fn(() => ({
            maybeSingle: jest.fn(() =>
              Promise.resolve({ data: null, error: null }),
            ),
          })),
        })),
      })),
      insert: jest.fn(),
    });
    // For ai_errors, capture the insert.
    const aiErrorsInsertMock = jest.fn(() => Promise.resolve({ error: null }));
    mockSupabaseChain('ai_errors', {
      insert: aiErrorsInsertMock,
    });
    // Simulate API call returning a response with an error field.
    const apiResponse: Partial<AxiosResponse> = {
      data: { error: 'Some API error' },
    };
    (httpService.post as jest.Mock).mockReturnValue(of(apiResponse));

    await service.handleCron();
    expect(loggerErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        `AI API returned error for combination ${combination}: Some API error`,
      ),
      expect.anything(),
    );
    expect(aiErrorsInsertMock).toHaveBeenCalledWith({
      code_combination: combination,
      error_message: 'Some API error',
      protected_id: 'prot1',
      watched_id: 'wat1',
    });
  });

  it('should insert a result into ai_results if the API call is successful', async () => {
    // Valid protected and watched content.
    const protectedData = [{ id: 'prot1', code: 'pcode' }];
    const watchedData = [{ id: 'wat1', code: 'wcode' }];
    const combination = 'pcodewcode';

    mockSupabaseChain('protected_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: protectedData, error: null }),
        ),
      })),
    });
    mockSupabaseChain('watched_content', {
      select: jest.fn(() => ({
        limit: jest.fn(() =>
          Promise.resolve({ data: watchedData, error: null }),
        ),
      })),
    });
    // For ai_results check, simulate no existing record.
    const aiResultsInsertMock = jest.fn(() => Promise.resolve({ error: null }));
    mockSupabaseChain('ai_results', {
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          limit: jest.fn(() => ({
            maybeSingle: jest.fn(() =>
              Promise.resolve({ data: null, error: null }),
            ),
          })),
        })),
      })),
      insert: aiResultsInsertMock,
    });
    // For ai_errors (won't be used in this test).
    mockSupabaseChain('ai_errors', {
      insert: jest.fn(() => Promise.resolve({ error: null })),
    });
    // Simulate a successful API response.
    const apiResponse: Partial<AxiosResponse> = {
      data: {
        metadata: {
          video1_size_in_mb: 5,
          video1_resolution: [1920, 1080],
          video1_quality: 'HD',
          video1_duration_in_seconds: 30,
          video1_frames: 900,
          video2_size_in_mb: 4,
          video2_resolution: [1280, 720],
          video2_quality: 'SD',
          video2_duration_in_seconds: 28,
          video2_frames: 840,
          _start_frame: 10,
          _end_frame: 850,
          model: 'modelX',
          time_to_response_seconds: 2.5,
        },
        similarity_percentage: 92.5,
      },
    };
    (httpService.post as jest.Mock).mockReturnValue(of(apiResponse));

    await service.handleCron();

    // Verify that the insert into ai_results was called with the expected result data.
    expect(aiResultsInsertMock).toHaveBeenCalledWith({
      protected_id: 'prot1',
      protected_mb: 5,
      protected_width: 1920,
      protected_height: 1080,
      protected_quality: 'HD',
      protected_duration_in_secs: 30,
      protected_frames: 900,
      watched_id: 'wat1',
      watched_mb: 4,
      watched_width: 1280,
      watched_height: 720,
      watched_quality: 'SD',
      watched_duration_in_secs: 28,
      watched_frames: 840,
      code_combination: combination,
      start_frame: 10,
      end_frame: 850,
      video_similarity: 92.5,
      video_model: 'modelX',
      analyzed_frames: 840, // 850 - 10
      time_to_process_in_secs: 2.5,
    });
    expect(loggerLogSpy).toHaveBeenCalledWith(
      `Inserted result for combination ${combination}`,
    );
  });
});
