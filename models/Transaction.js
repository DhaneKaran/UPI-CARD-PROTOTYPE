const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema({
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0.01, 'Amount must be greater than 0'],
    validate: {
      validator: function(v) {
        return v > 0;
      },
      message: 'Amount must be positive'
    }
  },
  billRef: {
    type: String,
    required: [true, 'Bill reference is required'],
    trim: true,
    maxlength: [100, 'Bill reference cannot exceed 100 characters']
  },
  method: {
    type: String,
    required: [true, 'Payment method is required'],
    enum: {
      values: ['Credit Card', 'Debit Card', 'UPI', 'Net Banking'],
      message: 'Invalid payment method'
    }
  },
  paymentId: {
    type: String,
    required: [true, 'Payment ID is required'],
    unique: true,
    trim: true
  },
  status: {
    type: String,
    required: [true, 'Status is required'],
    enum: {
      values: ['success', 'failed', 'pending'],
      message: 'Invalid status'
    },
    default: 'pending'
  },
  origin: {
    type: String,
    required: [true, 'Origin is required'],
    enum: {
      values: ['manual', 'scan'],
      message: 'Invalid origin'
    }
  },
  userId: {
    type: String,
    required: [true, 'User ID is required'],
    trim: true
  },
  merchantName: {
    type: String,
    trim: true,
    maxlength: [200, 'Merchant name cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
transactionSchema.index({ userId: 1, timestamp: -1 });
transactionSchema.index({ status: 1, timestamp: -1 });
transactionSchema.index({ method: 1, timestamp: -1 });

// Virtual for formatted amount
transactionSchema.virtual('formattedAmount').get(function() {
  return `₹${this.amount?.toFixed(2)}`;
});

// Pre-save middleware to update updatedAt
transactionSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Static method to get transaction statistics
transactionSchema.statics.getStats = async function(userId) {
  return this.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        totalTransactions: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        successCount: {
          $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] }
        },
        failedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
        }
      }
    }
  ]);
};

module.exports = mongoose.model("Transaction", transactionSchema);
