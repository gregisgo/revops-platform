const express = require('express');
const { body, query, validationResult } = require('express-validator');
const SQLQueryEngine = require('../services/sqlQueryEngine');
const MediaMixModelingService = require('../services/mediaMixModeling');
const attributionEngine = require('../services/attributionEngine');
const logger = require('../utils/logger');

const router = express.Router();
const sqlEngine = new SQLQueryEngine();

// POST /analytics/sql/execute - Execute custom SQL query
router.post('/sql/execute', [
  body('query').notEmpty().withMessage('SQL query is required'),
  body('parameters').optional().isObject(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { query, parameters = {} } = req.body;
    
    logger.info('Executing custom SQL query', { 
      queryLength: query.length,
      hasParameters: Object.keys(parameters).length > 0
    });

    const result = await sqlEngine.executeCustomQuery(query, parameters);
    
    // Generate insights if successful
    let insights = null;
    if (result.success && result.data.length > 0) {
      insights = await sqlEngine.generateQueryInsights(result);
    }

    res.json({
      success: result.success,
      data: result.data,
      metadata: result.metadata,
      insights,
      error: result.error || null,
    });

  } catch (error) {
    logger.error('Error executing SQL query:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to execute SQL query',
      details: error.message,
    });
  }
});

// POST /analytics/sql/template - Execute query template
router.post('/sql/template', [
  body('templateKey').notEmpty().withMessage('Template key is required'),
  body('parameters').optional().isObject(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { templateKey, parameters = {} } = req.body;
    
    const result = await sqlEngine.executeTemplate(templateKey, parameters);
    
    let insights = null;
    if (result.success && result.data.length > 0) {
      insights = await sqlEngine.generateQueryInsights(result);
    }

    res.json({
      success: result.success,
      data: result.data,
      metadata: result.metadata,
      insights,
      error: result.error || null,
    });

  } catch (error) {
    logger.error('Error executing SQL template:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to execute SQL template',
      details: error.message,
    });
  }
});

// GET /analytics/sql/templates - Get all available query templates
router.get('/sql/templates', (req, res) => {
  try {
    const templates = sqlEngine.getQueryTemplates();
    
    res.json({
      success: true,
      data: templates,
    });
  } catch (error) {
    logger.error('Error getting SQL templates:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to get SQL templates',
    });
  }
});

// GET /analytics/sql/schema - Get database schema
router.get('/sql/schema', async (req, res) => {
  try {
    const schema = await sqlEngine.getDatabaseSchema();
    
    res.json({
      success: true,
      data: schema,
    });
  } catch (error) {
    logger.error('Error getting database schema:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to get database schema',
    });
  }
});

// GET /analytics/sql/suggestions - Get query suggestions
router.get('/sql/suggestions', [
  query('input').notEmpty().withMessage('Input is required for suggestions'),
], (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { input } = req.query;
    const suggestions = sqlEngine.getQuerySuggestions(input);
    
    res.json({
      success: true,
      data: suggestions,
    });
  } catch (error) {
    logger.error('Error getting query suggestions:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to get query suggestions',
    });
  }
});

// POST /analytics/sql/export - Export query results to CSV
router.post('/sql/export', [
  body('query').notEmpty().withMessage('SQL query is required'),
  body('parameters').optional().isObject(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { query, parameters = {} } = req.body;
    
    const result = await sqlEngine.executeCustomQuery(query, parameters);
    
    if (!result.success) {
      return res.status(400).json({
        error: true,
        message: 'Query execution failed',
        details: result.error,
      });
    }

    const csv = sqlEngine.exportToCSV(result);
    
    if (!csv) {
      return res.status(400).json({
        error: true,
        message: 'No data to export',
      });
    }

    const filename = `query_results_${Date.now()}.csv`;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);

  } catch (error) {
    logger.error('Error exporting query results:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to export query results',
    });
  }
});

