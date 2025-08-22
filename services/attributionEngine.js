const { Touchpoint, Attribution, Opportunity, Campaign } = require('../models');
const { Op } = require('../utils/database');
const logger = require('../utils/logger');

class AttributionEngine {
  constructor() {
    this.models = ['first_touch', 'last_touch', 'linear', 'time_decay', 'position_based'];
    this.processingQueue = [];
    this.isProcessing = false;
  }

  // Main attribution calculation method
  async processAttribution(opportunityId, models = this.models) {
    const startTime = Date.now();
    
    try {
      logger.attribution('Starting attribution processing', { opportunity_id: opportunityId });

      const opportunity = await Opportunity.findByPk(opportunityId);
      if (!opportunity) {
        throw new Error(`Opportunity ${opportunityId} not found`);
      }

      // Get all touchpoints for this opportunity
      const touchpoints = await Touchpoint.findByOpportunity(opportunityId, {
        order: [['timestamp', 'ASC']],
        include: [{ model: Campaign, as: 'campaign' }],
      });

      if (touchpoints.length === 0) {
        logger.attribution('No touchpoints found for opportunity', { opportunity_id: opportunityId });
        return;
      }

      // Mark first and last touch
      await this.markTouchpointPositions(touchpoints);

      // Process each attribution model
      for (const model of models) {
        await this.calculateModelAttribution(opportunity, touchpoints, model);
      }

      const duration = Date.now() - startTime;
      logger.performance('Attribution processing completed', duration, {
        opportunity_id: opportunityId,
        touchpoint_count: touchpoints.length,
        models_processed: models.length,
      });

    } catch (error) {
      logger.error('Error in attribution processing:', error);
      throw error;
    }
  }

  // Mark first and last touch positions
  async markTouchpointPositions(touchpoints) {
    if (touchpoints.length === 0) return;

    // Reset all position flags
    await Touchpoint.update(
      { is_first_touch: false, is_last_touch: false },
      { 
        where: { 
          id: { [Op.in]: touchpoints.map(t => t.id) }
        }
      }
    );

    // Mark first touch
    const firstTouchpoint = touchpoints[0];
    await firstTouchpoint.update({ is_first_touch: true });

    // Mark last touch (could be same as first if only one touchpoint)
    const lastTouchpoint = touchpoints[touchpoints.length - 1];
    await lastTouchpoint.update({ is_last_touch: true });

    // Mark conversion touchpoints
    const conversionTypes = ['form_submission', 'demo_request', 'trial_signup', 'contract_signed'];
    for (const touchpoint of touchpoints) {
      if (conversionTypes.includes(touchpoint.type)) {
        await touchpoint.update({ is_conversion_touch: true });
      }
    }
  }

  // Calculate attribution for a specific model
  async calculateModelAttribution(opportunity, touchpoints, model) {
    try {
      // Clear existing attributions for this model
      await Attribution.destroy({
        where: {
          opportunity_id: opportunity.id,
          attribution_model: model,
        },
      });

      const totalRevenue = parseFloat(opportunity.amount);
      const attributions = [];

      for (let i = 0; i < touchpoints.length; i++) {
        const touchpoint = touchpoints[i];
        const weight = this.calculateWeight(touchpoint, touchpoints, model, i);
        
        if (weight > 0) {
          const attribution = {
            opportunity_id: opportunity.id,
            touchpoint_id: touchpoint.id,
            campaign_id: touchpoint.campaign_id,
            attribution_model: model,
            attribution_weight: weight,
            revenue_attributed: totalRevenue * weight,
            channel: touchpoint.channel,
            platform: touchpoint.platform,
            utm_source: touchpoint.utm_source,
            utm_medium: touchpoint.utm_medium,
            utm_campaign: touchpoint.utm_campaign,
            touchpoint_timestamp: touchpoint.timestamp,
            conversion_timestamp: opportunity.actual_close_date || opportunity.expected_close_date,
            touchpoint_position: i + 1,
            total_touchpoints: touchpoints.length,
            confidence_score: this.calculateConfidenceScore(touchpoint, touchpoints),
          };

          attributions.push(attribution);
        }
      }

      // Bulk create attributions
      await Attribution.bulkCreate(attributions);

      logger.attribution('Model attribution calculated', {
        model,
        opportunity_id: opportunity.id,
        attributions_created: attributions.length,
        total_revenue: totalRevenue,
      });

    } catch (error) {
      logger.error(`Error calculating ${model} attribution:`, error);
      throw error;
    }
  }

  // Calculate attribution weight based on model
  calculateWeight(touchpoint, allTouchpoints, model, index) {
    const totalTouchpoints = allTouchpoints.length;

    switch (model) {
      case 'first_touch':
        return touchpoint.is_first_touch ? 1.0 : 0.0;

      case 'last_touch':
        return touchpoint.is_last_touch ? 1.0 : 0.0;

      case 'linear':
        return 1.0 / totalTouchpoints;

      case 'time_decay':
        return this.calculateTimeDecayWeight(touchpoint, allTouchpoints);

      case 'position_based':
        if (touchpoint.is_first_touch) return 0.4;
        if (touchpoint.is_last_touch) return 0.4;
        const middleWeight = totalTouchpoints > 2 ? 0.2 / (totalTouchpoints - 2) : 0.0;
        return middleWeight;

      default:
        return 1.0 / totalTouchpoints;
    }
  }

