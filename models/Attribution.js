const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Attribution = sequelize.define('Attribution', {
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
    allowNull: false,
  },
  touchpoint_id: {
    type: DataTypes.UUID,
    references: {
      model: 'touchpoints',
      key: 'id',
    },
    onDelete: 'CASCADE',
    allowNull: false,
  },
  campaign_id: {
    type: DataTypes.UUID,
    references: {
      model: 'campaigns',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  // Attribution Model Details
  attribution_model: {
    type: DataTypes.ENUM('first_touch', 'last_touch', 'linear', 'time_decay', 'position_based', 'custom'),
    allowNull: false,
  },
  attribution_weight: {
    type: DataTypes.DECIMAL(5, 4),
    allowNull: false,
    validate: {
      min: 0,
      max: 1,
    },
  },
  // Revenue Attribution
  revenue_attributed: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
    default: 0,
  },
  currency: {
    type: DataTypes.STRING(3),
    defaultValue: 'USD',
  },
  // Channel and Source Attribution
  channel: {
    type: DataTypes.ENUM(
      'organic_search',
      'paid_search',
      'social_organic',
      'social_paid',
      'email',
      'direct',
      'referral',
      'display',
      'video',
      'webinar',
      'event',
      'sales',
      'other'
    ),
    allowNull: false,
  },
  platform: DataTypes.STRING,
  utm_source: DataTypes.STRING,
  utm_medium: DataTypes.STRING,
  utm_campaign: DataTypes.STRING,
  // Timing Information
  touchpoint_timestamp: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  conversion_timestamp: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  days_to_conversion: {
    type: DataTypes.INTEGER,
    validate: {
      min: 0,
    },
  },
  // Position in Customer Journey
  touchpoint_position: {
    type: DataTypes.INTEGER,
    validate: {
      min: 1,
    },
  },
  total_touchpoints: {
    type: DataTypes.INTEGER,
    validate: {
      min: 1,
    },
  },
  // Cost Attribution (if applicable)
  cost_attributed: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  // Contribution Metrics
  contribution_margin: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  contribution_margin_percentage: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 0,
  },
  // Model Metadata
  model_version: {
    type: DataTypes.STRING,
    defaultValue: '1.0',
  },
  calculation_timestamp: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  // Quality Score
  confidence_score: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 1.0,
    validate: {
      min: 0,
      max: 1,
    },
  },
  // Metadata
  raw_attribution_data: DataTypes.JSONB,
  created_by: DataTypes.UUID,
}, {
  tableName: 'attributions',
  indexes: [
    {
      unique: true,
      fields: ['opportunity_id', 'touchpoint_id', 'attribution_model'],
    },
    {
      fields: ['opportunity_id'],
    },
    {
      fields: ['touchpoint_id'],
    },
    {
      fields: ['campaign_id'],
    },
    {
      fields: ['attribution_model'],
    },
    {
      fields: ['channel'],
    },
    {
      fields: ['touchpoint_timestamp'],
    },
    {
      fields: ['conversion_timestamp'],
    },
    {
      fields: ['days_to_conversion'],
    },
    {
      fields: ['calculation_timestamp'],
    },
  ],
});

// Instance Methods
Attribution.prototype.calculateROI = function() {
  if (this.cost_attributed > 0) {
    return (this.revenue_attributed - this.cost_attributed) / this.cost_attributed;
  }
  return null;
};

Attribution.prototype.calculateROAS = function() {
  if (this.cost_attributed > 0) {
    return this.revenue_attributed / this.cost_attributed;
  }
  return null;
};

Attribution.prototype.updateContributionMargin = function(totalCosts) {
  this.contribution_margin = this.revenue_attributed - totalCosts;
  this.contribution_margin_percentage = this.revenue_attributed > 0 
    ? (this.contribution_margin / this.revenue_attributed) * 100 
    : 0;
  
  return this.save();
};

// Class Methods
Attribution.findByOpportunity = function(opportunityId, model = null) {
  const whereClause = { opportunity_id: opportunityId };
  if (model) {
    whereClause.attribution_model = model;
  }
  
  return this.findAll({
    where: whereClause,
    order: [['touchpoint_timestamp', 'ASC']],
  });
};

Attribution.findByCampaign = function(campaignId, model = null, dateRange = null) {
  const whereClause = { campaign_id: campaignId };
  
  if (model) {
    whereClause.attribution_model = model;
  }
  
  if (dateRange) {
    whereClause.conversion_timestamp = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.findAll({
    where: whereClause,
    order: [['conversion_timestamp', 'DESC']],
  });
};

Attribution.getChannelPerformance = function(model = 'linear', dateRange = null) {
  const whereClause = { attribution_model: model };
  
  if (dateRange) {
    whereClause.conversion_timestamp = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.findAll({
    attributes: [
      'channel',
      [sequelize.fn('COUNT', sequelize.col('id')), 'conversions'],
      [sequelize.fn('SUM', sequelize.col('revenue_attributed')), 'total_revenue'],
      [sequelize.fn('SUM', sequelize.col('cost_attributed')), 'total_cost'],
      [sequelize.fn('AVG', sequelize.col('days_to_conversion')), 'avg_days_to_conversion'],
    ],
    where: whereClause,
    group: ['channel'],
    order: [[sequelize.fn('SUM', sequelize.col('revenue_attributed')), 'DESC']],
  });
};

Attribution.calculateTotalAttribution = function(opportunityId, model) {
  return this.sum('revenue_attributed', {
    where: {
      opportunity_id: opportunityId,
      attribution_model: model,
    },
  });
};

// Hooks
Attribution.beforeSave((attribution) => {
  // Calculate days to conversion
  if (attribution.touchpoint_timestamp && attribution.conversion_timestamp) {
    const touchpointDate = new Date(attribution.touchpoint_timestamp);
    const conversionDate = new Date(attribution.conversion_timestamp);
    attribution.days_to_conversion = Math.floor(
      (conversionDate - touchpointDate) / (1000 * 60 * 60 * 24)
    );
  }
  
  // Update calculation timestamp
  attribution.calculation_timestamp = new Date();
});

module.exports = Attribution;