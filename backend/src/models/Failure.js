import mongoose from 'mongoose';

const failureSchema = new mongoose.Schema(
  {
    failureId: { type: String, required: true, unique: true, index: true },
    requestId: { type: String, required: true, index: true },
    failureType: { type: String, required: true },
    severity: { type: String, enum: ['low', 'warning', 'critical'], default: 'warning' },
    description: { type: String, required: true },
    recommendation: { type: String, required: true },
    detectionStatus: { type: String, default: 'detected' },
    source: { type: String, enum: ['live_workflow', 'simulation', 'baseline_seed'], default: 'live_workflow' },
    detectedAt: { type: Date, default: Date.now },
    resolved: { type: Boolean, default: false },
  },
  { versionKey: false }
);

export const FailureModel = mongoose.models.Failure || mongoose.model('Failure', failureSchema);
