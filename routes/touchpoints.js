const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { Touchpoint, Contact, Campaign } = require('../models');
const attributionEngine = require('../services/attributionEngine');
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

// POST /touchpoints - Create new touchpoint
router.post('/', [
  body('contact_id').isUUID(),
  body('type').isIn(['ad_click', 'ad_impression', 'email_open', 'email_click', 'website_visit', 'form_submission', 'content_download', 'webinar_attendance', 'event_attendance', 'sales_call', 'demo_request', 'trial_signup', 'proposal_sent', 'contract_signed', 'other']),
  body('channel').isIn(['organic_search', 'paid_search', 'social_organic', 'social_paid', 'email', 'direct', 'referral', 'display', 'video', 'webinar', 'event', 'sales', 'other']),
  body('platform').isIn(['google', 'facebook', 'linkedin', 'twitter', 'youtube', 'email', 'website', 'salesforce', 'hubspot', 'other']),
], handleValidationErrors, async (req, res) => {
  try {
    const touchpointData = {
      ...req.body,
      timestamp: req.body.timestamp || new Date(),
    };

    const touchpoint = await Touchpoint.create(touchpointData);

    // If this touchpoint is associated with an opportunity, trigger attribution
    if (touchpoint.opportunity_id) {
      attributionEngine.queueAttribution(touchpoint.opportunity_id);
    }

    logger.info('Touchpoint created', {
      touchpoint_id: touchpoint.id,
      contact_id: touchpoint.contact_id,
      type: touchpoint.type,
      channel: touchpoint.channel,
    });

    // Broadcast real-time update
    req.app.get('broadcast')('touchpoint_created', {
      id: touchpoint.id,
      type: touchpoint.type,
      channel: touchpoint.channel,
      contact_id: touchpoint.contact_id,
    });

    res.status(201).json({
      success: true,
      data: touchpoint,
      message: 'Touchpoint created successfully',
    });
  } catch (error) {
    logger.error('Error creating touchpoint:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to create touchpoint',
    });
  }
});

// GET /touchpoints/contact/:id - Get touchpoints for a contact
router.get('/contact/:id', [
  param('id').isUUID(),
  query('limit').optional().isInt({ min: 1, max: 100 }),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;
    const { limit = 50 } = req.query;

    const touchpoints = await Touchpoint.findByContact(id, {
      limit: parseInt(limit),
      include: [
        {
          model: Campaign,
          as: 'campaign',
          attributes: ['id', 'name', 'platform'],
        },
      ],
    });

    res.json({
      success: true,
      data: touchpoints,
    });
  } catch (error) {
    logger.error('Error retrieving contact touchpoints:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve touchpoints',
    });
  }
});

// GET /touchpoints/opportunity/:id - Get touchpoints for an opportunity
router.get('/opportunity/:id', [
  param('id').isUUID(),
], handleValidationErrors, async (req, res) => {
  try {
    const { id } = req.params;

    const touchpoints = await Touchpoint.findByOpportunity(id, {
      include: [
        {
          model: Contact,
          as: 'contact',
          attributes: ['id', 'first_name', 'last_name', 'email'],
        },
        {
          model: Campaign,
          as: 'campaign',
          attributes: ['id', 'name', 'platform'],
        },
      ],
    });

    res.json({
      success: true,
      data: touchpoints,
    });
  } catch (error) {
    logger.error('Error retrieving opportunity touchpoints:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve touchpoints',
    });
  }
});

// GET /touchpoints/conversions - Get conversion touchpoints
router.get('/conversions', [
  query('start_date').optional().isISO8601(),
  query('end_date').optional().isISO8601(),
  query('type').optional().isIn(['form_submission', 'demo_request', 'trial_signup', 'contract_signed']),
], handleValidationErrors, async (req, res) => {
  try {
    const { start_date, end_date, type } = req.query;

    const dateRange = {};
    if (start_date && end_date) {
      dateRange.start = start_date;
      dateRange.end = end_date;
    }

    const conversions = await Touchpoint.findConversions(dateRange);

    // Filter by type if specified
    let filteredConversions = conversions;
    if (type) {
      filteredConversions = conversions.filter(c => c.type === type);
    }

    res.json({
      success: true,
      data: filteredConversions,
      total: filteredConversions.length,
    });
  } catch (error) {
    logger.error('Error retrieving conversion touchpoints:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to retrieve conversions',
    });
  }
});

module.exports = router;