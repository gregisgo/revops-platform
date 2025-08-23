const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MarketingChannel = sequelize.define('MarketingChannel', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  category: {
    type: DataTypes.ENUM(
      'paid_search', 'paid_social', 'display', 'video', 'tv', 'radio', 
      'print', 'outdoor', 'direct_mail', 'email', 'affiliate', 
      'organic_search', 'organic_social', 'referral', 'direct'
    ),
    allowNull: false,
  },
  is_paid: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  is_online: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  attribution_model_preference: {
    type: DataTypes.ENUM('first_touch', 'last_touch', 'linear', 'time_decay', 'position_based', 'data_driven'),
    defaultValue: 'linear',
  },
  // MMM Parameters
  adstock_rate: {
    type: DataTypes.DECIMAL(5, 4),
    defaultValue: 0.5,
    comment: 'Adstock decay rate for carryover effects'
  },
  saturation_point: {
    type: DataTypes.DECIMAL(12, 2),
    comment: 'Budget point where diminishing returns begin'
  },
  base_effectiveness: {
    type: DataTypes.DECIMAL(8, 6),
    comment: 'Base conversion rate or effectiveness metric'
  },
  // Channel characteristics for modeling
  seasonality_factor: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 1.0,
    comment: 'Seasonal adjustment factor'
  },
  competitive_pressure: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 1.0,
    comment: 'Market competition level affecting performance'
  },
  // Configuration
  status: {
    type: DataTypes.ENUM('active', 'inactive', 'testing'),
    defaultValue: 'active',
  },
  cost_structure: {
    type: DataTypes.ENUM('cpm', 'cpc', 'cpa', 'fixed', 'percentage'),
    comment: 'How costs are structured for this channel'
  },
}, {
  tableName: 'marketing_channels',
  timestamps: true,
  paranoid: true,
  indexes: [
    { fields: ['category'] },
    { fields: ['is_paid'] },
    { fields: ['status'] },
  ],
});

// Class methods for MMM analysis
MarketingChannel.getChannelsByCategory = async function() {
  return await this.findAll({
    attributes: [
      'category',
      [sequelize.fn('COUNT', sequelize.col('id')), 'channel_count'],
      [sequelize.fn('AVG', sequelize.col('adstock_rate')), 'avg_adstock_rate'],
      [sequelize.fn('AVG', sequelize.col('base_effectiveness')), 'avg_effectiveness'],
    ],
    group: ['category'],
    order: [[sequelize.literal('channel_count'), 'DESC']],
    raw: true,
  });
};

MarketingChannel.getPaidChannels = async function() {
  return await this.findAll({
    where: { is_paid: true, status: 'active' },
    order: [['name', 'ASC']],
  });
};

MarketingChannel.prototype.calculateOptimalSpend = function(currentRevenue, totalBudget) {
  // Simplified optimal spend calculation based on effectiveness and saturation
  const effectiveness = parseFloat(this.base_effectiveness) || 0.01;
  const saturation = parseFloat(this.saturation_point) || 10000;
  
  // Use Hill transformation for diminishing returns
  const optimalSpend = Math.min(saturation * 0.7, totalBudget * effectiveness * 100);
  
  return {
    recommended_spend: Math.round(optimalSpend),
    efficiency_score: effectiveness,
    saturation_risk: optimalSpend / saturation,
  };
};

module.exports = MarketingChannel;