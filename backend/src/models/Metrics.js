import mongoose from 'mongoose';

const metricsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    totalRequests: { type: Number, default: 0 },
    successfulRequests: { type: Number, default: 0 },
    failedRequests: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
    successfulCost: { type: Number, default: 0 },
    failedCost: { type: Number, default: 0 },
    totalCost: { type: Number, default: 0 },
    toolCallsTotal: { type: Number, default: 0 },
    toolErrorsTotal: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const MetricsModel = mongoose.models.Metrics || mongoose.model('Metrics', metricsSchema);
