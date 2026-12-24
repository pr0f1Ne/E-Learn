import { Injectable } from '@nestjs/common';

export interface AiUsageTokens {
  inputTokens: number;
  outputTokens: number;
}

export interface AiTelemetryRecord {
  timestamp: string;
  userId: string;
  role: string;
  operation: 'chat' | 'chat_stream' | 'langgraph' | 'generate_gift' | 'suggest_grade' | 'summarize_discussion';
  provider: 'GEMINI' | 'LOCAL_FALLBACK' | 'GUARDRAIL';
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  toolCount: number;
  citationCount: number;
  guardrailReason?: string | null;
  fallbackUsed: boolean;
  error?: boolean;
}

export interface AiMetricsSnapshot {
  totalRequests: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalEstimatedCostUsd: number;
  fallbackCount: number;
  fallbackRatePercent: number;
  guardrailRefusalCount: number;
  errorCount: number;
  byModel: Record<
    string,
    {
      requests: number;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number;
    }
  >;
  recentRequests: AiTelemetryRecord[];
}

interface ModelPricePerMillion {
  inputUsd: number;
  outputUsd: number;
}

const MODEL_PRICING: Array<{ match: string; price: ModelPricePerMillion }> = [
  { match: '2.5-flash-lite', price: { inputUsd: 0.1, outputUsd: 0.4 } },
  { match: '2.0-flash-lite', price: { inputUsd: 0.075, outputUsd: 0.3 } },
  { match: '3.5-flash-lite', price: { inputUsd: 0.3, outputUsd: 2.5 } },
  { match: 'embedding', price: { inputUsd: 0.15, outputUsd: 0 } },
];

const DEFAULT_PRICE: ModelPricePerMillion = { inputUsd: 0.3, outputUsd: 2.5 };
const MAX_RING_SIZE = 500;

export function estimateAiCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const lower = model.toLowerCase();
  if (lower.includes('local') || lower.includes('guardrail')) {
    return 0;
  }
  const matched = MODEL_PRICING.find((item) => lower.includes(item.match))?.price ?? DEFAULT_PRICE;
  const raw =
    (Math.max(0, inputTokens) / 1_000_000) * matched.inputUsd +
    (Math.max(0, outputTokens) / 1_000_000) * matched.outputUsd;
  return Number(raw.toFixed(6));
}

@Injectable()
export class AiTelemetryService {
  private readonly records: AiTelemetryRecord[] = [];
  private totalRequests = 0;
  private totalLatencyMs = 0;
  private totalInputTokens = 0;
  private totalOutputTokens = 0;
  private totalEstimatedCostUsd = 0;
  private fallbackCount = 0;
  private guardrailRefusalCount = 0;
  private errorCount = 0;
  private readonly byModel = new Map<
    string,
    { requests: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number }
  >();

  record(input: Omit<AiTelemetryRecord, 'timestamp' | 'estimatedCostUsd'>): AiTelemetryRecord {
    const estimatedCostUsd =
      input.provider === 'GEMINI'
        ? estimateAiCostUsd(input.model, input.inputTokens, input.outputTokens)
        : 0;

    const entry: AiTelemetryRecord = {
      ...input,
      timestamp: new Date().toISOString(),
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      estimatedCostUsd,
    };

    this.totalRequests += 1;
    this.totalLatencyMs += entry.latencyMs;
    this.totalInputTokens += entry.inputTokens;
    this.totalOutputTokens += entry.outputTokens;
    this.totalEstimatedCostUsd = Number((this.totalEstimatedCostUsd + estimatedCostUsd).toFixed(6));
    if (entry.fallbackUsed) this.fallbackCount += 1;
    if (entry.guardrailReason) this.guardrailRefusalCount += 1;
    if (entry.error) this.errorCount += 1;

    const bucket = this.byModel.get(entry.model) ?? {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    bucket.requests += 1;
    bucket.inputTokens += entry.inputTokens;
    bucket.outputTokens += entry.outputTokens;
    bucket.estimatedCostUsd = Number((bucket.estimatedCostUsd + estimatedCostUsd).toFixed(6));
    this.byModel.set(entry.model, bucket);

    this.records.push(entry);
    if (this.records.length > MAX_RING_SIZE) {
      this.records.shift();
    }

    if (process.env.NODE_ENV !== 'test') {
      console.log(
        JSON.stringify({
          level: 'info',
          service: 'api',
          event: 'ai_request_telemetry',
          ...entry,
        }),
      );
    }

    return entry;
  }

  getSnapshot(): AiMetricsSnapshot {
    const sortedLatencies = this.records.map((r) => r.latencyMs).sort((a, b) => a - b);
    const p95Idx =
      sortedLatencies.length > 0
        ? Math.min(sortedLatencies.length - 1, Math.ceil(sortedLatencies.length * 0.95) - 1)
        : 0;
    const p95LatencyMs = sortedLatencies.length > 0 ? sortedLatencies[p95Idx]! : 0;
    const avgLatencyMs =
      this.totalRequests > 0 ? Math.round(this.totalLatencyMs / this.totalRequests) : 0;
    const fallbackRatePercent =
      this.totalRequests > 0
        ? Number(((this.fallbackCount / this.totalRequests) * 100).toFixed(1))
        : 0;

    return {
      totalRequests: this.totalRequests,
      avgLatencyMs,
      p95LatencyMs,
      totalInputTokens: this.totalInputTokens,
      totalOutputTokens: this.totalOutputTokens,
      totalEstimatedCostUsd: this.totalEstimatedCostUsd,
      fallbackCount: this.fallbackCount,
      fallbackRatePercent,
      guardrailRefusalCount: this.guardrailRefusalCount,
      errorCount: this.errorCount,
      byModel: Object.fromEntries(this.byModel.entries()),
      recentRequests: this.records.slice(-20).reverse(),
    };
  }
}
