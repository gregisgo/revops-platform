const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { Campaign, Touchpoint, Attribution } = require('../models');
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

// GET /campaigns
router.get('/', async (req, res) => {
  try {
    const { status, platform } = req.query;
    const whereClause = {};

    if (status) whereClause.status = status;
    if (platform) whereClause.platform = platform;

    const campaigns = await Campaign.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']],
    });

    // Calculate performance metrics
    const totalSpend = campaigns.reduce((sum, c) => sum + parseFloat(c.spend_total), 0);
    const totalRevenue = campaigns.reduce((sum, c) => sum + parseFloat(c.revenue_attributed), 0);
    const totalLeads = campaigns.reduce((sum, c) => sum + c.leads, 0);

    res.json({
      success: true,
      data: campaigns,
      metrics: {
        total_campaigns: campaigns.length,
        total_spend: totalSpend,
        total_revenue: totalRevenue,
        total_leads: totalLeads,
        overall_roas: totalSpend > 0 ? totalRevenue / totalSpend : 0,
      },
    });
  } catch (error) {
    logger.error('Error retrieving campaigns:', error);
    res.status(500).json({ error: true, message: 'Failed to retrieve campaigns' });
  }
});

// POST /campaigns
router.post('/', [
  body('name').notEmpty(),
  body('platform').isIn(['google_ads', 'facebook_ads', 'linkedin_ads', 'twitter_ads', 'email', 'content', 'webinar', 'event', 'other']),
  body('start_date').isISO8601(),
  body('budget_total').optional().isDecimal(),
], handleValidationErrors, async (req, res) => {
  try {
    const campaign = await Campaign.create(req.body);
    
    logger.info('Campaign created', { 
      campaign_id: campaign.id, 
      name: campaign.name,
      platform: campaign.platform 
    });
    
    req.app.get('broadcast')('campaign_created', campaign);

    res.status(201).json({ success: true, data: campaign });
  } catch (error) {
    logger.error('Error creating campaign:', error);
    res.status(500).json({ error: true, message: 'Failed to create campaign' });
  }
});

// GET /campaigns/:id/performance
router.get('/:id/performance', [
  param('id').isUUID(),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    
    const campaign = await Campaign.findByPk(id);
    if (!campaign) {
      return res.status(404).json({ error: true, message: 'Campaign not found' });
    }

    // Get touchpoints for this campaign
    const touchpoints = await Touchpoint.findByCampaign(id);
    
    // Get attribution data
    const attributions = await Attribution.findByCampaign(id, 'linear');
    
    const performance = {
      basic_metrics: {
        impressions: campaign.impressions,
        clicks: campaign.clicks,
        conversions: campaign.conversions,
        spend: campaign.spend_total,
        ctr: campaign.ctr,
        cpc: campaign.cpc,
        cpl: campaign.cpl,
        roas: campaign.roas,
      },
      attribution_metrics: {
        attributed_revenue: attributions.reduce((sum, a) => sum + parseFloat(a.revenue_attributed), 0),
        attributed_conversions: attributions.length,
        touchpoints: touchpoints.length,
      },
      campaign: campaign,
    };

    res.json({ success: true, data: performance });
  } catch (error) {
    logger.error('Error retrieving campaign performance:', error);
    res.status(500).json({ error: true, message: 'Failed to retrieve campaign performance' });
  }
});

module.exports = router;