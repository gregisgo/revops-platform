const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const axios = require('axios');
const { Campaign, Contact, Company, Opportunity } = require('../models');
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

// GET /integrations/hubspot/contacts
router.get('/hubspot/contacts', [
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('after').optional().isString(),
], handleValidationErrors, async (req, res) => {
  try {
    const { limit = 20, after } = req.query;
    const hubspotApiKey = process.env.HUBSPOT_API_KEY;

    if (!hubspotApiKey) {
      return res.status(400).json({
        error: true,
        message: 'HubSpot API key not configured',
      });
    }

    const url = 'https://api.hubapi.com/crm/v3/objects/contacts';
    const params = {
      limit,
      properties: 'email,firstname,lastname,company,lifecyclestage,createdate,lastmodifieddate',
    };

    if (after) {
      params.after = after;
    }

    const response = await axios.get(url, {
      headers: {
        'Authorization': `Bearer ${hubspotApiKey}`,
        'Content-Type': 'application/json',
      },
      params,
    });

    const contacts = response.data.results || [];
    
    // Sync contacts to our database
    const syncResults = await syncHubSpotContacts(contacts);

    logger.integration('HubSpot contacts synced', {
      fetched: contacts.length,
      synced: syncResults.synced,
      errors: syncResults.errors,
    });

    res.json({
      success: true,
      data: {
        contacts: contacts,
        sync_results: syncResults,
        paging: response.data.paging,
      },
    });
  } catch (error) {
    logger.error('Error fetching HubSpot contacts:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to fetch HubSpot contacts',
    });
  }
});

// GET /integrations/google-ads/campaigns
router.get('/google-ads/campaigns', [
  query('customer_id').notEmpty(),
], handleValidationErrors, async (req, res) => {
  try {
    const { customer_id } = req.query;
    
    // This would integrate with Google Ads API
    // For now, return mock data structure
    const campaigns = await fetchGoogleAdsCampaigns(customer_id);

    res.json({
      success: true,
      data: campaigns,
    });
  } catch (error) {
    logger.error('Error fetching Google Ads campaigns:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to fetch Google Ads campaigns',
    });
  }
});

// POST /integrations/sync-campaigns
router.post('/sync-campaigns', [
  body('platform').isIn(['google_ads', 'facebook_ads', 'linkedin_ads']),
  body('account_id').notEmpty(),
], handleValidationErrors, async (req, res) => {
  try {
    const { platform, account_id } = req.body;
    
    let campaigns;
    switch (platform) {
      case 'google_ads':
        campaigns = await fetchGoogleAdsCampaigns(account_id);
        break;
      case 'facebook_ads':
        campaigns = await fetchFacebookCampaigns(account_id);
        break;
      case 'linkedin_ads':
        campaigns = await fetchLinkedInCampaigns(account_id);
        break;
      default:
        throw new Error('Unsupported platform');
    }

    const syncResults = await syncCampaigns(campaigns, platform);

    logger.integration('Campaigns synced', {
      platform,
      account_id,
      synced: syncResults.synced,
      updated: syncResults.updated,
    });

    res.json({
      success: true,
      data: syncResults,
    });
  } catch (error) {
    logger.error('Error syncing campaigns:', error);
    res.status(500).json({
      error: true,
      message: 'Failed to sync campaigns',
    });
  }
});

// Helper functions
async function syncHubSpotContacts(hubspotContacts) {
  let synced = 0;
  let errors = 0;

  for (const hsContact of hubspotContacts) {
    try {
      const properties = hsContact.properties;
      
      // Find or create company first
      let company;
      if (properties.company) {
        company = await Company.findOne({
          where: { name: properties.company },
        });
        
        if (!company) {
          company = await Company.create({
            name: properties.company,
            hubspot_company_id: hsContact.id, // This might need adjustment
          });
        }
      }

      // Find or create contact
      let contact = await Contact.findOne({
        where: { hubspot_contact_id: hsContact.id },
      });

      const contactData = {
        first_name: properties.firstname || '',
        last_name: properties.lastname || '',
        email: properties.email,
        lifecycle_stage: properties.lifecyclestage || 'lead',
        hubspot_contact_id: hsContact.id,
        company_id: company?.id || null,
      };

      if (contact) {
        await contact.update(contactData);
      } else {
        contact = await Contact.create(contactData);
      }

      synced++;
    } catch (error) {
      logger.error('Error syncing HubSpot contact:', error);
      errors++;
    }
  }

  return { synced, errors };
}

async function fetchGoogleAdsCampaigns(customerId) {
  // Mock implementation - replace with actual Google Ads API integration
  return [
    {
      id: '123456789',
      name: 'Search Campaign 1',
      status: 'ENABLED',
      budget: 1000,
      spend: 750,
      impressions: 10000,
      clicks: 500,
      conversions: 25,
    },
  ];
}

async function fetchFacebookCampaigns(accountId) {
  // Mock implementation - replace with actual Facebook Ads API integration
  return [
    {
      id: 'fb_123456',
      name: 'Facebook Lead Gen',
      status: 'ACTIVE',
      budget: 500,
      spend: 400,
      impressions: 50000,
      clicks: 1000,
      conversions: 50,
    },
  ];
}

async function fetchLinkedInCampaigns(accountId) {
  // Mock implementation - replace with actual LinkedIn Ads API integration
  return [
    {
      id: 'li_789012',
      name: 'LinkedIn Sponsored Content',
      status: 'ACTIVE',
      budget: 800,
      spend: 600,
      impressions: 25000,
      clicks: 300,
      conversions: 15,
    },
  ];
}

async function syncCampaigns(campaigns, platform) {
  let synced = 0;
  let updated = 0;

  for (const campaignData of campaigns) {
    try {
      let campaign = await Campaign.findOne({
        where: { platform_campaign_id: campaignData.id },
      });

      const syncData = {
        name: campaignData.name,
        platform,
        platform_campaign_id: campaignData.id,
        status: mapCampaignStatus(campaignData.status),
        spend_total: campaignData.spend,
        impressions: campaignData.impressions || 0,
        clicks: campaignData.clicks || 0,
        conversions: campaignData.conversions || 0,
        last_sync_date: new Date(),
      };

      if (campaign) {
        await campaign.update(syncData);
        updated++;
      } else {
        campaign = await Campaign.create({
          ...syncData,
          start_date: new Date(), // Default to today
        });
        synced++;
      }

      // Calculate derived metrics
      await campaign.calculateMetrics();
    } catch (error) {
      logger.error('Error syncing campaign:', error);
    }
  }

  return { synced, updated };
}

function mapCampaignStatus(platformStatus) {
  const statusMapping = {
    'ENABLED': 'active',
    'ACTIVE': 'active',
    'PAUSED': 'paused',
    'DISABLED': 'paused',
    'REMOVED': 'ended',
  };

  return statusMapping[platformStatus] || 'draft';
}

module.exports = router;