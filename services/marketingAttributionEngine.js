const { MarketingChannel, ChannelSpend, RevenueData } = require('../models');
const { Op, literal, fn, col } = require('sequelize');

class MarketingAttributionEngine {

  /**
   * Multi-Touch Attribution (MTA) with various models
   */
  static async runMultiTouchAttribution(startDate, endDate, model = 'data_driven', options = {}) {
    try {
      const {
        lookbackWindow = 30,
        conversionWindow = 7,
        decayRate = 0.7,
        positionWeights = { first: 0.4, middle: 0.2, last: 0.4 }
      } = options;

      // Get all touchpoint data (channel interactions)
      const touchpointData = await this.getTouchpointData(startDate, endDate, lookbackWindow);
      
      // Get conversion/revenue data
      const conversionData = await this.getConversionData(startDate, endDate);
      
      // Build customer journeys
      const customerJourneys = this.buildCustomerJourneys(touchpointData, conversionData, conversionWindow);
      
      // Apply attribution model
      const attributionResults = this.applyMTAModel(customerJourneys, model, options);
      
      // Calculate channel-level metrics
      const channelMetrics = this.calculateChannelMetrics(attributionResults);
      
      return {
        model_used: model,
        period: { start_date: startDate, end_date: endDate },
        parameters: options,
        total_journeys: customerJourneys.length,
        total_conversions: conversionData.length,
        channel_attribution: channelMetrics,
        journey_analysis: this.analyzeJourneyPatterns(customerJourneys)
      };
    } catch (error) {
      console.error('Error running multi-touch attribution:', error);
      throw error;
    }
  }

  /**
   * Get touchpoint data (channel interactions)
   */
  static async getTouchpointData(startDate, endDate, lookbackWindow) {
    const extendedStartDate = new Date(new Date(startDate).getTime() - lookbackWindow * 24 * 60 * 60 * 1000)
      .toISOString().split('T')[0];

    return await ChannelSpend.findAll({
      where: {
        date: { [Op.between]: [extendedStartDate, endDate] },
        spend_amount: { [Op.gt]: 0 }
      },
      include: [{
        model: MarketingChannel,
        as: 'channel',
        attributes: ['name', 'category', 'is_paid', 'attribution_model_preference']
      }],
      order: [['date', 'ASC']],
      attributes: ['date', 'channel_id', 'spend_amount', 'impressions', 'clicks', 'conversions']
    });
  }

  /**
   * Get conversion/revenue data
   */
  static async getConversionData(startDate, endDate) {
    return await RevenueData.findAll({
      where: {
        date: { [Op.between]: [startDate, endDate] },
        total_revenue: { [Op.gt]: 0 }
      },
      order: [['date', 'ASC']],
      attributes: ['date', 'total_revenue', 'paid_revenue', 'total_orders', 'new_customers']
    });
  }

  /**
   * Build customer journeys from touchpoint data
   */
  static buildCustomerJourneys(touchpointData, conversionData, conversionWindow) {
    const journeys = [];
    
    // Group touchpoints by date for easier processing
    const touchpointsByDate = {};
    touchpointData.forEach(tp => {
      if (!touchpointsByDate[tp.date]) {
        touchpointsByDate[tp.date] = [];
      }
      touchpointsByDate[tp.date].push(tp);
    });

    // Create journeys based on conversion events
    conversionData.forEach(conversion => {
      const conversionDate = new Date(conversion.date);
      const windowStart = new Date(conversionDate.getTime() - conversionWindow * 24 * 60 * 60 * 1000);
      
      // Find all touchpoints within the conversion window
      const journeyTouchpoints = [];
      
      for (let d = new Date(windowStart); d <= conversionDate; d.setDate(d.getDate() + 1)) {
        const dateKey = d.toISOString().split('T')[0];
        if (touchpointsByDate[dateKey]) {
          journeyTouchpoints.push(...touchpointsByDate[dateKey]);
        }
      }

      if (journeyTouchpoints.length > 0) {
        journeys.push({
          conversion_date: conversion.date,
          conversion_value: parseFloat(conversion.paid_revenue),
          total_orders: conversion.total_orders,
          touchpoints: journeyTouchpoints.sort((a, b) => new Date(a.date) - new Date(b.date)),
          journey_length: journeyTouchpoints.length,
          unique_channels: [...new Set(journeyTouchpoints.map(tp => tp.channel_id))].length
        });
      }
    });

    return journeys;
  }

