import type { INestApplication } from '@nestjs/common';
import axios from 'axios';
import { Request, Response } from 'express';
import { BASE_PATH } from './main';

export function proxyInstagram(app: INestApplication) {
  const expressApp = app.getHttpAdapter().getInstance();

  const proxyPath = `${BASE_PATH}/proxy`.replace(/\/{2,}/g, '/');

  expressApp.get(proxyPath, async (req: Request, res: Response) => {
    const url = decodeURIComponent(req.query.url as string);
    if (!url) {
      return res.status(400).send('No URL provided');
    }

    try {
      const response = await axios.get(url, {
        responseType: 'arraybuffer',
      });

      const contentType = response.headers['content-type'];
      if (!contentType) {
        throw new Error('Content-Type not found in response headers');
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      res.send(response.data);
    } catch (error) {
      console.error('Error fetching image:', error.message);
      res.status(500).send('Error fetching image');
    }
  });
}
