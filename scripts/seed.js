const { 
  Company, 
  Contact, 
  Opportunity, 
  Campaign, 
  Touchpoint,
  FinancialTransaction 
} = require('../models');
const logger = require('../utils/logger');

async function seedDatabase() {
  try {
    logger.info('Starting database seeding...');

    // Create sample companies
    const companies = await Company.bulkCreate([
      {
        name: 'Acme Corp',
        domain: 'acme.com',
        industry: 'Technology',
        employee_count: 500,
        annual_revenue: 5000000,
        lifecycle_stage: 'customer',
      },
      {
        name: 'Beta Industries',
        domain: 'betaindustries.com',
        industry: 'Manufacturing',
        employee_count: 200,
        annual_revenue: 2000000,
        lifecycle_stage: 'opportunity',
      },
      {
        name: 'Gamma Solutions',
        domain: 'gamma.co',
        industry: 'Consulting',
        employee_count: 50,
        annual_revenue: 500000,
        lifecycle_stage: 'sales_qualified_lead',
      },
    ]);

    logger.info(`Created ${companies.length} sample companies`);

    // Create sample contacts
    const contacts = await Contact.bulkCreate([
      {
        first_name: 'John',
        last_name: 'Smith',
        email: 'john.smith@acme.com',
        title: 'CEO',
        company_id: companies[0].id,
        lifecycle_stage: 'customer',
        is_primary_contact: true,
        lead_score: 85,
      },
      {
        first_name: 'Jane',
        last_name: 'Doe',
        email: 'jane.doe@betaindustries.com',
        title: 'VP Marketing',
        company_id: companies[1].id,
        lifecycle_stage: 'opportunity',
        is_primary_contact: true,
        lead_score: 72,
      },
      {
        first_name: 'Bob',
        last_name: 'Wilson',
        email: 'bob@gamma.co',
        title: 'Founder',
        company_id: companies[2].id,
        lifecycle_stage: 'sales_qualified_lead',
        is_primary_contact: true,
        lead_score: 68,
      },
    ]);

    logger.info(`Created ${contacts.length} sample contacts`);

    // Create sample campaigns
    const campaigns = await Campaign.bulkCreate([
      {
        name: 'Google Search - Enterprise Software',
        platform: 'google_ads',
        platform_campaign_id: 'goog_12345',
        status: 'active',
        budget_total: 10000,
        budget_daily: 100,
        spend_total: 7500,
        impressions: 50000,
        clicks: 1500,
        conversions: 75,
        leads: 60,
        start_date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
        utm_source: 'google',
        utm_medium: 'cpc',
        utm_campaign: 'enterprise_software',
      },
      {
        name: 'LinkedIn - B2B Lead Gen',
        platform: 'linkedin_ads',
        platform_campaign_id: 'li_67890',
        status: 'active',
        budget_total: 5000,
        budget_daily: 50,
        spend_total: 3200,
        impressions: 25000,
        clicks: 800,
        conversions: 40,
        leads: 35,
        start_date: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000), // 20 days ago
        utm_source: 'linkedin',
        utm_medium: 'cpc',
        utm_campaign: 'b2b_leadgen',
      },
      {
        name: 'Content Marketing - Whitepaper',
        platform: 'content',
        status: 'active',
        budget_total: 2000,
        spend_total: 1500,
        conversions: 120,
        leads: 100,
        start_date: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000), // 45 days ago
        utm_source: 'website',
        utm_medium: 'content',
        utm_campaign: 'whitepaper_download',
      },
    ]);

    logger.info(`Created ${campaigns.length} sample campaigns`);

    // Create sample opportunities
    const opportunities = await Opportunity.bulkCreate([
      {
        name: 'Acme Corp - Enterprise License',
        company_id: companies[0].id,
        primary_contact_id: contacts[0].id,
        amount: 50000,
        stage: 'closed_won',
        probability: 100,
        expected_close_date: new Date(),
        actual_close_date: new Date(),
        first_touch_campaign_id: campaigns[0].id,
        lead_source: 'Google Ads',
        type: 'new_business',
        annual_contract_value: 50000,
        contract_term_months: 12,
      },
      {
        name: 'Beta Industries - Implementation',
        company_id: companies[1].id,
        primary_contact_id: contacts[1].id,
        amount: 25000,
        stage: 'proposal',
        probability: 75,
        expected_close_date: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000), // 15 days from now
        first_touch_campaign_id: campaigns[1].id,
        lead_source: 'LinkedIn Ads',
        type: 'new_business',
        annual_contract_value: 25000,
        contract_term_months: 12,
      },
      {
        name: 'Gamma Solutions - Consulting',
        company_id: companies[2].id,
        primary_contact_id: contacts[2].id,
        amount: 15000,
        stage: 'qualification',
        probability: 40,
        expected_close_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
        first_touch_campaign_id: campaigns[2].id,
        lead_source: 'Content Marketing',
        type: 'new_business',
        annual_contract_value: 15000,
        contract_term_months: 6,
      },
    ]);

    logger.info(`Created ${opportunities.length} sample opportunities`);

    // Create sample touchpoints
    const touchpoints = [];
    const now = Date.now();
    
    for (let i = 0; i < contacts.length; i++) {
      const contact = contacts[i];
      const opportunity = opportunities[i];
      const campaign = campaigns[i % campaigns.length];
      
      // Create touchpoint journey
      touchpoints.push(
        // First touch - ad click
        {
          contact_id: contact.id,
          opportunity_id: opportunity.id,
          campaign_id: campaign.id,
          type: 'ad_click',
          channel: campaign.utm_medium === 'cpc' ? 'paid_search' : 'social_paid',
          platform: campaign.utm_source,
          timestamp: new Date(now - (45 * 24 * 60 * 60 * 1000)), // 45 days ago
          is_first_touch: true,
          utm_source: campaign.utm_source,
          utm_medium: campaign.utm_medium,
          utm_campaign: campaign.utm_campaign,
          page_url: 'https://example.com/landing',
        },
        // Website visit
        {
          contact_id: contact.id,
          opportunity_id: opportunity.id,
          type: 'website_visit',
          channel: 'direct',
          platform: 'website',
          timestamp: new Date(now - (40 * 24 * 60 * 60 * 1000)), // 40 days ago
          page_url: 'https://example.com/pricing',
        },
        // Form submission
        {
          contact_id: contact.id,
          opportunity_id: opportunity.id,
          type: 'form_submission',
          channel: 'direct',
          platform: 'website',
          timestamp: new Date(now - (35 * 24 * 60 * 60 * 1000)), // 35 days ago
          is_conversion_touch: true,
          page_url: 'https://example.com/contact',
        },
        // Demo request
        {
          contact_id: contact.id,
          opportunity_id: opportunity.id,
          type: 'demo_request',
          channel: 'sales',
          platform: 'salesforce',
          timestamp: new Date(now - (20 * 24 * 60 * 60 * 1000)), // 20 days ago
          is_last_touch: i === 0, // Only first opportunity is closed
        }
      );
    }

    await Touchpoint.bulkCreate(touchpoints);
    logger.info(`Created ${touchpoints.length} sample touchpoints`);

    // Create sample financial transactions
    const transactions = await FinancialTransaction.bulkCreate([
      {
        type: 'revenue',
        category: 'new_business',
        amount: 50000,
        company_id: companies[0].id,
        opportunity_id: opportunities[0].id,
        transaction_date: new Date(),
        status: 'paid',
        recognition_type: 'monthly',
        recognition_start_date: new Date(),
        recognition_end_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        net_amount: 50000,
      },
      {
        type: 'expense',
        category: 'marketing_spend',
        amount: 7500,
        company_id: companies[0].id, // Attributed to winning company
        transaction_date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        status: 'paid',
        net_amount: 7500,
        description: 'Google Ads campaign spend',
      },
    ]);

    logger.info(`Created ${transactions.length} sample financial transactions`);

    logger.info('Database seeding completed successfully!');
    
    // Calculate metrics for campaigns
    for (const campaign of campaigns) {
      await campaign.calculateMetrics();
    }
    
    logger.info('Campaign metrics calculated');

  } catch (error) {
    logger.error('Seeding failed:', error);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((error) => {
      logger.error('Seeding failed:', error);
      process.exit(1);
    });
}

module.exports = { seedDatabase };