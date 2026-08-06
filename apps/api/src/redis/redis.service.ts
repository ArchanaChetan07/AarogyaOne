import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Queue contract: always Redis LIST at key `queue:{name}` via LPUSH/RPOP.
 * In-memory fallback uses a parallel Map of string[] under the same logical name
 * (never SET a JSON array on the Redis list key).
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis | null = null;
  private ready = false;
  private readonly memoryQueues = new Map<string, string[]>();
  private readonly memoryKv = new Map<
    string,
    { value: string; expiresAt?: number }
  >();

  async onModuleInit() {
    const url = process.env.REDIS_URL;
    if (!url) return;
    try {
      this.client = new Redis(url, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
        enableOfflineQueue: false,
      });
      await this.client.connect();
      this.ready = true;
    } catch {
      this.ready = false;
      this.client = null;
    }
  }

  isReady() {
    return this.ready && this.client?.status === 'ready';
  }

  async get(key: string): Promise<string | null> {
    if (this.isReady() && this.client) {
      return this.client.get(key);
    }
    const row = this.memoryKv.get(key);
    if (!row) return null;
    if (row.expiresAt && Date.now() > row.expiresAt) {
      this.memoryKv.delete(key);
      return null;
    }
    return row.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.isReady() && this.client) {
      if (ttlSeconds) await this.client.set(key, value, 'EX', ttlSeconds);
      else await this.client.set(key, value);
      return;
    }
    this.memoryKv.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  async del(key: string): Promise<void> {
    if (this.isReady() && this.client) {
      await this.client.del(key);
      return;
    }
    this.memoryKv.delete(key);
  }

  async enqueue(queue: string, payload: unknown): Promise<void> {
    const key = `queue:${queue}`;
    const raw = JSON.stringify({ payload, at: new Date().toISOString() });
    if (this.isReady() && this.client) {
      await this.client.lpush(key, raw);
      return;
    }
    const arr = this.memoryQueues.get(key) ?? [];
    arr.push(raw);
    this.memoryQueues.set(key, arr);
  }

  /** Dev helper when Redis down — drain memory queues (same process only) */
  drainMemory(queue: string): string[] {
    const key = `queue:${queue}`;
    const arr = this.memoryQueues.get(key) ?? [];
    this.memoryQueues.set(key, []);
    return arr;
  }

  async onModuleDestroy() {
    if (this.client) await this.client.quit().catch(() => undefined);
  }
}
