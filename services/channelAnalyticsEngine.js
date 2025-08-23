const { MarketingChannel, ChannelSpend, RevenueData } = require('../models');
const { Op, literal, fn, col } = require('sequelize');

class ChannelAnalyticsEngine {
  
  /**
   * Calculate Media Mix Modeling transformations for channels
   */
  static async calculateMMMTransformations(channelId, startDate, endDate, params = {}) {
    try {
      const {
        adstockRate = 0.5,
        saturationPoint = 10000,
        seasonalityAdjustment = true
      } = params;

      const spendData = await ChannelSpend.findAll({
        where: {
          channel_id: channelId,
          date: { [Op.between]: [startDate, endDate] }
        },
        order: [['date', 'ASC']]
      });

      if (spendData.length === 0) {
        return { error: 'No spend data found for the specified period' };
      }

      const transformations = spendData.map((record, index) => {
        const spend = parseFloat(record.spend_amount);
        
        // Calculate adstock transformation (carryover effects)
        let adstockedSpend = spend;
        if (index > 0 && adstockRate > 0) {
          // Simple adstock: current spend + (previous adstocked spend * decay rate)
          const prevAdstocked = index > 0 ? transformations[index - 1].adstocked_spend : 0;
          adstockedSpend = spend + (prevAdstocked * adstockRate);
        }

        // Calculate saturation transformation (diminishing returns)
        const saturatedSpend = this.applySaturationCurve(adstockedSpend, saturationPoint);

        // Apply seasonality adjustment if enabled
        let seasonalAdjustedSpend = saturatedSpend;
        if (seasonalityAdjustment) {
          const seasonalFactor = record.seasonality_index || 1.0;
          seasonalAdjustedSpend = saturatedSpend * seasonalFactor;
        }

        return {
          date: record.date,
          original_spend: spend,
          adstocked_spend: adstockedSpend,
          saturated_spend: saturatedSpend,
          seasonal_adjusted_spend: seasonalAdjustedSpend,
          saturation_level: adstockedSpend / saturationPoint
        };
      });

      return {
        channel_id: channelId,
        transformations,
        parameters: {
          adstock_rate: adstockRate,
          saturation_point: saturationPoint,
          seasonality_enabled: seasonalityAdjustment
        }
      };
    } catch (error) {
      console.error('Error calculating MMM transformations:', error);
      throw error;
    }
  }

  /**
   * Apply Hill saturation curve for diminishing returns
   */
  static applySaturationCurve(spend, saturationPoint, hillCoefficient = 2) {
    if (spend <= 0 || saturationPoint <= 0) return spend;
    
    // Hill transformation: spend^n / (saturation^n + spend^n)
    const spendPower = Math.pow(spend, hillCoefficient);
    const saturationPower = Math.pow(saturationPoint, hillCoefficient);
    
    return saturationPoint * (spendPower / (saturationPower + spendPower));
  }

  /**
   * Calculate channel attribution using various models
   */
  static async calculateChannelAttribution(channelIds, startDate, endDate, model = 'linear') {
    try {
      // Get channel spend and revenue data
      const [channelData, revenueData] = await Promise.all([
        ChannelSpend.findAll({
          where: {
            channel_id: { [Op.in]: channelIds },
            date: { [Op.between]: [startDate, endDate] }
          },
          include: [{
            model: MarketingChannel,
            as: 'channel',
            attributes: ['name', 'category', 'is_paid']
          }],
          order: [['date', 'ASC'], ['channel_id', 'ASC']]
        }),
        RevenueData.findAll({
          where: {
            date: { [Op.between]: [startDate, endDate] }
          },
          order: [['date', 'ASC']]
        })
      ]);

      // Group data by date for alignment
      const dataByDate = {};
      
      revenueData.forEach(revenue => {
        dataByDate[revenue.date] = {
          revenue: parseFloat(revenue.paid_revenue) || 0,
          channels: {}
        };
      });

      channelData.forEach(spend => {
        const dateKey = spend.date;
        if (dataByDate[dateKey]) {
          dataByDate[dateKey].channels[spend.channel_id] = {
            spend: parseFloat(spend.spend_amount),
            conversions: spend.conversions || 0,
            channel_name: spend.channel.name,
            category: spend.channel.category
          };
        }
      });

      // Apply attribution model
      const attributionResults = this.applyAttributionModel(dataByDate, model);
      
      return {
        model_used: model,
        period: { start_date: startDate, end_date: endDate },
        attribution_results: attributionResults
      };
    } catch (error) {
      console.error('Error calculating channel attribution:', error);
      throw error;
    }
  }

