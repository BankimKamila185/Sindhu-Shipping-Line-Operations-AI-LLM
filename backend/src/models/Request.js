import mongoose from 'mongoose';

const requestSchema = new mongoose.Schema(
  {
    requestId: { type: String, required: true, unique: true, index: true },
    customer: { type: String, required: true, trim: true, maxlength: 120 },
    containerNumber: { type: String, required: true, trim: true, maxlength: 30 },
    containerType: { type: String, required: true, trim: true, maxlength: 30 },
    cargo: { type: String, required: true, trim: true, maxlength: 80 },
    origin: { type: String, required: true, trim: true, maxlength: 80 },
    destination: { type: String, required: true, trim: true, maxlength: 80 },
    amendment: { type: String, required: true, trim: true, maxlength: 500 },
    mode: { type: String, enum: ['original', 'controlled'], default: 'controlled' },
    injectedFailure: { type: String, default: 'NONE' },
    status: {
      type: String,
      enum: ['pending', 'running', 'completed', 'failed', 'escalated', 'requires_verification'],
      default: 'pending',
    },
    handoffs: { type: Number, default: 0 },
    tokenUsage: { type: Number, default: 0 },
    aiSource: { type: String, default: 'demo-deterministic' },
    isDemoGenerated: { type: Boolean, default: true },
    canonicalState: { type: mongoose.Schema.Types.Mixed, default: {} },
    checklist: { type: mongoose.Schema.Types.Mixed, default: {} },
    errors: { type: [String], default: [] },
    finalSummary: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false, suppressReservedKeysWarning: true }
);

export const RequestModel = mongoose.models.Request || mongoose.model('Request', requestSchema);
