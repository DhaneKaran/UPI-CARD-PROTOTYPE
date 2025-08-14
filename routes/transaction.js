const express = require("express");
const router = express.Router();
const Transaction = require("../models/Transaction");

// Input validation middleware
const validateTransaction = (req, res, next) => {
  const { amount, billRef, method, paymentId, origin, userId } = req.body;
  
  const errors = [];
  
  if (!amount || amount <= 0) errors.push('Valid amount is required');
  if (!billRef || billRef.trim().length === 0) errors.push('Bill reference is required');
  
  // More flexible method validation
  const validMethods = ['Credit Card', 'Debit Card', 'UPI', 'Net Banking', 'card', 'upi', 'netbanking'];
  if (!method || !validMethods.includes(method)) {
    errors.push('Valid payment method is required');
  }
  
  if (!paymentId || paymentId.trim().length === 0) errors.push('Payment ID is required');
  
  // More flexible origin validation
  const validOrigins = ['manual', 'scan', 'quickpay', 'scanner'];
  if (!origin || !validOrigins.includes(origin)) {
    errors.push('Valid origin is required');
  }
  
  if (!userId || userId.trim().length === 0) errors.push('User ID is required');
  
  if (errors.length > 0) {
    return res.status(400).json({ 
      error: 'Validation failed', 
      details: errors 
    });
  }
  
  next();
};

// Save transaction
router.post("/", validateTransaction, async (req, res) => {
  try {
    const { amount, billRef, method, paymentId, status, origin, userId, merchantName, description } = req.body;

    // Check if paymentId already exists
    const existingTransaction = await Transaction.findOne({ paymentId });
    if (existingTransaction) {
      return res.status(409).json({ 
        error: 'Payment ID already exists' 
      });
    }

    const transaction = new Transaction({
      amount: parseFloat(amount),
      billRef: billRef.trim(),
      method,
      paymentId: paymentId.trim(),
      status: status || 'pending',
      origin,
      userId: userId.trim(),
      merchantName: merchantName?.trim(),
      description: description?.trim()
    });

    const saved = await transaction.save();
    res.status(201).json({
      success: true,
      data: saved,
      message: 'Transaction saved successfully'
    });
  } catch (err) {
    console.error("❌ Failed to save transaction:", err.message);
    
    if (err.name === 'ValidationError') {
      return res.status(400).json({ 
        error: 'Validation failed', 
        details: Object.values(err.errors).map(e => e.message) 
      });
    }
    
    res.status(500).json({ 
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : 'Failed to save transaction'
    });
  }
});

// Get all transactions with pagination and filtering
router.get("/", async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      status, 
      method, 
      userId,
      startDate,
      endDate,
      search 
    } = req.query;

    const query = {};
    
    // Add filters
    if (status && status !== 'all') query.status = status;
    if (method) query.method = method;
    if (userId) query.userId = userId;
    
    // Date range filter
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) query.timestamp.$gte = new Date(startDate);
      if (endDate) query.timestamp.$lte = new Date(endDate);
    }
    
    // Search filter
    if (search) {
      query.$or = [
        { billRef: { $regex: search, $options: 'i' } },
        { paymentId: { $regex: search, $options: 'i' } },
        { merchantName: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [transactions, total] = await Promise.all([
      Transaction.find(query)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Transaction.countDocuments(query)
    ]);

    res.json({
      success: true,
      data: transactions,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
        totalItems: total,
        itemsPerPage: parseInt(limit)
      }
    });
  } catch (err) {
    console.error("❌ Failed to fetch transactions:", err.message);
    res.status(500).json({ 
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : 'Failed to fetch transactions'
    });
  }
});

// Get transaction statistics
router.get("/stats", async (req, res) => {
  try {
    const { userId } = req.query;
    
    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    const stats = await Transaction.getStats(userId);
    
    res.json({
      success: true,
      data: stats[0] || {
        totalTransactions: 0,
        totalAmount: 0,
        successCount: 0,
        failedCount: 0
      }
    });
  } catch (err) {
    console.error("❌ Failed to fetch statistics:", err.message);
    res.status(500).json({ 
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : 'Failed to fetch statistics'
    });
  }
});

// Get transaction by ID
router.get("/:id", async (req, res) => {
  try {
    const transaction = await Transaction.findById(req.params.id);
    
    if (!transaction) {
      return res.status(404).json({ error: 'Transaction not found' });
    }
    
    res.json({
      success: true,
      data: transaction
    });
  } catch (err) {
    console.error("❌ Failed to fetch transaction:", err.message);
    res.status(500).json({ 
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? err.message : 'Failed to fetch transaction'
    });
  }
});

module.exports = router;
