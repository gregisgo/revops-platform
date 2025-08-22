const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { FinancialTransaction, Company, Opportunity } = require('../models');
const { Op } = require('../utils/database');
const logger = require('../utils/logger');

const router = express.Router();

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: true,
      message: 'Validation failed',
      details: errors.array(),
    });
  }
  next();
};

// GET /financial/transactions
router.get('/transactions', [
  query('type').optional().isIn(['revenue', 'expense', 'refund', 'adjustment']),
  query('status').optional().isIn(['pending', 'processed', 'paid', 'overdue', 'cancelled', 'refunded']),
  query('start_date').optional().isISO8601(),
  query('end_date').optional().isISO8601(),
], handleValidationErrors, async (req, res) => {
  try {
    const { type, status, start_date, end_date, page = 1, limit = 20 } = req.query;
    const whereClause = {};

    if (type) whereClause.type = type;
    if (status) whereClause.status = status;
    if (start_date && end_date) {
      whereClause.transaction_date = { [Op.between]: [start_date, end_date] };
    }

    const { count, rows: transactions } = await FinancialTransaction.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: (page - 1) * limit,
      order: [['transaction_date', 'DESC']],
      include: [
        { model: Company, as: 'company', attributes: ['id', 'name'] },
        { model: Opportunity, as: 'opportunity', attributes: ['id', 'name', 'stage'] },
      ],
    });

    res.json({
      success: true,
      data: transactions,
      pagination: {
        current_page: parseInt(page),
        per_page: parseInt(limit),
        total_items: count,
        total_pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Error retrieving financial transactions:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve transactions',
    });
  }
});

// POST /financial/transactions
router.post('/transactions', [
  body('type').isIn(['revenue', 'expense', 'refund', 'adjustment']),
  body('category').notEmpty(),
  body('amount').isDecimal(),
  body('company_id').isUUID(),
  body('transaction_date').isISO8601(),
], handleValidationErrors, async (req, res) => {
  try {
    const transaction = await FinancialTransaction.create(req.body);
    
    logger.revenue('Financial transaction created', {
      transaction_id: transaction.id,
      type: transaction.type,
      amount: transaction.amount,
      company_id: transaction.company_id,
    });

    req.app.get('broadcast')('transaction_created', transaction);

    res.status(201).json({
      success: true,
      data: transaction,
    });
  } catch (error) {
    logger.error('Error creating financial transaction:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to create transaction',
    });
  }
});

// GET /financial/revenue-summary
router.get('/revenue-summary', [
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
], handleValidationErrors, async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    
    const periodDays = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - periodDays[period]);

    const revenueData = await FinancialTransaction.getRevenueByCategory({
      start: startDate,
      end: new Date(),
    });

    const totalRevenue = await FinancialTransaction.calculateRevenue({
      start: startDate,
      end: new Date(),
    }, 'revenue');

    const totalExpenses = await FinancialTransaction.calculateRevenue({
      start: startDate,
      end: new Date(),
    }, 'expense');

    res.json({
      success: true,
      data: {
        period,
        total_revenue: totalRevenue || 0,
        total_expenses: totalExpenses || 0,
        net_income: (totalRevenue || 0) - (totalExpenses || 0),
        by_category: revenueData,
      },
    });
  } catch (error) {
    logger.error('Error generating revenue summary:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate revenue summary',
    });
  }
});

module.exports = router;