  /**
   * Apply Multi-Touch Attribution model
   */
  static applyMTAModel(journeys, model, options) {
    const attributionResults = {};

    journeys.forEach(journey => {
      const touchpoints = journey.touchpoints;
      const conversionValue = journey.conversion_value;
      
      if (touchpoints.length === 0) return;

      // Calculate attribution weights for each touchpoint
      const weights = this.calculateAttributionWeights(touchpoints, model, options);
      
      // Apply weights to conversion value
      touchpoints.forEach((touchpoint, index) => {
        const channelId = touchpoint.channel_id;
        const channelName = touchpoint.channel.name;
        const weight = weights[index];
        const attributedValue = conversionValue * weight;
        
        if (!attributionResults[channelId]) {
          attributionResults[channelId] = {
            channel_id: channelId,
            channel_name: channelName,
            category: touchpoint.channel.category,
            attributed_revenue: 0,
            attributed_conversions: 0,
            touchpoint_count: 0,
            journey_participation: 0,
            avg_attribution_weight: 0,
            total_weight: 0
          };
        }
        
        attributionResults[channelId].attributed_revenue += attributedValue;
        attributionResults[channelId].attributed_conversions += weight * journey.total_orders;
        attributionResults[channelId].touchpoint_count += 1;
        attributionResults[channelId].total_weight += weight;
      });

      // Track journey participation
      const uniqueChannels = [...new Set(touchpoints.map(tp => tp.channel_id))];
      uniqueChannels.forEach(channelId => {
        if (attributionResults[channelId]) {
          attributionResults[channelId].journey_participation += 1;
        }
      });
    });

    // Calculate average weights
    Object.values(attributionResults).forEach(result => {
      result.avg_attribution_weight = result.touchpoint_count > 0 
        ? result.total_weight / result.touchpoint_count 
        : 0;
    });

    return attributionResults;
  }

  /**
   * Calculate attribution weights based on model
   */
  static calculateAttributionWeights(touchpoints, model, options) {
    const numTouchpoints = touchpoints.length;
    const weights = new Array(numTouchpoints).fill(0);

    switch (model) {
      case 'first_touch':
        weights[0] = 1.0;
        break;

      case 'last_touch':
        weights[numTouchpoints - 1] = 1.0;
        break;

      case 'linear':
        weights.fill(1.0 / numTouchpoints);
        break;

      case 'time_decay':
        const decayRate = options.decayRate || 0.7;
        let totalDecayWeight = 0;
        
        // Calculate decay weights (more recent touchpoints get higher weights)
        for (let i = 0; i < numTouchpoints; i++) {
          const daysFromConversion = numTouchpoints - 1 - i;
          const weight = Math.pow(decayRate, daysFromConversion);
          weights[i] = weight;
          totalDecayWeight += weight;
        }
        
        // Normalize weights to sum to 1
        if (totalDecayWeight > 0) {
          for (let i = 0; i < numTouchpoints; i++) {
            weights[i] /= totalDecayWeight;
          }
        }
        break;

      case 'position_based':
        const positionWeights = options.positionWeights || { first: 0.4, middle: 0.2, last: 0.4 };
        
        if (numTouchpoints === 1) {
          weights[0] = 1.0;
        } else if (numTouchpoints === 2) {
          weights[0] = positionWeights.first;
          weights[1] = positionWeights.last;
        } else {
          weights[0] = positionWeights.first;
          weights[numTouchpoints - 1] = positionWeights.last;
          const middleWeight = positionWeights.middle / (numTouchpoints - 2);
          for (let i = 1; i < numTouchpoints - 1; i++) {
            weights[i] = middleWeight;
          }
        }
        break;

      case 'data_driven':
        // Simplified data-driven model based on channel performance
        weights.fill(0);
        const channelPerformance = this.calculateChannelPerformance(touchpoints);
        let totalPerformance = 0;
        
        touchpoints.forEach((tp, index) => {
          const performance = channelPerformance[tp.channel_id] || 0.1;
          weights[index] = performance;
          totalPerformance += performance;
        });
        
        // Normalize
        if (totalPerformance > 0) {
          for (let i = 0; i < numTouchpoints; i++) {
            weights[i] /= totalPerformance;
          }
        } else {
          weights.fill(1.0 / numTouchpoints);
        }
        break;

      default:
        weights.fill(1.0 / numTouchpoints);
    }

    return weights;
  }