  /**
   * Apply different attribution models
   */
  static applyAttributionModel(dataByDate, model) {
    const channelTotals = {};
    let totalRevenue = 0;
    let totalSpend = 0;

    // First pass: calculate totals
    Object.values(dataByDate).forEach(dayData => {
      totalRevenue += dayData.revenue;
      
      Object.entries(dayData.channels).forEach(([channelId, channelData]) => {
        if (!channelTotals[channelId]) {
          channelTotals[channelId] = {
            total_spend: 0,
            total_conversions: 0,
            attributed_revenue: 0,
            channel_name: channelData.channel_name,
            category: channelData.category,
            days_active: 0
          };
        }
        channelTotals[channelId].total_spend += channelData.spend;
        channelTotals[channelId].total_conversions += channelData.conversions;
        channelTotals[channelId].days_active += 1;
        totalSpend += channelData.spend;
      });
    });

    // Second pass: apply attribution
    Object.entries(dataByDate).forEach(([date, dayData]) => {
      const dayChannels = Object.keys(dayData.channels);
      const dayTotalSpend = Object.values(dayData.channels).reduce((sum, ch) => sum + ch.spend, 0);
      
      if (dayTotalSpend === 0 || dayChannels.length === 0) return;

      dayChannels.forEach(channelId => {
        const channelData = dayData.channels[channelId];
        let attributedRevenue = 0;

        switch (model) {
          case 'first_touch':
            // First channel of the day gets full credit
            if (channelId === dayChannels[0]) {
              attributedRevenue = dayData.revenue;
            }
            break;

          case 'last_touch':
            // Last channel of the day gets full credit
            if (channelId === dayChannels[dayChannels.length - 1]) {
              attributedRevenue = dayData.revenue;
            }
            break;

          case 'linear':
            // Equal distribution among all active channels
            attributedRevenue = dayData.revenue / dayChannels.length;
            break;

          case 'spend_weighted':
            // Attribution based on spend proportion
            attributedRevenue = dayData.revenue * (channelData.spend / dayTotalSpend);
            break;

          case 'conversion_weighted':
            const dayTotalConversions = Object.values(dayData.channels).reduce((sum, ch) => sum + ch.conversions, 0);
            if (dayTotalConversions > 0) {
              attributedRevenue = dayData.revenue * (channelData.conversions / dayTotalConversions);
            }
            break;

          default:
            attributedRevenue = dayData.revenue / dayChannels.length;
        }

        channelTotals[channelId].attributed_revenue += attributedRevenue;
      });
    });

    // Calculate final metrics
    Object.values(channelTotals).forEach(channel => {
      channel.roas = channel.total_spend > 0 ? channel.attributed_revenue / channel.total_spend : 0;
      channel.cpa = channel.total_conversions > 0 ? channel.total_spend / channel.total_conversions : 0;
      channel.revenue_share = totalRevenue > 0 ? (channel.attributed_revenue / totalRevenue) * 100 : 0;
      channel.spend_share = totalSpend > 0 ? (channel.total_spend / totalSpend) * 100 : 0;
      channel.efficiency_ratio = channel.revenue_share / Math.max(channel.spend_share, 0.01);
    });

    return channelTotals;
  }

