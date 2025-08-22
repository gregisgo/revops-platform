const express = require('express');
const { body, validationResult } = require('express-validator');
const crypto = require('crypto');
const { Touchpoint, Contact, Company, Campaign } = require('../models');
const attributionEngine = require('../services/attributionEngine');
const logger = require('../utils/logger');

const router = express.Router();

// Webhook signature verification middleware
const verifyWebhookSignature = (req, res, next) => {
  const signature = req.get('X-Hub-Signature-256') || req.get('X-Signature-256');
  const webhookSecret = process.env.WEBHOOK_SECRET;

  if (!webhookSecret) {
    logger.warn('Webhook secret not configured');
    return next();
  }

  if (!signature) {
    return res.status(401).json({
      error: true,
      message: 'Missing webhook signature',
    });
  }

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(JSON.stringify(req.body))
    .digest('hex');

  const providedSignature = signature.replace('sha256=', '');

  if (!crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(providedSignature))) {
    logger.warn('Invalid webhook signature', { provided: providedSignature });
    return res.status(401).json({
      error: true,
      message: 'Invalid webhook signature',
    });
  }

  next();
};

// POST /webhooks/hubspot
router.post('/hubspot', verifyWebhookSignature, async (req, res) => {
  try {
    const events = Array.isArray(req.body) ? req.body : [req.body];

    for (const event of events) {
      await processHubSpotEvent(event, req.app.get('broadcast'));
    }

    logger.integration('HubSpot webhook processed', {
      event_count: events.length,
    });

    res.json({ success: true, processed: events.length });
  } catch (error) {
    logger.error('Error processing HubSpot webhook:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to process webhook',
    });
  }
});

// POST /webhooks/salesforce
router.post('/salesforce', verifyWebhookSignature, async (req, res) => {
  try {
    await processSalesforceEvent(req.body, req.app.get('broadcast'));

    logger.integration('Salesforce webhook processed', {
      event_type: req.body.eventType,
      object_id: req.body.sobject?.Id,
    });

    res.json({ success: true });
  } catch (error) {
    logger.error('Error processing Salesforce webhook:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to process webhook',
    });
  }
});

// POST /webhooks/google-ads
router.post('/google-ads', verifyWebhookSignature, async (req, res) => {
  try {
    await processGoogleAdsEvent(req.body, req.app.get('broadcast'));

    logger.integration('Google Ads webhook processed', {
      event_type: req.body.eventType,
    });

    res.json({ success: true });
  } catch (error) {
    logger.error('Error processing Google Ads webhook:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to process webhook',
    });
  }
});

// Generic tracking endpoint for custom events
router.post('/track', [
  body('event_type').notEmpty(),
  body('contact_email').optional().isEmail(),
  body('contact_id').optional().isUUID(),
], async (req, res) => {
  try {
    const validationErrors = validationResult(req);
    if (!validationErrors.isEmpty()) {
      return res.status(400).json({
        error: true,
        message: 'Validation failed',
        details: validationErrors.array(),
      });
    }

    const {
      event_type,
      contact_email,
      contact_id,
      campaign_id,
      utm_source,
      utm_medium,
      utm_campaign,
      page_url,
      ...metadata
    } = req.body;

    // Find or create contact
    let contact;
    if (contact_id) {
      contact = await Contact.findByPk(contact_id);
    } else if (contact_email) {
      contact = await Contact.findByEmail(contact_email);
    }

    if (!contact) {
      return res.status(404).json({
        error: true,
        message: 'Contact not found',
      });
    }

    // Create touchpoint
    const touchpoint = await Touchpoint.create({
      contact_id: contact.id,
      type: mapEventTypeToTouchpointType(event_type),
      channel: determineChannel(utm_source, utm_medium),
      platform: determinePlatform(utm_source),
      campaign_id: campaign_id || null,
      utm_source,
      utm_medium,
      utm_campaign,
      page_url,
      raw_data: metadata,
    });

    logger.info('Custom event tracked', {
      touchpoint_id: touchpoint.id,
      event_type,
      contact_id: contact.id,
    });

    res.json({
      success: true,
      touchpoint_id: touchpoint.id,
    });
  } catch (error) {
    logger.error('Error tracking custom event:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to track event',
    });
  }
});

// Helper functions
async function processHubSpotEvent(event, broadcast) {
  const { eventType, objectType, objectId, propertyName, propertyValue } = event;

  switch (eventType) {
    case 'contact.propertyChange':
      if (propertyName === 'lifecyclestage') {
        const contact = await Contact.findByCrmId(objectId, 'hubspot');
        if (contact) {
          await contact.update({ lifecycle_stage: propertyValue });
          broadcast('contact_updated', { id: contact.id, lifecycle_stage: propertyValue });
        }
      }
      break;

    case 'deal.propertyChange':
      if (propertyName === 'dealstage') {
        const opportunity = await Opportunity.findOne({
          where: { hubspot_deal_id: objectId },
        });
        if (opportunity) {
          await opportunity.updateStage(mapHubSpotStage(propertyValue));
          attributionEngine.queueAttribution(opportunity.id);
          broadcast('opportunity_updated', { id: opportunity.id, stage: opportunity.stage });
        }
      }
      break;
  }
}

async function processSalesforceEvent(event, broadcast) {
  // Process Salesforce webhook events
  // Implementation depends on Salesforce webhook configuration
}

async function processGoogleAdsEvent(event, broadcast) {
  // Process Google Ads conversion events
  // Implementation for offline conversion tracking
}

function mapEventTypeToTouchpointType(eventType) {
  const mapping = {
    'page_view': 'website_visit',
    'form_submit': 'form_submission',
    'email_open': 'email_open',
    'email_click': 'email_click',
    'ad_click': 'ad_click',
    'demo_request': 'demo_request',
    'trial_signup': 'trial_signup',
  };
  
  return mapping[eventType] || 'other';
}

function determineChannel(utmSource, utmMedium) {
  if (utmMedium === 'cpc' || utmMedium === 'ppc') return 'paid_search';
  if (utmMedium === 'social' && utmSource?.includes('facebook')) return 'social_paid';
  if (utmMedium === 'email') return 'email';
  if (utmMedium === 'display') return 'display';
  if (utmSource === 'google' && !utmMedium) return 'organic_search';
  
  return 'other';
}

function determinePlatform(utmSource) {
  const platformMapping = {
    'google': 'google',
    'facebook': 'facebook',
    'linkedin': 'linkedin',
    'twitter': 'twitter',
  };
  
  return platformMapping[utmSource?.toLowerCase()] || 'other';
}

function mapHubSpotStage(hubspotStage) {
  // Map HubSpot deal stages to our standard stages
  const stageMapping = {
    'appointmentscheduled': 'qualification',
    'qualifiedtobuy': 'needs_analysis',
    'presentationscheduled': 'value_proposition',
    'decisionmakerboughtin': 'decision_makers',
    'contractsent': 'proposal',
    'closedwon': 'closed_won',
    'closedlost': 'closed_lost',
  };
  
  return stageMapping[hubspotStage?.toLowerCase()] || 'prospecting';
}

module.exports = router;