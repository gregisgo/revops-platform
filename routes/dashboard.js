const express = require('express');
const { query, validationResult } = require('express-validator');
const { 
  Company, 
  Contact, 
  Opportunity, 
  Campaign, 
  Touchpoint, 
  Attribution,
  FinancialTransaction,
  sequelize 
} = require('../models');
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

// GET /dashboard/overview - Main dashboard metrics
router.get('/overview', [
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
], handleValidationErrors, async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    
    // Calculate date range
    const now = new Date();
    const periodDays = {
      '7d': 7,
      '30d': 30,
      '90d': 90,
      '1y': 365,
    };
    
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - periodDays[period]);

    // Pipeline metrics
    const pipelineValue = await Opportunity.sum('amount', {
      where: {
        stage: { [Op.notIn]: ['closed_won', 'closed_lost'] },
      },
    });

    const weightedPipeline = await Opportunity.findAll({
      attributes: [
        [sequelize.fn('SUM', sequelize.literal('amount * (probability / 100.0)')), 'weighted_value'],
      ],
      where: {
        stage: { [Op.notIn]: ['closed_won', 'closed_lost'] },
      },
    });

    // Revenue metrics
    const totalRevenue = await FinancialTransaction.sum('net_amount', {
      where: {
        type: 'revenue',
        status: 'paid',
        transaction_date: { [Op.gte]: startDate },
      },
    });

    const totalSpend = await Campaign.sum('spend_total', {
      where: {
        start_date: { [Op.gte]: startDate },
      },
    });

    // Lead metrics
    const totalLeads = await Touchpoint.count({
      where: {
        type: 'form_submission',
        timestamp: { [Op.gte]: startDate },
      },
    });

    const conversions = await Touchpoint.count({
      where: {
        type: { [Op.in]: ['demo_request', 'trial_signup', 'contract_signed'] },
        timestamp: { [Op.gte]: startDate },
      },
    });

    // Attribution insights
    const topChannels = await Attribution.findAll({
      attributes: [
        'channel',
        [sequelize.fn('SUM', sequelize.col('revenue_attributed')), 'revenue'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'conversions'],
      ],
      where: {
        attribution_model: 'linear',
        conversion_timestamp: { [Op.gte]: startDate },
      },
      group: ['channel'],
      order: [[sequelize.fn('SUM', sequelize.col('revenue_attributed')), 'DESC']],
      limit: 5,
    });

    // Activity metrics
    const newCompanies = await Company.count({
      where: {
        created_at: { [Op.gte]: startDate },
      },
    });

    const newContacts = await Contact.count({
      where: {
        created_at: { [Op.gte]: startDate },
      },
    });

    const overview = {
      period,
      date_range: {
        start: startDate.toISOString(),
        end: now.toISOString(),
      },
      pipeline: {
        total_value: pipelineValue || 0,
        weighted_value: parseFloat(weightedPipeline[0]?.dataValues?.weighted_value || 0),
        deal_count: await Opportunity.count({
          where: { stage: { [Op.notIn]: ['closed_won', 'closed_lost'] } },
        }),
      },
      revenue: {
        total: totalRevenue || 0,
        roas: totalSpend > 0 ? (totalRevenue || 0) / totalSpend : 0,
      },
      marketing: {
        total_spend: totalSpend || 0,
        leads: totalLeads,
        conversions,
        conversion_rate: totalLeads > 0 ? (conversions / totalLeads) * 100 : 0,
      },
      top_channels: topChannels.map(channel => ({
        channel: channel.channel,
        revenue: parseFloat(channel.dataValues.revenue),
        conversions: parseInt(channel.dataValues.conversions),
      })),
      activity: {
        new_companies: newCompanies,
        new_contacts: newContacts,
      },
    };

    logger.info('Dashboard overview generated', { 
      period,
      pipeline_value: pipelineValue,
      revenue: totalRevenue,
    });

    res.json({
      success: true,
      data: overview,
    });
  } catch (error) {
    logger.error('Error generating dashboard overview:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate dashboard overview',
    });
  }
});