  /**
   * Calculate channel incrementality using causal inference techniques
   */
  static async calculateIncrementality(channelId, startDate, endDate, testPeriods = []) {
    try {
      // Get baseline and test period data
      const allSpendData = await ChannelSpend.findAll({
        where: {
          channel_id: channelId,
          date: { [Op.between]: [startDate, endDate] }
        },
        order: [['date', 'ASC']]
      });

      const revenueData = await RevenueData.findAll({
        where: {
          date: { [Op.between]: [startDate, endDate] }
        },
        order: [['date', 'ASC']]
      });

      // Align data by date
      const alignedData = this.alignDataByDate(allSpendData, revenueData);
      
      // Calculate baseline (periods with minimal/no spend)
      const baseline = this.calculateBaseline(alignedData);
      
      // Calculate incrementality for test periods
      const incrementalityResults = testPeriods.map(testPeriod => {
        const testData = alignedData.filter(d => 
          d.date >= testPeriod.start_date && d.date <= testPeriod.end_date
        );
        
        const totalSpend = testData.reduce((sum, d) => sum + d.spend, 0);
        const totalRevenue = testData.reduce((sum, d) => sum + d.revenue, 0);
        const expectedBaseline = testData.length * baseline.avg_daily_revenue;
        const incrementalRevenue = totalRevenue - expectedBaseline;
        
        return {
          period: testPeriod,
          total_spend: totalSpend,
          total_revenue: totalRevenue,
          baseline_revenue: expectedBaseline,
          incremental_revenue: Math.max(0, incrementalRevenue),
          incrementality_percentage: totalRevenue > 0 ? (incrementalRevenue / totalRevenue) * 100 : 0,
          iroas: totalSpend > 0 ? incrementalRevenue / totalSpend : 0
        };
      });

      return {
        channel_id: channelId,
        baseline_metrics: baseline,
        test_results: incrementalityResults,
        overall_incrementality: this.calculateOverallIncrementality(incrementalityResults)
      };
    } catch (error) {
      console.error('Error calculating incrementality:', error);
      throw error;
    }
  }

