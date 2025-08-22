const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Campaign = sequelize.define('Campaign', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: true,
    },
  },
  description: DataTypes.TEXT,
  // Platform Information
  platform: {
    type: DataTypes.ENUM('google_ads', 'facebook_ads', 'linkedin_ads', 'twitter_ads', 'email', 'content', 'webinar', 'event', 'other'),
    allowNull: false,
  },
  platform_campaign_id: {
    type: DataTypes.STRING,
    unique: true,
  },
  // Campaign Details
  campaign_type: {
    type: DataTypes.ENUM('brand_awareness', 'lead_generation', 'conversion', 'retargeting', 'nurture', 'other'),
    defaultValue: 'lead_generation',
  },
  status: {
    type: DataTypes.ENUM('draft', 'active', 'paused', 'ended', 'archived'),
    defaultValue: 'draft',
  },
  // Budget and Spend
  budget_total: {
    type: DataTypes.DECIMAL(15, 2),
    validate: {
      min: 0,
    },
  },
  budget_daily: {
    type: DataTypes.DECIMAL(10, 2),
    validate: {
      min: 0,
    },
  },
  spend_total: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
    validate: {
      min: 0,
    },
  },
  currency: {
    type: DataTypes.STRING(3),
    defaultValue: 'USD',
    validate: {
      len: [3, 3],
    },
  },
  // Performance Metrics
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
  leads: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  opportunities: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  closed_won_deals: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  revenue_attributed: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  // Calculated Metrics (updated via jobs)
  ctr: {
    type: DataTypes.DECIMAL(5, 4),
    defaultValue: 0,
  },
  cpc: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  cpl: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  cac: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0,
  },
  roas: {
    type: DataTypes.DECIMAL(8, 2),
    defaultValue: 0,
  },
  // Date Tracking
  start_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  end_date: DataTypes.DATEONLY,
  last_sync_date: DataTypes.DATE,
  // Attribution Settings
  attribution_window_days: {
    type: DataTypes.INTEGER,
    defaultValue: 30,
  },
  // Team and Organization
  owner_id: DataTypes.UUID,
  owner_name: DataTypes.STRING,
  team: DataTypes.STRING,
  // Metadata
  tags: {
    type: DataTypes.ARRAY(DataTypes.STRING),
    defaultValue: [],
  },
  utm_source: DataTypes.STRING,
  utm_medium: DataTypes.STRING,
  utm_campaign: DataTypes.STRING,
  utm_term: DataTypes.STRING,
  utm_content: DataTypes.STRING,
  created_by: DataTypes.UUID,
  updated_by: DataTypes.UUID,
}, {
  tableName: 'campaigns',
  indexes: [
    {
      unique: true,
      fields: ['platform_campaign_id'],
      where: {
        platform_campaign_id: {
          [sequelize.Op.ne]: null,
        },
      },
    },
    {
      fields: ['platform'],
    },
    {
      fields: ['status'],
    },
    {
      fields: ['campaign_type'],
    },
    {
      fields: ['start_date'],
    },
    {
      fields: ['end_date'],
    },
    {
      fields: ['owner_id'],
    },
    {
      fields: ['last_sync_date'],
    },
  ],
});

// Instance Methods
Campaign.prototype.isActive = function() {
  return this.status === 'active';
};

Campaign.prototype.calculateMetrics = function() {
  // CTR (Click-Through Rate)
  this.ctr = this.impressions > 0 ? (this.clicks / this.impressions) * 100 : 0;
  
  // CPC (Cost Per Click)
  this.cpc = this.clicks > 0 ? this.spend_total / this.clicks : 0;
  
  // CPL (Cost Per Lead)
  this.cpl = this.leads > 0 ? this.spend_total / this.leads : 0;
  
  // CAC (Customer Acquisition Cost)
  this.cac = this.closed_won_deals > 0 ? this.spend_total / this.closed_won_deals : 0;
  
  // ROAS (Return on Ad Spend)
  this.roas = this.spend_total > 0 ? this.revenue_attributed / this.spend_total : 0;
  
  return this.save();
};

Campaign.prototype.updateSpend = function(additionalSpend) {
  this.spend_total = parseFloat(this.spend_total) + parseFloat(additionalSpend);
  return this.calculateMetrics();
};

Campaign.prototype.addConversion = function(type = 'lead', revenue = 0) {
  switch (type) {
    case 'lead':
      this.leads += 1;
      this.conversions += 1;
      break;
    case 'opportunity':
      this.opportunities += 1;
      break;
    case 'closed_won':
      this.closed_won_deals += 1;
      this.revenue_attributed = parseFloat(this.revenue_attributed) + parseFloat(revenue);
      break;
  }
  
  return this.calculateMetrics();
};

Campaign.prototype.getDaysRunning = function() {
  const startDate = new Date(this.start_date);
  const endDate = this.end_date ? new Date(this.end_date) : new Date();
  return Math.floor((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;
};

// Class Methods
Campaign.findActive = function() {
  return this.findAll({
    where: {
      status: 'active',
      start_date: {
        [sequelize.Op.lte]: new Date(),
      },
      [sequelize.Op.or]: [
        { end_date: null },
        { end_date: { [sequelize.Op.gte]: new Date() } },
      ],
    },
  });
};

Campaign.findByPlatform = function(platform) {
  return this.findAll({ where: { platform } });
};

Campaign.getTotalSpend = function(dateRange = null) {
  const whereClause = dateRange ? {
    start_date: { [sequelize.Op.gte]: dateRange.start },
    [sequelize.Op.or]: [
      { end_date: null },
      { end_date: { [sequelize.Op.lte]: dateRange.end } },
    ],
  } : {};
  
  return this.sum('spend_total', { where: whereClause });
};

// Hooks
Campaign.beforeSave((campaign) => {
  campaign.calculateMetrics();
});

module.exports = Campaign;