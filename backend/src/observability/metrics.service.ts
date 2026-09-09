import { Injectable } from '@nestjs/common';
import * as client from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry: client.Registry;

  public readonly activeWebsocketGauge: client.Gauge<string>;
  public readonly locationIngestCounter: client.Counter<string>;
  public readonly broadcastLatencyHistogram: client.Histogram<string>;

  constructor() {
    this.registry = new client.Registry();
    client.collectDefaultMetrics({ register: this.registry });

    this.activeWebsocketGauge = new client.Gauge({
      name: 'active_websocket_connections',
      help: 'Current number of active WebSocket connections',
      registers: [this.registry],
    });

    this.locationIngestCounter = new client.Counter({
      name: 'location_ingest_total',
      help: 'Total location publish requests processed',
      labelNames: ['outcome'],
      registers: [this.registry],
    });

    this.broadcastLatencyHistogram = new client.Histogram({
      name: 'location_broadcast_latency_ms',
      help: 'Latency of location ingest, persistence, and fanout broadcast in milliseconds',
      buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
      registers: [this.registry],
    });
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  async getActiveWebsocketCount(): Promise<number> {
    const metric = await this.activeWebsocketGauge.get();
    return metric.values[0]?.value || 0;
  }

  getContentType(): string {
    return this.registry.contentType;
  }
}
