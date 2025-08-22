const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const { Contact, Company, Touchpoint, Opportunity } = require('../models');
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

// GET /contacts
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().isLength({ min: 1 }),
  query('lifecycle_stage').optional().isIn(['subscriber', 'lead', 'marketing_qualified_lead', 'sales_qualified_lead', 'opportunity', 'customer', 'evangelist', 'other']),
  query('company_id').optional().isUUID(),
], handleValidationErrors, async (req, res) => {
  try {
    const { page = 1, limit = 20, search, lifecycle_stage, company_id } = req.query;
    const offset = (page - 1) * limit;
    const whereClause = {};

    if (search) {
      whereClause[Op.or] = [
        { first_name: { [Op.iLike]: `%${search}%` } },
        { last_name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { title: { [Op.iLike]: `%${search}%` } },
      ];
    }

    if (lifecycle_stage) {
      whereClause.lifecycle_stage = lifecycle_stage;
    }

    if (company_id) {
      whereClause.company_id = company_id;
    }

    const { count, rows: contacts } = await Contact.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['last_activity_date', 'DESC']],
      include: [
        {
          model: Company,
          as: 'company',
          attributes: ['id', 'name', 'domain'],
        },
      ],
    });

    res.json({
      success: true,
      data: contacts,
      pagination: {
        current_page: parseInt(page),
        per_page: parseInt(limit),
        total_items: count,
        total_pages: Math.ceil(count / limit),
      },
    });
  } catch (error) {
    logger.error('Error retrieving contacts:', error);
    res.status(500).json({ error: true, message: 'Failed to retrieve contacts' });
  }
});

// POST /contacts
router.post('/', [
  body('first_name').notEmpty(),
  body('last_name').notEmpty(),
  body('email').isEmail(),
  body('company_id').isUUID(),
], handleValidationErrors, async (req, res) => {
  try {
    const contact = await Contact.create(req.body);
    
    logger.info('Contact created', { contact_id: contact.id, email: contact.email });
    req.app.get('broadcast')('contact_created', contact);

    res.status(201).json({ success: true, data: contact });
  } catch (error) {
    logger.error('Error creating contact:', error);
    res.status(500).json({ error: true, message: 'Failed to create contact' });
  }
});

module.exports = router;