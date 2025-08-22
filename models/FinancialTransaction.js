const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const FinancialTransaction = sequelize.define('FinancialTransaction', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  // Core Relationships
  opportunity_id: {
    type: DataTypes.UUID,
    references: {
      model: 'opportunities',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  company_id: {
    type: DataTypes.UUID,
    references: {
      model: 'companies',
      key: 'id',
    },
    onDelete: 'CASCADE',
    allowNull: false,
  },
  // Transaction Details
  type: {
    type: DataTypes.ENUM('revenue', 'expense', 'refund', 'adjustment'),
    allowNull: false,
  },
  category: {
    type: DataTypes.ENUM(
      'new_business',
      'expansion',
      'renewal',
      'upsell',
      'marketing_spend',
      'sales_commission',
      'platform_fees',
      'refund',
      'chargeback',
      'other'
    ),
    allowNull: false,
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
  },
  currency: {
    type: DataTypes.STRING(3),
    defaultValue: 'USD',
  },
  // Accounting Integration
  external_transaction_id: DataTypes.STRING, // QuickBooks/NetSuite ID
  invoice_number: DataTypes.STRING,
  payment_method: {
    type: DataTypes.ENUM('credit_card', 'bank_transfer', 'check', 'paypal', 'stripe', 'other'),
  },
  payment_processor_id: DataTypes.STRING,
  // Date Information
  transaction_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  due_date: DataTypes.DATEONLY,
  paid_date: DataTypes.DATEONLY,
  // Revenue Recognition
  recognition_type: {
    type: DataTypes.ENUM('immediate', 'monthly', 'quarterly', 'annual', 'milestone'),
    defaultValue: 'immediate',
  },
  recognition_start_date: DataTypes.DATEONLY,
  recognition_end_date: DataTypes.DATEONLY,
  recognized_amount: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  remaining_amount: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  // Status Tracking
  status: {
    type: DataTypes.ENUM('pending', 'processed', 'paid', 'overdue', 'cancelled', 'refunded'),
    defaultValue: 'pending',
  },
  is_recurring: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  recurring_frequency: {
    type: DataTypes.ENUM('monthly', 'quarterly', 'semi_annual', 'annual'),
  },
  // Cost Attribution
  attributed_campaigns: {
    type: DataTypes.ARRAY(DataTypes.UUID),
    defaultValue: [],
  },
  cost_allocation: DataTypes.JSONB, // { campaign_id: percentage }
  // Tax and Fees
  tax_amount: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  fee_amount: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  net_amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
  },
  // P&L Impact
  contribution_margin: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  gross_margin: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  // Exchange Rate (for multi-currency)
  exchange_rate: {
    type: DataTypes.DECIMAL(10, 6),
    defaultValue: 1.0,
  },
  base_currency_amount: DataTypes.DECIMAL(15, 2),
  // Metadata
  description: DataTypes.TEXT,
  notes: DataTypes.TEXT,
  tags: {
    type: DataTypes.ARRAY(DataTypes.STRING),
    defaultValue: [],
  },
  raw_transaction_data: DataTypes.JSONB,
  created_by: DataTypes.UUID,
  updated_by: DataTypes.UUID,
}, {
  tableName: 'financial_transactions',
  indexes: [
    {
      fields: ['opportunity_id'],
    },
    {
      fields: ['company_id'],
    },
    {
      fields: ['type'],
    },
    {
      fields: ['category'],
    },
    {
      fields: ['status'],
    },
    {
      fields: ['transaction_date'],
    },
    {
      fields: ['due_date'],
    },
    {
      fields: ['paid_date'],
    },
    {
      fields: ['external_transaction_id'],
    },
    {
      fields: ['invoice_number'],
    },
    {
      fields: ['is_recurring'],
    },
    {
      fields: ['recognition_start_date'],
    },
    {
      fields: ['recognition_end_date'],
    },
  ],
});

// Instance Methods
FinancialTransaction.prototype.calculateNetAmount = function() {
  this.net_amount = this.amount - this.tax_amount - this.fee_amount;
  return this.net_amount;
};

