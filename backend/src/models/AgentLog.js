import mongoose from 'mongoose';

const agentLogSchema = new mongoose.Schema(
  {
    logId: { type: String, required: true, index: true },
    requestId: { type: String, required: true, index: true },
    agentName: { type: String, required: true },
    action: { type: String, required: true },
    status: { type: String, enum: ['success', 'warning', 'error', 'blocked', 'info'], default: 'info' },
    message: { type: String, required: true },
    tokenUsage: { type: Number, default: 0 },
    handoffFrom: { type: String, default: null },
    handoffTo: { type: String, default: null },
    stateVersion: { type: Number, default: 1 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export const AgentLogModel = mongoose.models.AgentLog || mongoose.model('AgentLog', agentLogSchema);
