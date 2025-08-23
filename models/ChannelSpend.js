const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ChannelSpend = sequelize.define('ChannelSpend', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  channel_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'marketing_channels',
      key: 'id',
    },
  },
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  // Spend metrics
  spend_amount: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
  },
  impressions: {
    type: DataTypes.BIGINT,
    defaultValue: 0,
  },
  clicks: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  conversions: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  // Calculated metrics
  cpm: {
    type: DataTypes.VIRTUAL,
    get() {
      const spend = this.getDataValue('spend_amount');
      const impressions = this.getDataValue('impressions');
      return impressions > 0 ? (spend / impressions * 1000) : 0;
    }
  },
  cpc: {
    type: DataTypes.VIRTUAL,
    get() {
      const spend = this.getDataValue('spend_amount');
      const clicks = this.getDataValue('clicks');
      return clicks > 0 ? (spend / clicks) : 0;
    }
  },
  ctr: {
    type: DataTypes.VIRTUAL,
    get() {
      const clicks = this.getDataValue('clicks');
      const impressions = this.getDataValue('impressions');
      return impressions > 0 ? (clicks / impressions * 100) : 0;
    }
  },
  conversion_rate: {
    type: DataTypes.VIRTUAL,
    get() {
      const conversions = this.getDataValue('conversions');
      const clicks = this.getDataValue('clicks');
      return clicks > 0 ? (conversions / clicks * 100) : 0;
    }
  },
  // MMM-specific fields
  adstocked_spend: {
    type: DataTypes.DECIMAL(12, 2),
    comment: 'Spend adjusted for carryover effects'
  },
  saturated_spend: {
    type: DataTypes.DECIMAL(12, 2),
    comment: 'Spend adjusted for saturation curves'
  },
  // External factors
  seasonality_index: {
    type: DataTypes.DECIMAL(5, 3),
    defaultValue: 1.0,
    comment: 'Seasonal adjustment (1.0 = baseline)'
  },
  competitive_index: {
    type: DataTypes.DECIMAL(5, 3),
    defaultValue: 1.0,
    comment: 'Competitive pressure adjustment'
  },
  // Data quality indicators
  data_source: {
    type: DataTypes.STRING,
    comment: 'Source of the data (e.g., Google Ads, Facebook, manual)'
  },
  confidence_score: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 1.0,
    comment: 'Data quality confidence (0-1)'
  },
}, {
  tableName: 'channel_spend',
  timestamps: true,
  indexes: [
    { fields: ['channel_id'] },
    { fields: ['date'] },
    { fields: ['channel_id', 'date'], unique: true },
    { fields: ['date', 'spend_amount'] },
  ],
});

// Static methods for aggregations
ChannelSpend.getTotalSpendByChannel = async function(startDate, endDate) {
  return await this.findAll({
    attributes: [
      'channel_id',
      [sequelize.fn('SUM', sequelize.col('spend_amount')), 'total_spend'],
      [sequelize.fn('SUM', sequelize.col('impressions')), 'total_impressions'],
      [sequelize.fn('SUM', sequelize.col('clicks')), 'total_clicks'],
      [sequelize.fn('SUM', sequelize.col('conversions')), 'total_conversions'],
      [sequelize.fn('COUNT', sequelize.col('id')), 'data_points'],
    ],
    where: {
      date: {
        [sequelize.Op.between]: [startDate, endDate]
      }
    },
    group: ['channel_id'],
    include: [{
      model: sequelize.models.MarketingChannel,
      as: 'channel',
      attributes: ['name', 'category', 'is_paid']
    }],
    order: [[sequelize.fn('SUM', sequelize.col('spend_amount')), 'DESC']],
  });
};

ChannelSpend.getTimeSeriesData = async function(channelIds, startDate, endDate) {
  return await this.findAll({
    attributes: [
      'date',
      'channel_id',
      'spend_amount',
      'impressions',
      'clicks',
      'conversions',
      'adstocked_spend',
      'saturated_spend',
      'seasonality_index',
      'competitive_index'
    ],
    where: {
      channel_id: { [sequelize.Op.in]: channelIds },
      date: { [sequelize.Op.between]: [startDate, endDate] }
    },
    include: [{
      model: sequelize.models.MarketingChannel,
      as: 'channel',
      attributes: ['name', 'category']
    }],
    order: [['date', 'ASC'], ['channel_id', 'ASC']],
  });
};

// Instance methods
ChannelSpend.prototype.calculateEfficiency = function() {
  const spend = parseFloat(this.spend_amount) || 0;
  const conversions = this.conversions || 0;
  
  return {
    cpa: conversions > 0 ? spend / conversions : 0,
    roas: 0, // Will be calculated when revenue data is joined
    efficiency_score: conversions / Math.max(spend / 100, 1), // Conversions per $100 spent
  };
};

module.exports = ChannelSpend;