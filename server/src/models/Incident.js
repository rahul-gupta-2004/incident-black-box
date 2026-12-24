const mongoose = require('mongoose');

const checklistItemSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    done: { type: Boolean, default: false },
  },
  { _id: true }
);

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    severity: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      default: 'high',
    },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    startedAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['open', 'investigating', 'resolved'],
      default: 'open',
    },
    resolutionNote: { type: String, trim: true, default: '' },
    resolvedAt: { type: Date, default: null },
    checklist: [checklistItemSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);