// POST /analytics/attribution/run - Run attribution analysis
router.post('/attribution/run', [
  body('opportunityId').isInt().withMessage('Valid opportunity ID is required'),
  body('models').optional().isArray().withMessage('Models must be an array'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { opportunityId, models } = req.body;
    
    logger.info('Running attribution analysis', { opportunityId, models });

    await attributionEngine.processAttribution(opportunityId, models);
    const summary = await attributionEngine.getAttributionSummary(opportunityId);
    
    res.json({
      success: true,
      message: 'Attribution analysis completed',
      data: summary,
    });

  } catch (error) {
    logger.error('Error running attribution analysis:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to run attribution analysis',
      details: error.message,
    });
  }
});

// POST /analytics/attribution/bulk - Bulk attribution processing
router.post('/attribution/bulk', [
  body('startDate').isISO8601().withMessage('Valid start date is required'),
  body('endDate').isISO8601().withMessage('Valid end date is required'),
  body('models').optional().isArray().withMessage('Models must be an array'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { startDate, endDate, models } = req.body;
    
    logger.info('Starting bulk attribution processing', { startDate, endDate, models });

    await attributionEngine.reprocessAttributions(startDate, endDate, models);
    
    res.json({
      success: true,
      message: 'Bulk attribution processing started',
    });

  } catch (error) {
    logger.error('Error starting bulk attribution:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to start bulk attribution processing',
      details: error.message,
    });
  }
});

// POST /analytics/media-mix-modeling - Run media mix modeling
router.post('/media-mix-modeling', [
  body('dateRange').notEmpty().withMessage('Date range is required'),
  body('dateRange.start').isISO8601().withMessage('Valid start date is required'),
  body('dateRange.end').isISO8601().withMessage('Valid end date is required'),
  body('channels').isArray({ min: 1 }).withMessage('At least one channel is required'),
  body('revenueMetric').notEmpty().withMessage('Revenue metric is required'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: errors.array(),
      });
    }

    const { dateRange, channels, revenueMetric, adstockParams, saturationType } = req.body;
    
    logger.info('Running media mix modeling', { 
      dateRange, 
      channels: channels.length,
      revenueMetric 
    });

    const mmm = new MediaMixModelingService();
    const result = await mmm.runMediaMixModel({
      dateRange,
      channels,
      revenueMetric,
      adstockParams,
      saturationType,
    });

    res.json({
      success: true,
      message: 'Media mix modeling completed',
      data: result,
    });

  } catch (error) {
    logger.error('Error in media mix modeling:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to run media mix modeling',
      details: error.message,
    });
  }
});

// GET /analytics/dashboard/executive - Executive dashboard with key insights
router.get('/dashboard/executive', [
  query('period').optional().isIn(['7d', '30d', '90d', '1y']).withMessage('Invalid period'),
], async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    
    // Execute multiple analysis queries in parallel
    const [
      revenueByChannel,
      campaignPerformance,
      journeyAnalysis,
      cohortAnalysis
    ] = await Promise.all([
      sqlEngine.executeTemplate('revenue_by_channel', { 
        start_date: `30 days ago`, 
        end_date: 'today',
        model: 'linear' 
      }),
      sqlEngine.executeTemplate('campaign_performance', { 
        start_date: `30 days ago`, 
        end_date: 'today',
        model: 'linear' 
      }),
      sqlEngine.executeTemplate('customer_journey_analysis', { 
        start_date: `90 days ago`, 
        end_date: 'today',
        min_touchpoints: 1 
      }),
      sqlEngine.executeTemplate('revenue_cohort_analysis', { 
        start_date: `12 months ago` 
      })
    ]);

    // Calculate key metrics
    const totalRevenue = revenueByChannel.data?.reduce((sum, row) => sum + (row.total_revenue || 0), 0) || 0;
    const totalSpend = campaignPerformance.data?.reduce((sum, row) => sum + (row.spend_total || 0), 0) || 0;
    const overallROAS = totalSpend > 0 ? totalRevenue / totalSpend : 0;
    
    const topChannel = revenueByChannel.data?.[0] || null;
    const avgJourneyLength = journeyAnalysis.data?.reduce((sum, row) => sum + (row.avg_journey_length_days || 0), 0) / (journeyAnalysis.data?.length || 1) || 0;

    res.json({
      success: true,
      data: {
        period,
        keyMetrics: {
          totalRevenue,
          totalSpend,
          overallROAS,
          topChannel: topChannel?.channel || 'N/A',
          avgJourneyLength: Math.round(avgJourneyLength)
        },
        revenueByChannel: revenueByChannel.data || [],
        campaignPerformance: campaignPerformance.data || [],
        journeyAnalysis: journeyAnalysis.data || [],
        cohortAnalysis: cohortAnalysis.data || [],
        insights: {
          channelInsights: await sqlEngine.generateQueryInsights(revenueByChannel),
          campaignInsights: await sqlEngine.generateQueryInsights(campaignPerformance),
        }
      },
    });

  } catch (error) {
    logger.error('Error generating executive dashboard:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate executive dashboard',
      details: error.message,
    });
  }
});

