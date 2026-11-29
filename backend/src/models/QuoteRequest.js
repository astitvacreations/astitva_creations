import mongoose from 'mongoose';

const quoteRequestSchema = new mongoose.Schema(
  {
    customerName: { type: String, default: 'Client' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    eventDate: { type: Date },
    location: { type: String },
    notes: { type: String },

    selectedEvents: [{ type: String }],
    eventConfigs: { type: mongoose.Schema.Types.Mixed }, // Maps { [eventName]: { duration, services: [] } }
    preWedding: {
      style: { type: String },
      cost: { type: Number, default: 0 }
    },
    postProduction: {
      editing: { type: String },
      cost: { type: Number, default: 0 }
    },
    album: {
      albumType: { type: String },
      sheets: { type: Number, default: 0 },
      cost: { type: Number, default: 0 }
    },
    extraAlbums: [
      {
        albumType: { type: String },
        sheets: { type: Number, default: 0 },
        cost: { type: Number, default: 0 }
      }
    ],
    deliverables: [{ type: String }],
    complimentaries: [{ type: String }],
    addOns: { type: mongoose.Schema.Types.Mixed }, // Maps selected add-on toggles & quantities
    appliedOffer: {
      title: { type: String },
      discountValue: { type: Number, default: 0 }
    },

    discount: { type: Number, default: 0 },
    discountType: { type: String, enum: ['amount', 'percentage'], default: 'amount' },
    discountValue: { type: Number, default: 0 },
    estimatedPrice: { type: Number, required: true },
    deliveryTimeline: { type: String },
    terms: [{ type: String }],
    status: {
      type: String,
      enum: ['PENDING', 'CONTACTED', 'CONFIRMED', 'CANCELLED', 'LOST'],
      default: 'PENDING'
    },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    activeVersionNumber: { type: Number, default: 1 },
    agreementVersionNumber: { type: Number, default: null },
    versions: [{ type: mongoose.Schema.Types.Mixed }]
  },
  { timestamps: true }
);

export const QuoteRequest = mongoose.model('QuoteRequest', quoteRequestSchema);
