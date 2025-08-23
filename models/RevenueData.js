const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RevenueData = sequelize.define('RevenueData', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  // Revenue metrics
  total_revenue: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  organic_revenue: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0,
    comment: 'Revenue from organic/direct channels'
  },
  paid_revenue: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0,
    comment: 'Revenue from paid marketing channels'
  },
  // Transaction metrics
  total_orders: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  new_customers: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  returning_customers: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  // Value metrics
  average_order_value: {
    type: DataTypes.VIRTUAL,
    get() {
      const revenue = parseFloat(this.getDataValue('total_revenue')) || 0;
      const orders = this.getDataValue('total_orders') || 0;
      return orders > 0 ? revenue / orders : 0;
    }
  },
  customer_lifetime_value: {
    type: DataTypes.DECIMAL(8, 2),
    comment: 'Estimated CLV for customers acquired on this date'
  },
  // External factors affecting revenue
  seasonality_factor: {
    type: DataTypes.DECIMAL(5, 3),
    defaultValue: 1.0,
    comment: 'Seasonal adjustment factor'
  },
  baseline_revenue: {
    type: DataTypes.DECIMAL(12, 2),
    comment: 'Revenue that would occur without marketing (organic)'
  },
  incremental_revenue: {
    type: DataTypes.DECIMAL(12, 2),
    comment: 'Revenue attributed to marketing activities'
  },
  // Market conditions
  competitor_activity_index: {
    type: DataTypes.DECIMAL(5, 3),
    defaultValue: 1.0,
    comment: 'Index of competitive activity (1.0 = baseline)'
  },
  market_events: {
    type: DataTypes.JSON,
    comment: 'Special events, holidays, promotions affecting this date'
  },
  // Data quality
  data_source: {
    type: DataTypes.STRING,
    defaultValue: 'analytics',
  },
  confidence_level: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 1.0,
    comment: 'Confidence in revenue data (0-1)'
  },
}, {
  tableName: 'revenue_data',
  timestamps: true,
  indexes: [
    { fields: ['date'] },
    { fields: ['date', 'total_revenue'] },
    { fields: ['total_revenue'] },
  ],
});

// Static methods for analysis
RevenueData.getTotalRevenueInPeriod = async function(startDate, endDate) {
  const result = await this.findOne({
    attributes: [
      [sequelize.fn('SUM', sequelize.col('total_revenue')), 'total_revenue'],
      [sequelize.fn('SUM', sequelize.col('organic_revenue')), 'organic_revenue'],
      [sequelize.fn('SUM', sequelize.col('paid_revenue')), 'paid_revenue'],
      [sequelize.fn('SUM', sequelize.col('total_orders')), 'total_orders'],
      [sequelize.fn('SUM', sequelize.col('new_customers')), 'new_customers'],
      [sequelize.fn('AVG', sequelize.col('total_revenue')), 'avg_daily_revenue'],
      [sequelize.fn('COUNT', sequelize.col('id')), 'data_points'],
    ],
    where: {
      date: { [sequelize.Op.between]: [startDate, endDate] }
    },
    raw: true,
  });

  return result;
};

RevenueData.getRevenueTimeSeries = async function(startDate, endDate, granularity = 'day') {
  let dateFormat = 'YYYY-MM-DD';
  let dateTrunc = 'day';
  
  if (granularity === 'week') {
    dateFormat = 'YYYY-"W"WW';
    dateTrunc = 'week';
  } else if (granularity === 'month') {
    dateFormat = 'YYYY-MM';
    dateTrunc = 'month';
  }

  return await this.findAll({
    attributes: [
      [sequelize.fn('DATE_TRUNC', dateTrunc, sequelize.col('date')), 'period'],
      [sequelize.fn('SUM', sequelize.col('total_revenue')), 'revenue'],
      [sequelize.fn('SUM', sequelize.col('organic_revenue')), 'organic_revenue'],
      [sequelize.fn('SUM', sequelize.col('paid_revenue')), 'paid_revenue'],
      [sequelize.fn('SUM', sequelize.col('total_orders')), 'orders'],
      [sequelize.fn('AVG', sequelize.col('seasonality_factor')), 'seasonality'],
    ],
    where: {
      date: { [sequelize.Op.between]: [startDate, endDate] }
    },
    group: [sequelize.fn('DATE_TRUNC', dateTrunc, sequelize.col('date'))],
    order: [[sequelize.fn('DATE_TRUNC', dateTrunc, sequelize.col('date')), 'ASC']],
    raw: true,
  });
};

RevenueData.calculateRevenueGrowth = async function(startDate, endDate, comparisonStartDate, comparisonEndDate) {
  const [currentPeriod, previousPeriod] = await Promise.all([
    this.getTotalRevenueInPeriod(startDate, endDate),
    this.getTotalRevenueInPeriod(comparisonStartDate, comparisonEndDate)
  ]);

  const currentRevenue = parseFloat(currentPeriod.total_revenue) || 0;
  const previousRevenue = parseFloat(previousPeriod.total_revenue) || 0;
  
  return {
    current_revenue: currentRevenue,
    previous_revenue: previousRevenue,
    growth_rate: previousRevenue > 0 ? ((currentRevenue - previousRevenue) / previousRevenue) * 100 : 0,
    growth_amount: currentRevenue - previousRevenue,
    current_aov: currentRevenue / (parseInt(currentPeriod.total_orders) || 1),
    previous_aov: previousRevenue / (parseInt(previousPeriod.total_orders) || 1),
  };
};

// Instance methods
RevenueData.prototype.calculateMetrics = function() {
  const totalRevenue = parseFloat(this.total_revenue) || 0;
  const organicRevenue = parseFloat(this.organic_revenue) || 0;
  const paidRevenue = parseFloat(this.paid_revenue) || 0;
  const orders = this.total_orders || 0;
  
  return {
    paid_revenue_percentage: totalRevenue > 0 ? (paidRevenue / totalRevenue) * 100 : 0,
    organic_revenue_percentage: totalRevenue > 0 ? (organicRevenue / totalRevenue) * 100 : 0,
    average_order_value: orders > 0 ? totalRevenue / orders : 0,
    revenue_per_customer: (this.new_customers + this.returning_customers) > 0 
      ? totalRevenue / (this.new_customers + this.returning_customers) : 0,
  };
};

module.exports = RevenueData;