  /**
   * Calculate simple channel performance scores for data-driven attribution
   */
  static calculateChannelPerformance(touchpoints) {
    const performance = {};
    
    touchpoints.forEach(tp => {
      const channelId = tp.channel_id;
      const clicks = tp.clicks || 0;
      const impressions = tp.impressions || 1;
      const conversions = tp.conversions || 0;
      const spend = parseFloat(tp.spend_amount) || 0;
      
      // Simple performance score based on CTR, conversion rate, and efficiency
      const ctr = impressions > 0 ? clicks / impressions : 0;
      const conversionRate = clicks > 0 ? conversions / clicks : 0;
      const efficiency = spend > 0 ? conversions / spend : 0;
      
      performance[channelId] = (ctr * 0.3) + (conversionRate * 0.4) + (efficiency * 100 * 0.3);
    });
    
    return performance;
  }

  /**
   * Calculate channel-level metrics from attribution results
   */
  static calculateChannelMetrics(attributionResults) {
    const totalAttributedRevenue = Object.values(attributionResults)
      .reduce((sum, result) => sum + result.attributed_revenue, 0);
    
    return Object.values(attributionResults).map(result => {
      return {
        ...result,
        revenue_share: totalAttributedRevenue > 0 
          ? (result.attributed_revenue / totalAttributedRevenue) * 100 
          : 0,
        avg_touchpoints_per_journey: result.journey_participation > 0 
          ? result.touchpoint_count / result.journey_participation 
          : 0,
        conversion_assistance_ratio: result.journey_participation > 0 
          ? (result.touchpoint_count - result.attributed_conversions) / result.journey_participation 
          : 0
      };
    }).sort((a, b) => b.attributed_revenue - a.attributed_revenue);
  }

  /**
   * Analyze journey patterns
   */
  static analyzeJourneyPatterns(journeys) {
    const patterns = {
      avg_journey_length: 0,
      avg_unique_channels: 0,
      most_common_first_channels: {},
      most_common_last_channels: {},
      journey_length_distribution: {},
      channel_sequence_patterns: {}
    };

    if (journeys.length === 0) return patterns;

    // Calculate averages
    patterns.avg_journey_length = journeys.reduce((sum, j) => sum + j.journey_length, 0) / journeys.length;
    patterns.avg_unique_channels = journeys.reduce((sum, j) => sum + j.unique_channels, 0) / journeys.length;

    // Analyze first and last touch channels
    journeys.forEach(journey => {
      if (journey.touchpoints.length > 0) {
        const firstChannel = journey.touchpoints[0].channel.name;
        const lastChannel = journey.touchpoints[journey.touchpoints.length - 1].channel.name;
        
        patterns.most_common_first_channels[firstChannel] = (patterns.most_common_first_channels[firstChannel] || 0) + 1;
        patterns.most_common_last_channels[lastChannel] = (patterns.most_common_last_channels[lastChannel] || 0) + 1;
        
        // Journey length distribution
        const length = journey.journey_length;
        patterns.journey_length_distribution[length] = (patterns.journey_length_distribution[length] || 0) + 1;
      }
    });

    // Find common channel sequences
    journeys.forEach(journey => {
      if (journey.touchpoints.length >= 2) {
        const sequence = journey.touchpoints.map(tp => tp.channel.name).join(' -> ');
        patterns.channel_sequence_patterns[sequence] = (patterns.channel_sequence_patterns[sequence] || 0) + 1;
      }
    });

    // Sort and limit results
    patterns.most_common_first_channels = this.sortAndLimit(patterns.most_common_first_channels, 10);
    patterns.most_common_last_channels = this.sortAndLimit(patterns.most_common_last_channels, 10);
    patterns.channel_sequence_patterns = this.sortAndLimit(patterns.channel_sequence_patterns, 20);

    return patterns;
  }

  /**
   * Cross-Channel Impact Analysis
   */
  static async analyzeCrossChannelImpact(channelIds, startDate, endDate) {
    try {
      const impactAnalysis = {};
      
      for (const channelId of channelIds) {
        const channelImpact = await this.calculateChannelImpact(channelId, channelIds, startDate, endDate);
        impactAnalysis[channelId] = channelImpact;
      }
      
      return {
        period: { start_date: startDate, end_date: endDate },
        channel_impacts: impactAnalysis,
        cross_channel_synergies: this.identifySynergies(impactAnalysis),
        recommendations: this.generateCrossChannelRecommendations(impactAnalysis)
      };
    } catch (error) {
      console.error('Error analyzing cross-channel impact:', error);
      throw error;
    }
  }

