const { sequelize } = require('../config/database');

// Import all models
const Company = require('./Company');
const Contact = require('./Contact');
const Opportunity = require('./Opportunity');
const Campaign = require('./Campaign');
const Touchpoint = require('./Touchpoint');
const Attribution = require('./Attribution');
const FinancialTransaction = require('./FinancialTransaction');

// New CMO-focused models
const MarketingChannel = require('./MarketingChannel');
const ChannelSpend = require('./ChannelSpend');
const RevenueData = require('./RevenueData');
const MediaMixModel = require('./MediaMixModel');

// Define associations

// Company associations
Company.hasMany(Contact, { 
  foreignKey: 'company_id',
  as: 'contacts',
  onDelete: 'CASCADE'
});
Company.hasMany(Opportunity, {
  foreignKey: 'company_id',
  as: 'opportunities',
  onDelete: 'CASCADE'
});
Company.hasMany(FinancialTransaction, {
  foreignKey: 'company_id',
  as: 'transactions',
  onDelete: 'CASCADE'
});

// Contact associations
Contact.belongsTo(Company, {
  foreignKey: 'company_id',
  as: 'company'
});
Contact.hasMany(Opportunity, {
  foreignKey: 'primary_contact_id',
  as: 'opportunities',
  onDelete: 'SET NULL'
});
Contact.hasMany(Touchpoint, {
  foreignKey: 'contact_id',
  as: 'touchpoints',
  onDelete: 'CASCADE'
});

// Opportunity associations
Opportunity.belongsTo(Company, {
  foreignKey: 'company_id',
  as: 'company'
});
Opportunity.belongsTo(Contact, {
  foreignKey: 'primary_contact_id',
  as: 'primaryContact'
});
Opportunity.belongsTo(Campaign, {
  foreignKey: 'first_touch_campaign_id',
  as: 'firstTouchCampaign'
});
Opportunity.hasMany(Touchpoint, {
  foreignKey: 'opportunity_id',
  as: 'touchpoints',
  onDelete: 'CASCADE'
});
Opportunity.hasMany(Attribution, {
  foreignKey: 'opportunity_id',
  as: 'attributions',
  onDelete: 'CASCADE'
});
Opportunity.hasMany(FinancialTransaction, {
  foreignKey: 'opportunity_id',
  as: 'transactions',
  onDelete: 'CASCADE'
});

// Campaign associations
Campaign.hasMany(Touchpoint, {
  foreignKey: 'campaign_id',
  as: 'touchpoints',
  onDelete: 'SET NULL'
});
Campaign.hasMany(Attribution, {
  foreignKey: 'campaign_id',
  as: 'attributions',
  onDelete: 'SET NULL'
});
Campaign.hasMany(Opportunity, {
  foreignKey: 'first_touch_campaign_id',
  as: 'firstTouchOpportunities',
  onDelete: 'SET NULL'
});

// Touchpoint associations
Touchpoint.belongsTo(Contact, {
  foreignKey: 'contact_id',
  as: 'contact'
});
Touchpoint.belongsTo(Opportunity, {
  foreignKey: 'opportunity_id',
  as: 'opportunity'
});
Touchpoint.belongsTo(Campaign, {
  foreignKey: 'campaign_id',
  as: 'campaign'
});
Touchpoint.hasMany(Attribution, {
  foreignKey: 'touchpoint_id',
  as: 'attributions',
  onDelete: 'CASCADE'
});

// Attribution associations
Attribution.belongsTo(Opportunity, {
  foreignKey: 'opportunity_id',
  as: 'opportunity'
});
Attribution.belongsTo(Touchpoint, {
  foreignKey: 'touchpoint_id',
  as: 'touchpoint'
});
Attribution.belongsTo(Campaign, {
  foreignKey: 'campaign_id',
  as: 'campaign'
});

// FinancialTransaction associations
FinancialTransaction.belongsTo(Company, {
  foreignKey: 'company_id',
  as: 'company'
});
FinancialTransaction.belongsTo(Opportunity, {
  foreignKey: 'opportunity_id',
  as: 'opportunity'
});

// CMO-focused model associations

// MarketingChannel associations
MarketingChannel.hasMany(ChannelSpend, {
  foreignKey: 'channel_id',
  as: 'spends',
  onDelete: 'CASCADE'
});

// ChannelSpend associations
ChannelSpend.belongsTo(MarketingChannel, {
  foreignKey: 'channel_id',
  as: 'channel'
});

// MediaMixModel associations (stores analysis results)
MediaMixModel.hasMany(ChannelSpend, {
  foreignKey: 'model_id',
  as: 'channelData',
  onDelete: 'SET NULL'
});
MediaMixModel.hasMany(RevenueData, {
  foreignKey: 'model_id', 
  as: 'revenueData',
  onDelete: 'SET NULL'
});

// Export models
const models = {
  Company,
  Contact,
  Opportunity,
  Campaign,
  Touchpoint,
  Attribution,
  FinancialTransaction,
  // CMO-focused models
  MarketingChannel,
  ChannelSpend,
  RevenueData,
  MediaMixModel,
  sequelize,
};

module.exports = models;