FinancialTransaction.prototype.calculateContributionMargin = function(totalCosts) {
  if (this.type === 'revenue') {
    this.contribution_margin = this.net_amount - totalCosts;
  } else {
    this.contribution_margin = -this.net_amount; // Expense
  }
  return this.contribution_margin;
};

FinancialTransaction.prototype.recognizeRevenue = function(amount = null) {
  const recognizeAmount = amount || this.calculateMonthlyRecognition();
  
  if (recognizeAmount > 0 && this.remaining_amount >= recognizeAmount) {
    this.recognized_amount = parseFloat(this.recognized_amount) + parseFloat(recognizeAmount);
    this.remaining_amount = parseFloat(this.remaining_amount) - parseFloat(recognizeAmount);
    
    return this.save();
  }
  
  return Promise.resolve(this);
};

FinancialTransaction.prototype.calculateMonthlyRecognition = function() {
  if (this.recognition_type === 'monthly' && this.recognition_start_date && this.recognition_end_date) {
    const startDate = new Date(this.recognition_start_date);
    const endDate = new Date(this.recognition_end_date);
    const months = (endDate.getFullYear() - startDate.getFullYear()) * 12 + 
                  (endDate.getMonth() - startDate.getMonth()) + 1;
    
    return this.amount / months;
  }
  
  return this.recognition_type === 'immediate' ? this.amount : 0;
};

FinancialTransaction.prototype.isOverdue = function() {
  if (this.due_date && this.status !== 'paid') {
    return new Date() > new Date(this.due_date);
  }
  return false;
};

// Class Methods
FinancialTransaction.findByOpportunity = function(opportunityId) {
  return this.findAll({
    where: { opportunity_id: opportunityId },
    order: [['transaction_date', 'DESC']],
  });
};

FinancialTransaction.findByCompany = function(companyId, dateRange = null) {
  const whereClause = { company_id: companyId };
  
  if (dateRange) {
    whereClause.transaction_date = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.findAll({
    where: whereClause,
    order: [['transaction_date', 'DESC']],
  });
};

FinancialTransaction.calculateRevenue = function(dateRange = null, type = 'revenue') {
  const whereClause = { type };
  
  if (dateRange) {
    whereClause.transaction_date = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.sum('net_amount', { where: whereClause });
};

FinancialTransaction.getRevenueByCategory = function(dateRange = null) {
  const whereClause = { type: 'revenue' };
  
  if (dateRange) {
    whereClause.transaction_date = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.findAll({
    attributes: [
      'category',
      [sequelize.fn('COUNT', sequelize.col('id')), 'transaction_count'],
      [sequelize.fn('SUM', sequelize.col('net_amount')), 'total_revenue'],
      [sequelize.fn('AVG', sequelize.col('net_amount')), 'avg_transaction_value'],
    ],
    where: whereClause,
    group: ['category'],
    order: [[sequelize.fn('SUM', sequelize.col('net_amount')), 'DESC']],
  });
};

FinancialTransaction.findOverdue = function() {
  return this.findAll({
    where: {
      due_date: {
        [sequelize.Op.lt]: new Date(),
      },
      status: {
        [sequelize.Op.notIn]: ['paid', 'cancelled', 'refunded'],
      },
    },
    order: [['due_date', 'ASC']],
  });
};

// Hooks
FinancialTransaction.beforeSave((transaction) => {
  // Calculate net amount
  transaction.calculateNetAmount();
  
  // Set remaining amount for new transactions
  if (transaction.isNewRecord) {
    transaction.remaining_amount = transaction.net_amount;
  }
  
  // Convert to base currency if needed
  if (transaction.currency !== 'USD' && transaction.exchange_rate) {
    transaction.base_currency_amount = transaction.net_amount * transaction.exchange_rate;
  } else {
    transaction.base_currency_amount = transaction.net_amount;
  }
});

module.exports = FinancialTransaction;