  static async calculateChannelImpact(targetChannelId, allChannelIds, startDate, endDate) {
    // Get spend data for all channels
    const allChannelsSpend = await ChannelSpend.findAll({
      where: {
        channel_id: { [Op.in]: allChannelIds },
        date: { [Op.between]: [startDate, endDate] }
      },
      include: [{
        model: MarketingChannel,
        as: 'channel',
        attributes: ['name', 'category']
      }],
      order: [['date', 'ASC']]
    });

    // Get revenue data
    const revenueData = await RevenueData.findAll({
      where: {
        date: { [Op.between]: [startDate, endDate] }
      },
      order: [['date', 'ASC']]
    });

    // Calculate correlations and impacts
    const targetChannel = allChannelsSpend.find(cs => cs.channel_id === targetChannelId);
    const targetChannelName = targetChannel ? targetChannel.channel.name : 'Unknown';
    
    const correlations = {};
    const synergies = {};
    
    for (const otherId of allChannelIds) {
      if (otherId !== targetChannelId) {
        const correlation = this.calculateSpendCorrelation(
          allChannelsSpend.filter(cs => cs.channel_id === targetChannelId),
          allChannelsSpend.filter(cs => cs.channel_id === otherId)
        );
        
        const otherChannel = allChannelsSpend.find(cs => cs.channel_id === otherId);
        const otherChannelName = otherChannel ? otherChannel.channel.name : 'Unknown';
        
        correlations[otherId] = {
          channel_name: otherChannelName,
          correlation: correlation,
          relationship_strength: this.interpretCorrelation(correlation)
        };
        
        // Calculate synergy score
        synergies[otherId] = this.calculateSynergyScore(targetChannelId, otherId, allChannelsSpend, revenueData);
      }
    }
    
    return {
      channel_id: targetChannelId,
      channel_name: targetChannelName,
      spend_correlations: correlations,
      channel_synergies: synergies,
      overall_impact_score: this.calculateOverallImpactScore(correlations, synergies)
    };
  }

  static calculateSpendCorrelation(channel1Data, channel2Data) {
    if (channel1Data.length === 0 || channel2Data.length === 0) return 0;
    
    // Align data by date
    const alignedData = [];
    const data1ByDate = {};
    const data2ByDate = {};
    
    channel1Data.forEach(d => { data1ByDate[d.date] = parseFloat(d.spend_amount); });
    channel2Data.forEach(d => { data2ByDate[d.date] = parseFloat(d.spend_amount); });
    
    const commonDates = Object.keys(data1ByDate).filter(date => data2ByDate[date] !== undefined);
    
    if (commonDates.length < 2) return 0;
    
    const x = commonDates.map(date => data1ByDate[date]);
    const y = commonDates.map(date => data2ByDate[date]);
    
    return this.pearsonCorrelation(x, y);
  }

