export class MetricsService {
  private jsonTotal = 0;
  private jsonSuccess = 0;
  private jsonFailure = 0;
  private jsonDurationSum = 0;

  recordPayment(durationMs: number, success: boolean): void {
    this.jsonTotal += 1;
    this.jsonDurationSum += durationMs;
    if (success) {
      this.jsonSuccess += 1;
    } else {
      this.jsonFailure += 1;
    }
  }

  getSummary() {
    const total = this.jsonTotal;
    return {
      totalTransactions: total,
      successCount: this.jsonSuccess,
      failureCount: this.jsonFailure,
      successRate: total ? this.jsonSuccess / total : 0,
      failureRate: total ? this.jsonFailure / total : 0,
      avgResponseTimeMs: total ? this.jsonDurationSum / total : 0,
    };
  }
}

export const metricsService = new MetricsService();