  // Calculate time decay weight
  calculateTimeDecayWeight(touchpoint, allTouchpoints) {
    const latestTimestamp = Math.max(...allTouchpoints.map(t => new Date(t.timestamp).getTime()));
    const touchpointTimestamp = new Date(touchpoint.timestamp).getTime();
    const daysDifference = (latestTimestamp - touchpointTimestamp) / (1000 * 60 * 60 * 24);
    
    // Exponential decay with 7-day half-life
    const weight = Math.pow(0.5, daysDifference / 7);
    
    // Normalize weights
    const totalWeight = allTouchpoints.reduce((sum, t) => {
      const tDays = (latestTimestamp - new Date(t.timestamp).getTime()) / (1000 * 60 * 60 * 24);
      return sum + Math.pow(0.5, tDays / 7);
    }, 0);

    return totalWeight > 0 ? weight / totalWeight : 0;
  }

  // Calculate confidence score for attribution
  calculateConfidenceScore(touchpoint, allTouchpoints) {
    let score = 0.5; // Base score

    // Higher confidence for conversion touchpoints
    if (touchpoint.is_conversion_touch) {
      score += 0.3;
    }

    // Higher confidence for first/last touch
    if (touchpoint.is_first_touch || touchpoint.is_last_touch) {
      score += 0.2;
    }

    // Lower confidence with more touchpoints (more complex attribution)
    const complexityPenalty = Math.min(0.3, (allTouchpoints.length - 1) * 0.05);
    score -= complexityPenalty;

    // Higher confidence for paid media (more trackable)
    if (touchpoint.isPaidMedia()) {
      score += 0.1;
    }

    return Math.max(0.1, Math.min(1.0, score));
  }

  // Process attribution queue
  async processQueue() {
    if (this.isProcessing || this.processingQueue.length === 0) {
      return;
    }

    this.isProcessing = true;

    while (this.processingQueue.length > 0) {
      const { opportunityId, models } = this.processingQueue.shift();
      
      try {
        await this.processAttribution(opportunityId, models);
      } catch (error) {
        logger.error('Error processing attribution queue item:', error);
      }
    }

    this.isProcessing = false;
  }

  // Add opportunity to attribution queue
  queueAttribution(opportunityId, models = this.models) {
    // Avoid duplicate entries
    const exists = this.processingQueue.find(item => item.opportunityId === opportunityId);
    if (!exists) {
      this.processingQueue.push({ opportunityId, models });
      logger.attribution('Opportunity queued for attribution', { opportunity_id: opportunityId });
    }

    // Process queue asynchronously
    setImmediate(() => this.processQueue());
  }

  // Get attribution summary for an opportunity
  async getAttributionSummary(opportunityId, model = 'linear') {
    try {
      const attributions = await Attribution.findByOpportunity(opportunityId, model);
      
      const summary = {
        model,
        total_touchpoints: attributions.length,
        total_revenue_attributed: attributions.reduce((sum, a) => sum + parseFloat(a.revenue_attributed), 0),
        channels: {},
        campaigns: {},
        timeline: attributions.map(a => ({
          timestamp: a.touchpoint_timestamp,
          channel: a.channel,
          weight: parseFloat(a.attribution_weight),
          revenue: parseFloat(a.revenue_attributed),
        })),
      };

      // Group by channel
      attributions.forEach(a => {
        if (!summary.channels[a.channel]) {
          summary.channels[a.channel] = { revenue: 0, weight: 0, count: 0 };
        }
        summary.channels[a.channel].revenue += parseFloat(a.revenue_attributed);
        summary.channels[a.channel].weight += parseFloat(a.attribution_weight);
        summary.channels[a.channel].count += 1;
      });

      // Group by campaign
      attributions.forEach(a => {
        if (a.campaign_id) {
          if (!summary.campaigns[a.campaign_id]) {
            summary.campaigns[a.campaign_id] = { revenue: 0, weight: 0, count: 0 };
          }
          summary.campaigns[a.campaign_id].revenue += parseFloat(a.revenue_attributed);
          summary.campaigns[a.campaign_id].weight += parseFloat(a.attribution_weight);
          summary.campaigns[a.campaign_id].count += 1;
        }
      });

      return summary;
    } catch (error) {
      logger.error('Error generating attribution summary:', error);
      throw error;
    }
  }

  // Reprocess attribution for all opportunities in date range
  async reprocessAttributions(startDate, endDate, models = this.models) {
    try {
      const opportunities = await Opportunity.findAll({
        where: {
          created_at: {
            [Op.between]: [startDate, endDate],
          },
        },
      });

      logger.attribution('Starting bulk reprocessing', {
        opportunity_count: opportunities.length,
        date_range: { start: startDate, end: endDate },
        models,
      });

      for (const opportunity of opportunities) {
        this.queueAttribution(opportunity.id, models);
      }

    } catch (error) {
      logger.error('Error in bulk attribution reprocessing:', error);
      throw error;
    }
  }
}

// Create singleton instance
const attributionEngine = new AttributionEngine();

module.exports = attributionEngine;