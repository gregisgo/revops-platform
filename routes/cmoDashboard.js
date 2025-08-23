const express = require('express');
const router = express.Router();
const { MarketingChannel, ChannelSpend, RevenueData, MediaMixModel } = require('../models');
const { Op, literal, fn, col } = require('sequelize');

// GET /api/cmo/overview - Main CMO dashboard overview
router.get('/overview', async (req, res) => {
  try {
    const { 
      start_date = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      end_date = new Date().toISOString().split('T')[0],
      comparison_period = 30 
    } = req.query;

    // Calculate comparison dates
    const comparisonStartDate = new Date(new Date(start_date).getTime() - comparison_period * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const comparisonEndDate = new Date(new Date(end_date).getTime() - comparison_period * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Parallel data fetching for performance
    const [
      currentPeriodRevenue,
      previousPeriodRevenue,
      channelPerformance,
      latestModel,
      activeChannelsCount
    ] = await Promise.all([
      // Current period revenue metrics
      RevenueData.findOne({
        attributes: [
          [fn('SUM', col('total_revenue')), 'total_revenue'],
          [fn('SUM', col('organic_revenue')), 'organic_revenue'],
          [fn('SUM', col('paid_revenue')), 'paid_revenue'],
          [fn('SUM', col('total_orders')), 'total_orders'],
          [fn('SUM', col('new_customers')), 'new_customers'],
          [fn('AVG', col('total_revenue')), 'avg_daily_revenue']
        ],
        where: {
          date: { [Op.between]: [start_date, end_date] }
        },
        raw: true
      }),

      // Previous period for comparison
      RevenueData.findOne({
        attributes: [
          [fn('SUM', col('total_revenue')), 'total_revenue'],
          [fn('SUM', col('organic_revenue')), 'organic_revenue'],
          [fn('SUM', col('paid_revenue')), 'paid_revenue'],
          [fn('SUM', col('total_orders')), 'total_orders']
        ],
        where: {
          date: { [Op.between]: [comparisonStartDate, comparisonEndDate] }
        },
        raw: true
      }),

      // Channel spend performance
      ChannelSpend.findAll({
        attributes: [
          'channel_id',
          [fn('SUM', col('spend_amount')), 'total_spend'],
          [fn('SUM', col('impressions')), 'total_impressions'],
          [fn('SUM', col('clicks')), 'total_clicks'],
          [fn('SUM', col('conversions')), 'total_conversions']
        ],
        where: {
          date: { [Op.between]: [start_date, end_date] }
        },
        include: [{
          model: MarketingChannel,
          as: 'channel',
          attributes: ['name', 'category', 'is_paid']
        }],
        group: ['channel_id', 'channel.id'],
        order: [[fn('SUM', col('spend_amount')), 'DESC']],
        limit: 10
      }),

      // Latest MMM model for insights
      MediaMixModel.getLatestModel(),

      // Active channels count
      MarketingChannel.count({
        where: { status: 'active' }
      })
    ]);

    // Calculate growth rates and metrics
    const currentRevenue = parseFloat(currentPeriodRevenue?.total_revenue) || 0;
    const previousRevenue = parseFloat(previousPeriodRevenue?.total_revenue) || 0;
    const revenueGrowth = previousRevenue > 0 ? ((currentRevenue - previousRevenue) / previousRevenue) * 100 : 0;

    const currentPaidRevenue = parseFloat(currentPeriodRevenue?.paid_revenue) || 0;
    const previousPaidRevenue = parseFloat(previousPeriodRevenue?.paid_revenue) || 0;
    const paidRevenueGrowth = previousPaidRevenue > 0 ? ((currentPaidRevenue - previousPaidRevenue) / previousPaidRevenue) * 100 : 0;

    const totalSpend = channelPerformance.reduce((sum, channel) => sum + parseFloat(channel.getDataValue('total_spend')), 0);
    const overallROAS = totalSpend > 0 ? currentPaidRevenue / totalSpend : 0;

    // Calculate channel efficiency
    const topPerformingChannels = channelPerformance.map(channel => {
      const spend = parseFloat(channel.getDataValue('total_spend'));
      const conversions = parseInt(channel.getDataValue('total_conversions'));
      const clicks = parseInt(channel.getDataValue('total_clicks'));
      const impressions = parseInt(channel.getDataValue('total_impressions'));
      
      return {
        channel_name: channel.channel.name,
        category: channel.channel.category,
        spend: spend,
        conversions: conversions,
        ctr: impressions > 0 ? (clicks / impressions * 100).toFixed(2) : '0.00',
        conversion_rate: clicks > 0 ? (conversions / clicks * 100).toFixed(2) : '0.00',
        cpa: conversions > 0 ? (spend / conversions).toFixed(2) : 'N/A',
        efficiency_score: Math.round((conversions / Math.max(spend / 1000, 1)) * 100) / 100
      };
    });

    res.json({
      period: {
        start_date,
        end_date,
        days: Math.ceil((new Date(end_date) - new Date(start_date)) / (1000 * 60 * 60 * 24))
      },
      revenue_metrics: {
        total_revenue: currentRevenue,
        organic_revenue: parseFloat(currentPeriodRevenue?.organic_revenue) || 0,
        paid_revenue: currentPaidRevenue,
        paid_revenue_percentage: currentRevenue > 0 ? (currentPaidRevenue / currentRevenue * 100).toFixed(1) : '0.0',
        revenue_growth_rate: revenueGrowth.toFixed(2),
        paid_revenue_growth_rate: paidRevenueGrowth.toFixed(2),
        avg_daily_revenue: parseFloat(currentPeriodRevenue?.avg_daily_revenue) || 0
      },
      marketing_metrics: {
        total_marketing_spend: totalSpend,
        overall_roas: overallROAS.toFixed(2),
        active_channels: activeChannelsCount,
        total_orders: parseInt(currentPeriodRevenue?.total_orders) || 0,
        new_customers: parseInt(currentPeriodRevenue?.new_customers) || 0,
        avg_order_value: (parseInt(currentPeriodRevenue?.total_orders) || 0) > 0 
          ? (currentRevenue / parseInt(currentPeriodRevenue?.total_orders)).toFixed(2) 
          : '0.00'
      },
      channel_performance: topPerformingChannels,
      mmm_insights: latestModel ? {
        model_name: latestModel.name,
        model_quality: latestModel.r_squared ? parseFloat(latestModel.r_squared).toFixed(3) : 'N/A',
        last_updated: latestModel.updated_at,
        top_recommendations: latestModel.generateInsights().optimization_opportunities.slice(0, 3)
      } : null,
      alerts: generateCMOAlerts(revenueGrowth, paidRevenueGrowth, overallROAS, topPerformingChannels)
    });
  } catch (error) {
    console.error('Error fetching CMO overview:', error);
    res.status(500).json({ error: 'Failed to fetch CMO dashboard data' });
  }
});

// GET /api/cmo/attribution-analysis - Attribution analysis for CMO
router.get('/attribution-analysis', async (req, res) => {
  try {
    const { 
      start_date = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      end_date = new Date().toISOString().split('T')[0],
      attribution_model = 'linear'
    } = req.query;

    // Get channel attribution data
    const attributionData = await ChannelSpend.findAll({
      attributes: [
        'channel_id',
        [fn('SUM', col('spend_amount')), 'total_spend'],
        [fn('SUM', col('conversions')), 'total_conversions'],
        [fn('COUNT', col('id')), 'active_days']
      ],
      where: {
        date: { [Op.between]: [start_date, end_date] },
        spend_amount: { [Op.gt]: 0 }
      },
      include: [{
        model: MarketingChannel,
        as: 'channel',
        attributes: ['name', 'category', 'attribution_model_preference']
      }],
      group: ['channel_id', 'channel.id'],
      order: [[fn('SUM', col('conversions')), 'DESC']]
    });

    const totalConversions = attributionData.reduce((sum, item) => 
      sum + parseInt(item.getDataValue('total_conversions')), 0);
    const totalSpend = attributionData.reduce((sum, item) => 
      sum + parseFloat(item.getDataValue('total_spend')), 0);

    const channelAttribution = attributionData.map(item => {
      const conversions = parseInt(item.getDataValue('total_conversions'));
      const spend = parseFloat(item.getDataValue('total_spend'));
      const activeDays = parseInt(item.getDataValue('active_days'));
      
      return {
        channel_name: item.channel.name,
        category: item.channel.category,
        attribution_share: totalConversions > 0 ? (conversions / totalConversions * 100).toFixed(2) : '0.00',
        conversions: conversions,
        spend: spend,
        spend_share: totalSpend > 0 ? (spend / totalSpend * 100).toFixed(2) : '0.00',
        cpa: conversions > 0 ? (spend / conversions).toFixed(2) : 'N/A',
        active_days: activeDays,
        efficiency_ratio: totalSpend > 0 && totalConversions > 0 
          ? ((conversions / totalConversions) / (spend / totalSpend)).toFixed(2) 
          : '0.00'
      };
    });

    res.json({
      attribution_model: attribution_model,
      period: { start_date, end_date },
      summary: {
        total_conversions: totalConversions,
        total_spend: totalSpend,
        average_cpa: totalConversions > 0 ? (totalSpend / totalConversions).toFixed(2) : 'N/A',
        channels_analyzed: attributionData.length
      },
      channel_attribution: channelAttribution,
      recommendations: generateAttributionRecommendations(channelAttribution)
    });
  } catch (error) {
    console.error('Error fetching attribution analysis:', error);
    res.status(500).json({ error: 'Failed to fetch attribution analysis' });
  }
});

// GET /api/cmo/channel-trends - Channel performance trends
router.get('/channel-trends', async (req, res) => {
  try {
    const { 
      start_date = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      end_date = new Date().toISOString().split('T')[0],
      granularity = 'week',
      channel_ids 
    } = req.query;

    let channelFilter = {};
    if (channel_ids) {
      channelFilter.channel_id = { [Op.in]: channel_ids.split(',') };
    }

    const trendsData = await ChannelSpend.getTimeSeriesData(
      channel_ids ? channel_ids.split(',') : null,
      start_date,
      end_date
    );

    // Group data by time period
    const groupedTrends = {};
    trendsData.forEach(item => {
      const periodKey = granularity === 'week' 
        ? getWeekKey(item.date)
        : item.date;
      
      if (!groupedTrends[periodKey]) {
        groupedTrends[periodKey] = {};
      }
      
      const channelKey = item.channel.name;
      if (!groupedTrends[periodKey][channelKey]) {
        groupedTrends[periodKey][channelKey] = {
          spend: 0,
          impressions: 0,
          clicks: 0,
          conversions: 0
        };
      }
      
      groupedTrends[periodKey][channelKey].spend += parseFloat(item.spend_amount);
      groupedTrends[periodKey][channelKey].impressions += parseInt(item.impressions);
      groupedTrends[periodKey][channelKey].clicks += parseInt(item.clicks);
      groupedTrends[periodKey][channelKey].conversions += parseInt(item.conversions);
    });

    res.json({
      period: { start_date, end_date },
      granularity,
      trends: groupedTrends
    });
  } catch (error) {
    console.error('Error fetching channel trends:', error);
    res.status(500).json({ error: 'Failed to fetch channel trends' });
  }
});

// Helper functions
function generateCMOAlerts(revenueGrowth, paidRevenueGrowth, overallROAS, channels) {
  const alerts = [];
  
  if (revenueGrowth < -5) {
    alerts.push({
      type: 'warning',
      message: `Revenue declined by ${Math.abs(revenueGrowth).toFixed(1)}% compared to previous period`,
      priority: 'high'
    });
  }
  
  if (overallROAS < 2.0) {
    alerts.push({
      type: 'warning', 
      message: `Overall ROAS (${overallROAS.toFixed(2)}) is below recommended threshold of 2.0`,
      priority: 'medium'
    });
  }
  
  const inefficientChannels = channels.filter(ch => parseFloat(ch.efficiency_score) < 0.5);
  if (inefficientChannels.length > 0) {
    alerts.push({
      type: 'info',
      message: `${inefficientChannels.length} channels showing low efficiency - consider optimization`,
      priority: 'low'
    });
  }
  
  return alerts;
}

function generateAttributionRecommendations(channelData) {
  const recommendations = [];
  
  channelData.forEach(channel => {
    const efficiencyRatio = parseFloat(channel.efficiency_ratio);
    
    if (efficiencyRatio > 1.2) {
      recommendations.push({
        type: 'scale_up',
        channel: channel.channel_name,
        message: `Consider increasing budget for ${channel.channel_name} - high efficiency ratio of ${efficiencyRatio}`
      });
    } else if (efficiencyRatio < 0.8 && parseFloat(channel.spend) > 1000) {
      recommendations.push({
        type: 'optimize',
        channel: channel.channel_name,
        message: `Optimize or reduce ${channel.channel_name} spend - low efficiency ratio of ${efficiencyRatio}`
      });
    }
  });
  
  return recommendations.slice(0, 5); // Limit to top 5 recommendations
}

function getWeekKey(dateString) {
  const date = new Date(dateString);
  const year = date.getFullYear();
  const weekNumber = Math.ceil(((date - new Date(year, 0, 1)) / 86400000 + new Date(year, 0, 1).getDay() + 1) / 7);
  return `${year}-W${weekNumber.toString().padStart(2, '0')}`;
}

module.exports = router;