  static pearsonCorrelation(x, y) {
    if (x.length !== y.length || x.length === 0) return 0;
    
    const n = x.length;
    const sumX = x.reduce((sum, val) => sum + val, 0);
    const sumY = y.reduce((sum, val) => sum + val, 0);
    const sumXY = x.reduce((sum, val, i) => sum + val * y[i], 0);
    const sumXX = x.reduce((sum, val) => sum + val * val, 0);
    const sumYY = y.reduce((sum, val) => sum + val * val, 0);
    
    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY));
    
    return denominator === 0 ? 0 : numerator / denominator;
  }

  static interpretCorrelation(correlation) {
    const abs = Math.abs(correlation);
    if (abs >= 0.7) return 'Strong';
    if (abs >= 0.5) return 'Moderate';
    if (abs >= 0.3) return 'Weak';
    return 'Very Weak';
  }

  static calculateSynergyScore(channel1Id, channel2Id, allSpendData, revenueData) {
    // Simplified synergy calculation based on combined performance
    // This would be more sophisticated in a real implementation
    
    const channel1Spend = allSpendData.filter(cs => cs.channel_id === channel1Id);
    const channel2Spend = allSpendData.filter(cs => cs.channel_id === channel2Id);
    
    if (channel1Spend.length === 0 || channel2Spend.length === 0) return 0;
    
    // Calculate days when both channels were active
    const channel1Dates = new Set(channel1Spend.map(cs => cs.date));
    const channel2Dates = new Set(channel2Spend.map(cs => cs.date));
    const overlappingDates = [...channel1Dates].filter(date => channel2Dates.has(date));
    
    if (overlappingDates.length === 0) return 0;
    
    // Calculate performance on overlapping vs non-overlapping days
    const revenueByDate = {};
    revenueData.forEach(r => { revenueByDate[r.date] = parseFloat(r.paid_revenue) || 0; });
    
    const overlappingRevenue = overlappingDates
      .map(date => revenueByDate[date] || 0)
      .reduce((sum, rev) => sum + rev, 0) / overlappingDates.length;
    
    const allDates = [...new Set([...channel1Dates, ...channel2Dates])];
    const totalRevenue = allDates
      .map(date => revenueByDate[date] || 0)
      .reduce((sum, rev) => sum + rev, 0) / allDates.length;
    
    // Synergy score: how much better performance is when both channels are active
    return totalRevenue > 0 ? (overlappingRevenue - totalRevenue) / totalRevenue : 0;
  }

  static calculateOverallImpactScore(correlations, synergies) {
    const correlationValues = Object.values(correlations).map(c => Math.abs(c.correlation));
    const synergyValues = Object.values(synergies);
    
    const avgCorrelation = correlationValues.length > 0 
      ? correlationValues.reduce((sum, val) => sum + val, 0) / correlationValues.length 
      : 0;
    
    const avgSynergy = synergyValues.length > 0 
      ? synergyValues.reduce((sum, val) => sum + val, 0) / synergyValues.length 
      : 0;
    
    return (avgCorrelation * 0.6) + (avgSynergy * 0.4);
  }

  static identifySynergies(impactAnalysis) {
    const synergies = [];
    
    Object.values(impactAnalysis).forEach(channelImpact => {
      Object.entries(channelImpact.channel_synergies).forEach(([otherId, synergyScore]) => {
        if (synergyScore > 0.1) { // Significant positive synergy
          const otherChannelData = impactAnalysis[otherId];
          if (otherChannelData) {
            synergies.push({
              channel_1: channelImpact.channel_name,
              channel_2: otherChannelData.channel_name,
              synergy_score: synergyScore,
              recommendation: synergyScore > 0.3 
                ? 'Strong synergy - coordinate campaigns' 
                : 'Moderate synergy - consider joint planning'
            });
          }
        }
      });
    });
    
    return synergies.sort((a, b) => b.synergy_score - a.synergy_score).slice(0, 10);
  }

  static generateCrossChannelRecommendations(impactAnalysis) {
    const recommendations = [];
    
    Object.values(impactAnalysis).forEach(channelImpact => {
      const strongCorrelations = Object.values(channelImpact.spend_correlations)
        .filter(c => Math.abs(c.correlation) > 0.5);
      
      if (strongCorrelations.length > 0) {
        const positiveCorrelations = strongCorrelations.filter(c => c.correlation > 0);
        const negativeCorrelations = strongCorrelations.filter(c => c.correlation < 0);
        
        if (positiveCorrelations.length > 0) {
          recommendations.push({
            type: 'coordination',
            channel: channelImpact.channel_name,
            message: `${channelImpact.channel_name} shows positive correlation with ${positiveCorrelations.length} other channel(s). Consider coordinated budget planning.`,
            priority: 'medium'
          });
        }
        
        if (negativeCorrelations.length > 0) {
          recommendations.push({
            type: 'optimization',
            channel: channelImpact.channel_name,
            message: `${channelImpact.channel_name} shows negative correlation with ${negativeCorrelations.length} other channel(s). Review for potential cannibalization.`,
            priority: 'high'
          });
        }
      }
      
      if (channelImpact.overall_impact_score < 0.2) {
        recommendations.push({
          type: 'review',
          channel: channelImpact.channel_name,
          message: `${channelImpact.channel_name} shows low cross-channel impact. Consider independent optimization or testing.`,
          priority: 'low'
        });
      }
    });
    
    return recommendations.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }

  // Helper function
  static sortAndLimit(obj, limit) {
    return Object.entries(obj)
      .sort(([,a], [,b]) => b - a)
      .slice(0, limit)
      .reduce((result, [key, value]) => {
        result[key] = value;
        return result;
      }, {});
  }
}

module.exports = MarketingAttributionEngine;