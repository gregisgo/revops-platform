const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Touchpoint = sequelize.define('Touchpoint', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  // Core Relationships
  contact_id: {
    type: DataTypes.UUID,
    references: {
      model: 'contacts',
      key: 'id',
    },
    onDelete: 'CASCADE',
    allowNull: false,
  },
  opportunity_id: {
    type: DataTypes.UUID,
    references: {
      model: 'opportunities',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  campaign_id: {
    type: DataTypes.UUID,
    references: {
      model: 'campaigns',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  // Touchpoint Details
  type: {
    type: DataTypes.ENUM(
      'ad_click',
      'ad_impression', 
      'email_open',
      'email_click',
      'website_visit',
      'form_submission',
      'content_download',
      'webinar_attendance',
      'event_attendance',
      'sales_call',
      'demo_request',
      'trial_signup',
      'proposal_sent',
      'contract_signed',
      'other'
    ),
    allowNull: false,
  },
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
  platform: {
    type: DataTypes.ENUM('google', 'facebook', 'linkedin', 'twitter', 'youtube', 'email', 'website', 'salesforce', 'hubspot', 'other'),
    allowNull: false,
  },
  // Attribution Data
  timestamp: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  attribution_weight: {
    type: DataTypes.DECIMAL(3, 2),
    defaultValue: 1.0,
    validate: {
      min: 0,
      max: 1,
    },
  },
  is_first_touch: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  is_last_touch: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  is_conversion_touch: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  // Content and Context
  content_title: DataTypes.STRING,
  content_url: DataTypes.TEXT,
  page_title: DataTypes.STRING,
  page_url: DataTypes.TEXT,
  referrer_url: DataTypes.TEXT,
  // Technical Details
  user_agent: DataTypes.TEXT,
  ip_address: DataTypes.INET,
  session_id: DataTypes.STRING,
  // UTM Parameters
  utm_source: DataTypes.STRING,
  utm_medium: DataTypes.STRING,
  utm_campaign: DataTypes.STRING,
  utm_term: DataTypes.STRING,
  utm_content: DataTypes.STRING,
  // Geographic Data
  city: DataTypes.STRING,
  state: DataTypes.STRING,
  country: DataTypes.STRING,
  // Device Information
  device_type: {
    type: DataTypes.ENUM('desktop', 'mobile', 'tablet', 'unknown'),
    defaultValue: 'unknown',
  },
  browser: DataTypes.STRING,
  operating_system: DataTypes.STRING,
  // Engagement Metrics
  time_on_page: DataTypes.INTEGER, // seconds
  pages_viewed: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
  },
  scroll_depth: DataTypes.INTEGER, // percentage
  // Revenue Impact (for conversion touchpoints)
  revenue_impact: {
    type: DataTypes.DECIMAL(15, 2),
    defaultValue: 0,
  },
  // External IDs
  external_id: DataTypes.STRING, // Platform-specific ID
  ga4_client_id: DataTypes.STRING,
  facebook_click_id: DataTypes.STRING,
  google_click_id: DataTypes.STRING,
  linkedin_click_id: DataTypes.STRING,
  // Metadata
  raw_data: DataTypes.JSONB,
  processed: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  created_by: DataTypes.UUID,
}, {
  tableName: 'touchpoints',
  indexes: [
    {
      fields: ['contact_id'],
    },
    {
      fields: ['opportunity_id'],
    },
    {
      fields: ['campaign_id'],
    },
    {
      fields: ['type'],
    },
    {
      fields: ['channel'],
    },
    {
      fields: ['platform'],
    },
    {
      fields: ['timestamp'],
    },
    {
      fields: ['is_first_touch'],
    },
    {
      fields: ['is_last_touch'],
    },
    {
      fields: ['is_conversion_touch'],
    },
    {
      fields: ['session_id'],
    },
    {
      fields: ['utm_source', 'utm_medium', 'utm_campaign'],
    },
    {
      fields: ['processed'],
    },
    {
      fields: ['external_id'],
    },
  ],
});

// Instance Methods
Touchpoint.prototype.isConversion = function() {
  return ['form_submission', 'demo_request', 'trial_signup', 'contract_signed'].includes(this.type);
};

Touchpoint.prototype.isPaidMedia = function() {
  return ['paid_search', 'social_paid', 'display', 'video'].includes(this.channel);
};

Touchpoint.prototype.calculateAttributionWeight = function(attributionModel, totalTouchpoints, touchpointIndex) {
  switch (attributionModel) {
    case 'first_touch':
      return this.is_first_touch ? 1.0 : 0.0;
    case 'last_touch':
      return this.is_last_touch ? 1.0 : 0.0;
    case 'linear':
      return totalTouchpoints > 0 ? 1.0 / totalTouchpoints : 0.0;
    case 'time_decay':
      // More recent touchpoints get higher weight
      const decayFactor = 0.5; // Half-life for weight decay
      const daysFromLatest = (Date.now() - new Date(this.timestamp).getTime()) / (1000 * 60 * 60 * 24);
      return Math.pow(decayFactor, daysFromLatest / 7); // Weekly decay
    case 'position_based':
      // 40% first touch, 40% last touch, 20% distributed among middle touches
      if (this.is_first_touch) return 0.4;
      if (this.is_last_touch) return 0.4;
      const middleTouchpoints = Math.max(1, totalTouchpoints - 2);
      return 0.2 / middleTouchpoints;
    default:
      return 1.0 / totalTouchpoints;
  }
};

// Class Methods
Touchpoint.findByContact = function(contactId, options = {}) {
  return this.findAll({
    where: { contact_id: contactId, ...options.where },
    order: [['timestamp', 'ASC']],
    ...options,
  });
};

Touchpoint.findByOpportunity = function(opportunityId, options = {}) {
  return this.findAll({
    where: { opportunity_id: opportunityId, ...options.where },
    order: [['timestamp', 'ASC']],
    ...options,
  });
};

Touchpoint.findByCampaign = function(campaignId, dateRange = null) {
  const whereClause = { campaign_id: campaignId };
  
  if (dateRange) {
    whereClause.timestamp = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.findAll({
    where: whereClause,
    order: [['timestamp', 'DESC']],
  });
};

Touchpoint.findConversions = function(dateRange = null) {
  const whereClause = {
    type: {
      [sequelize.Op.in]: ['form_submission', 'demo_request', 'trial_signup', 'contract_signed'],
    },
  };
  
  if (dateRange) {
    whereClause.timestamp = {
      [sequelize.Op.between]: [dateRange.start, dateRange.end],
    };
  }
  
  return this.findAll({
    where: whereClause,
    order: [['timestamp', 'DESC']],
  });
};

// Hooks
Touchpoint.beforeCreate((touchpoint) => {
  // Set processed flag to false for attribution engine to pick up
  touchpoint.processed = false;
});

module.exports = Touchpoint;