// GET /analytics/insights/automated - Get automated insights and recommendations
router.get('/insights/automated', [
  query('lookbackDays').optional().isInt({ min: 1, max: 365 }).withMessage('Invalid lookback period'),
], async (req, res) => {
  try {
    const { lookbackDays = 30 } = req.query;
    const startDate = `${lookbackDays} days ago`;
    
    // Run multiple analyses to generate insights
    const [
      channelEfficiency,
      campaignPerformance
    ] = await Promise.all([
      sqlEngine.executeTemplate('channel_efficiency_analysis', { 
        start_date: startDate, 
        end_date: 'today',
        model: 'linear' 
      }),
      sqlEngine.executeTemplate('campaign_performance', { 
        start_date: startDate, 
        end_date: 'today',
        model: 'linear' 
      })
    ]);

    // Generate automated insights
    const insights = [];
    
    // Channel insights
    if (channelEfficiency.success && channelEfficiency.data.length > 0) {
      const channels = channelEfficiency.data.sort((a, b) => b.roas - a.roas);
      const topChannel = channels[0];
      const worstChannel = channels[channels.length - 1];
      
      if (topChannel.roas > 3) {
        insights.push({
          type: 'opportunity',
          priority: 'high',
          title: `Scale ${topChannel.channel} performance`,
          description: `${topChannel.channel} shows excellent ROAS of ${topChannel.roas.toFixed(2)}x. Consider increasing budget allocation.`,
          impact: 'high',
          action: `Increase ${topChannel.channel} budget by 20-30%`,
          metric: 'ROAS',
          value: topChannel.roas
        });
      }
      
      if (worstChannel.roas < 1 && worstChannel.total_spend > 1000) {
        insights.push({
          type: 'warning',
          priority: 'high',
          title: `Review ${worstChannel.channel} strategy`,
          description: `${worstChannel.channel} shows poor ROAS of ${worstChannel.roas.toFixed(2)}x with significant spend.`,
          impact: 'high',
          action: `Optimize or reduce ${worstChannel.channel} budget`,
          metric: 'ROAS',
          value: worstChannel.roas
        });
      }
    }
    
    // Campaign insights
    if (campaignPerformance.success && campaignPerformance.data.length > 0) {
      const campaigns = campaignPerformance.data.sort((a, b) => b.roas - a.roas);
      const underperformingCampaigns = campaigns.filter(c => c.roas < 1 && c.spend_total > 500);
      
      if (underperformingCampaigns.length > 0) {
        insights.push({
          type: 'action_required',
          priority: 'medium',
          title: `${underperformingCampaigns.length} underperforming campaigns detected`,
          description: `Multiple campaigns showing ROAS below 1.0x. Review targeting and creative.`,
          impact: 'medium',
          action: 'Review campaign targeting, creative, and bidding strategies',
          campaigns: underperformingCampaigns.slice(0, 5).map(c => c.campaign_name)
        });
      }
    }

    res.json({
      success: true,
      data: {
        insights,
        analysisDate: new Date().toISOString(),
        lookbackPeriod: `${lookbackDays} days`,
        dataQuality: {
          channelDataPoints: channelEfficiency.data?.length || 0,
          campaignDataPoints: campaignPerformance.data?.length || 0,
          confidence: channelEfficiency.data?.length > 5 ? 'high' : 'medium'
        }
      },
    });

  } catch (error) {
    logger.error('Error generating automated insights:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to generate automated insights',
      details: error.message,
    });
  }
});

module.exports = router;