// GET /dashboard/pipeline - Pipeline analysis
router.get('/pipeline', async (req, res) => {
  try {
    // Pipeline by stage
    const stageAnalysis = await Opportunity.findAll({
      attributes: [
        'stage',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'total_value'],
        [sequelize.fn('AVG', sequelize.col('amount')), 'avg_deal_size'],
        [sequelize.fn('AVG', sequelize.col('days_in_stage')), 'avg_days_in_stage'],
      ],
      where: {
        stage: { [Op.notIn]: ['closed_won', 'closed_lost'] },
      },
      group: ['stage'],
      order: [
        [sequelize.literal("CASE stage WHEN 'prospecting' THEN 1 WHEN 'qualification' THEN 2 WHEN 'needs_analysis' THEN 3 WHEN 'value_proposition' THEN 4 WHEN 'decision_makers' THEN 5 WHEN 'proposal' THEN 6 WHEN 'negotiation' THEN 7 END"), 'ASC'],
      ],
    });

    // Recent stage changes
    const recentActivity = await Opportunity.findAll({
      where: {
        stage_change_date: { [Op.gte]: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
      include: [
        { model: Company, as: 'company', attributes: ['id', 'name'] },
      ],
      order: [['stage_change_date', 'DESC']],
      limit: 20,
    });

    // Pipeline velocity
    const closedWon = await Opportunity.findAll({
      attributes: [
        [sequelize.fn('AVG', sequelize.literal('EXTRACT(EPOCH FROM (actual_close_date - created_at))/86400')), 'avg_sales_cycle'],
      ],
      where: {
        stage: 'closed_won',
        actual_close_date: { [Op.ne]: null },
      },
    });

    res.json({
      success: true,
      data: {
        stages: stageAnalysis.map(stage => ({
          stage: stage.stage,
          count: parseInt(stage.dataValues.count),
          total_value: parseFloat(stage.dataValues.total_value || 0),
          avg_deal_size: parseFloat(stage.dataValues.avg_deal_size || 0),
          avg_days_in_stage: parseFloat(stage.dataValues.avg_days_in_stage || 0),
        })),
        recent_activity: recentActivity,
        metrics: {
          avg_sales_cycle_days: parseFloat(closedWon[0]?.dataValues?.avg_sales_cycle || 0),
        },
      },
    });
  } catch (error) {
    logger.error('Error generating pipeline analysis:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate pipeline analysis',
    });
  }
});

// GET /dashboard/revenue-attribution
router.get('/revenue-attribution', [
  query('model').optional().isIn(['first_touch', 'last_touch', 'linear', 'time_decay', 'position_based']),
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
], handleValidationErrors, async (req, res) => {
  try {
    const { model = 'linear', period = '30d' } = req.query;
    
    const now = new Date();
    const periodDays = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };
    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - periodDays[period]);

    // Channel attribution
    const channelAttribution = await Attribution.getChannelPerformance(model, {
      start: startDate,
      end: now,
    });

    // Campaign attribution
    const campaignAttribution = await Attribution.findAll({
      attributes: [
        'campaign_id',
        [sequelize.fn('SUM', sequelize.col('revenue_attributed')), 'revenue'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'conversions'],
        [sequelize.fn('SUM', sequelize.col('cost_attributed')), 'cost'],
      ],
      where: {
        attribution_model: model,
        conversion_timestamp: { [Op.between]: [startDate, now] },
        campaign_id: { [Op.ne]: null },
      },
      group: ['campaign_id'],
      order: [[sequelize.fn('SUM', sequelize.col('revenue_attributed')), 'DESC']],
      limit: 10,
      include: [
        {
          model: Campaign,
          as: 'campaign',
          attributes: ['name', 'platform'],
        },
      ],
    });

    res.json({
      success: true,
      data: {
        model,
        period,
        channels: channelAttribution,
        campaigns: campaignAttribution.map(c => ({
          campaign_id: c.campaign_id,
          campaign_name: c.campaign?.name,
          platform: c.campaign?.platform,
          revenue: parseFloat(c.dataValues.revenue),
          conversions: parseInt(c.dataValues.conversions),
          cost: parseFloat(c.dataValues.cost || 0),
          roi: c.dataValues.cost > 0 ? 
            ((parseFloat(c.dataValues.revenue) - parseFloat(c.dataValues.cost)) / parseFloat(c.dataValues.cost)) * 100 : 
            null,
        })),
      },
    });
  } catch (error) {
    logger.error('Error generating revenue attribution:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate revenue attribution',
    });
  }
});

module.exports = router;