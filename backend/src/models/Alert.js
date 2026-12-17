import mongoose from 'mongoose';

const alertSchema = new mongoose.Schema(
  {
    alertId: { type: String, required: true, unique: true, index: true },
    requestId: { type: String, required: true, index: true },
    alertType: { type: String, required: true },
    alertName: { type: String, required: true },
    agent: { type: String, required: true },
    severity: { type: String, enum: ['warning', 'critical'], default: 'warning' },
    message: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    resolved: { type: Boolean, default: false },
    resolvedAt: { type: Date, default: null },
  },
  { versionKey: false }
);

export const AlertModel = mongoose.models.Alert || mongoose.model('Alert', alertSchema);