  static alignDataByDate(spendData, revenueData) {
    const aligned = [];
    const revenueByDate = {};
    
    revenueData.forEach(r => {
      revenueByDate[r.date] = parseFloat(r.paid_revenue) || 0;
    });
    
    spendData.forEach(s => {
      aligned.push({
        date: s.date,
        spend: parseFloat(s.spend_amount),
        revenue: revenueByDate[s.date] || 0,
        conversions: s.conversions || 0
      });
    });
    
    return aligned.sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  static calculateBaseline(alignedData) {
    // Define baseline as periods with spend below 10th percentile
    const spends = alignedData.map(d => d.spend).sort((a, b) => a - b);
    const baselineThreshold = spends[Math.floor(spends.length * 0.1)] || 0;
    
    const baselinePeriods = alignedData.filter(d => d.spend <= baselineThreshold);
    
    if (baselinePeriods.length === 0) {
      return { avg_daily_revenue: 0, avg_daily_spend: 0, data_points: 0 };
    }
    
    const totalRevenue = baselinePeriods.reduce((sum, d) => sum + d.revenue, 0);
    const totalSpend = baselinePeriods.reduce((sum, d) => sum + d.spend, 0);
    
    return {
      avg_daily_revenue: totalRevenue / baselinePeriods.length,
      avg_daily_spend: totalSpend / baselinePeriods.length,
      data_points: baselinePeriods.length,
      baseline_threshold: baselineThreshold
    };
  }

  static calculateOverallIncrementality(testResults) {
    if (testResults.length === 0) return null;
    
    const totalSpend = testResults.reduce((sum, r) => sum + r.total_spend, 0);
    const totalIncremental = testResults.reduce((sum, r) => sum + r.incremental_revenue, 0);
    
    return {
      total_incremental_revenue: totalIncremental,
      total_spend: totalSpend,
      overall_iroas: totalSpend > 0 ? totalIncremental / totalSpend : 0,
      avg_incrementality_percentage: testResults.reduce((sum, r) => sum + r.incrementality_percentage, 0) / testResults.length
    };
  }

  /**
   * Generate optimization recommendations for channels
   */
  static async generateChannelRecommendations(channelIds, currentBudget, targetROAS = 3.0) {
    try {
      const recommendations = [];
      
      for (const channelId of channelIds) {
        const channel = await MarketingChannel.findByPk(channelId);
        if (!channel) continue;

        // Get recent performance data (last 30 days)
        const endDate = new Date().toISOString().split('T')[0];
        const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        
        const recentSpend = await ChannelSpend.findAll({
          where: {
            channel_id: channelId,
            date: { [Op.between]: [startDate, endDate] }
          },
          attributes: [
            [fn('SUM', col('spend_amount')), 'total_spend'],
            [fn('SUM', col('conversions')), 'total_conversions'],
            [fn('AVG', col('spend_amount')), 'avg_daily_spend'],
            [fn('COUNT', col('id')), 'active_days']
          ],
          raw: true
        });

        if (!recentSpend[0] || !recentSpend[0].total_spend) continue;

        const performance = recentSpend[0];
        const currentSpend = parseFloat(performance.total_spend);
        const conversions = parseInt(performance.total_conversions);
        const currentROAS = this.estimateROAS(conversions, currentSpend);
        
        const recommendation = this.generateChannelRecommendation(
          channel,
          currentSpend,
          currentROAS,
          targetROAS,
          currentBudget
        );
        
        recommendations.push(recommendation);
      }

      return recommendations.sort((a, b) => b.priority_score - a.priority_score);
    } catch (error) {
      console.error('Error generating channel recommendations:', error);
      throw error;
    }
  }

  static generateChannelRecommendation(channel, currentSpend, currentROAS, targetROAS, totalBudget) {
    const saturationPoint = parseFloat(channel.saturation_point) || 10000;
    const effectiveness = parseFloat(channel.base_effectiveness) || 0.01;
    
    let action = 'maintain';
    let recommendedBudget = currentSpend;
    let priorityScore = 50;
    let reasoning = '';

    // Determine recommendation based on performance
    if (currentROAS > targetROAS * 1.2 && currentSpend < saturationPoint * 0.8) {
      action = 'scale_up';
      recommendedBudget = Math.min(currentSpend * 1.5, saturationPoint * 0.8);
      priorityScore = 80;
      reasoning = `High ROAS (${currentROAS.toFixed(2)}) with room to scale before saturation`;
    } else if (currentROAS < targetROAS * 0.7) {
      action = 'scale_down';
      recommendedBudget = currentSpend * 0.7;
      priorityScore = 70;
      reasoning = `Low ROAS (${currentROAS.toFixed(2)}) suggests inefficient spending`;
    } else if (currentSpend > saturationPoint * 0.9) {
      action = 'optimize';
      recommendedBudget = saturationPoint * 0.8;
      priorityScore = 60;
      reasoning = `Approaching saturation point - diminishing returns likely`;
    } else {
      reasoning = `Performance within acceptable range (ROAS: ${currentROAS.toFixed(2)})`;
    }

    return {
      channel_id: channel.id,
      channel_name: channel.name,
      category: channel.category,
      current_spend: currentSpend,
      recommended_budget: recommendedBudget,
      budget_change: recommendedBudget - currentSpend,
      budget_change_percentage: currentSpend > 0 ? ((recommendedBudget - currentSpend) / currentSpend) * 100 : 0,
      current_roas: currentROAS,
      action: action,
      priority_score: priorityScore,
      reasoning: reasoning,
      saturation_risk: currentSpend / saturationPoint
    };
  }

  static estimateROAS(conversions, spend, avgOrderValue = 150) {
    if (spend === 0) return 0;
    const estimatedRevenue = conversions * avgOrderValue;
    return estimatedRevenue / spend;
  }
}

module.exports = ChannelAnalyticsEngine;