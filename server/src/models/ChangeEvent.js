const mongoose = require('mongoose');

const changeEventSchema = new mongoose.Schema(
  {
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    type: {
      type: String,
      enum: ['deployment', 'config', 'feature-flag', 'alert'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    actor: { type: String, required: true, trim: true },
    occurredAt: { type: Date, required: true },
    rollbackStep: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.ChangeEvent || mongoose.model('ChangeEvent', changeEventSchema);
