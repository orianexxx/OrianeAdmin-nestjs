import {
  BatchClient,
  SubmitJobCommand,
  DescribeJobsCommand,
} from '@aws-sdk/client-batch';
import { Injectable } from '@nestjs/common';

@Injectable()
export class BatchService {
  private client = new BatchClient({ region: 'us-east-1' });

  async submitSingleExtractionJob(videoCode: string): Promise<string> {
    const cmd = new SubmitJobCommand({
      jobName: `crop-${videoCode}`,
      jobQueue: 'gpu-job-queue',
      jobDefinition: 'crop-video-gpu',
      containerOverrides: {
        environment: [{ name: 'VIDEO_CODE', value: videoCode }],
      },
    });

    const res = await this.client.send(cmd);
    return res.jobId!;
  }

  async waitForJobs(jobIds: string[]): Promise<void> {
    const describe = new DescribeJobsCommand({ jobs: jobIds });
    let statusMap: Record<string, string> = {};

    while (Object.values(statusMap).some((s) => s !== 'SUCCEEDED')) {
      const res = await this.client.send(describe);
      statusMap = Object.fromEntries(
        res.jobs!.map((j) => [j.jobId!, j.status!]),
      );
      console.log('Current job status:', statusMap);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
