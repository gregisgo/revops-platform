const express = require('express');
const router = express.Router();

// Mock database tables for SQL analysis
const mockData = {
  campaigns: [
    { id: 1, name: 'Summer Sale', channel: 'Google Ads', spend: 5000, impressions: 100000, clicks: 2500, conversions: 125, revenue: 15000, start_date: '2024-06-01', end_date: '2024-08-31' },
    { id: 2, name: 'Brand Awareness', channel: 'Facebook', spend: 3000, impressions: 150000, clicks: 1800, conversions: 90, revenue: 9000, start_date: '2024-07-01', end_date: '2024-09-30' },
    { id: 3, name: 'Email Newsletter', channel: 'Email', spend: 500, impressions: 25000, clicks: 1250, conversions: 200, revenue: 12000, start_date: '2024-05-01', end_date: '2024-12-31' },
    { id: 4, name: 'SEO Content', channel: 'Organic Search', spend: 0, impressions: 80000, clicks: 4000, conversions: 300, revenue: 18000, start_date: '2024-01-01', end_date: '2024-12-31' },
    { id: 5, name: 'LinkedIn B2B', channel: 'LinkedIn', spend: 2000, impressions: 30000, clicks: 600, conversions: 40, revenue: 8000, start_date: '2024-08-01', end_date: '2024-10-31' }
  ],
  
  daily_performance: [
    { date: '2024-08-01', channel: 'Google Ads', spend: 167, revenue: 500, conversions: 4 },
    { date: '2024-08-01', channel: 'Facebook', spend: 100, revenue: 300, conversions: 3 },
    { date: '2024-08-01', channel: 'Email', spend: 17, revenue: 400, conversions: 7 },
    { date: '2024-08-02', channel: 'Google Ads', spend: 150, revenue: 450, conversions: 3 },
    { date: '2024-08-02', channel: 'Facebook', spend: 120, revenue: 360, conversions: 4 },
    { date: '2024-08-02', channel: 'Email', spend: 15, revenue: 350, conversions: 6 }
  ]
};

// Predefined SQL queries for common marketing analyses
const predefinedQueries = {
  channel_performance: {
    name: 'Channel Performance Overview',
    description: 'ROAS, CPA, and conversion rates by channel',
    sql: `SELECT 
      channel,
      SUM(spend) as total_spend,
      SUM(revenue) as total_revenue,
      SUM(conversions) as total_conversions,
      ROUND(SUM(revenue) / NULLIF(SUM(spend), 0), 2) as roas,
      ROUND(SUM(spend) / NULLIF(SUM(conversions), 0), 2) as cpa,
      ROUND(SUM(conversions) / NULLIF(SUM(clicks), 0) * 100, 2) as conversion_rate
    FROM campaigns 
    GROUP BY channel 
    ORDER BY roas DESC`
  },
  
  top_campaigns: {
    name: 'Top Performing Campaigns',
    description: 'Best campaigns by ROAS',
    sql: `SELECT 
      name,
      channel,
      spend,
      revenue,
      conversions,
      ROUND(revenue / NULLIF(spend, 0), 2) as roas
    FROM campaigns 
    WHERE spend > 0
    ORDER BY roas DESC 
    LIMIT 10`
  },
  
  daily_trends: {
    name: 'Daily Performance Trends',
    description: 'Daily spend and revenue trends',
    sql: `SELECT 
      date,
      SUM(spend) as daily_spend,
      SUM(revenue) as daily_revenue,
      SUM(conversions) as daily_conversions,
      ROUND(SUM(revenue) / NULLIF(SUM(spend), 0), 2) as daily_roas
    FROM daily_performance 
    GROUP BY date 
    ORDER BY date DESC`
  },
  
  efficiency_analysis: {
    name: 'Channel Efficiency Analysis',
    description: 'Cost efficiency and scale analysis',
    sql: `SELECT 
      channel,
      ROUND(AVG(revenue / NULLIF(spend, 0)), 2) as avg_roas,
      SUM(spend) as total_investment,
      SUM(conversions) as total_conversions,
      ROUND(SUM(clicks) / NULLIF(SUM(impressions), 0) * 100, 2) as ctr
    FROM campaigns 
    WHERE spend > 0
    GROUP BY channel`
  }
};

// Execute a simple SQL-like query on mock data
function executeQuery(sql, data) {
  try {
    // This is a simplified SQL parser for demo purposes
    // In a real app, you'd use a proper SQL engine
    
    const query = sql.toLowerCase().trim();
    
    // Handle SELECT queries on campaigns table
    if (query.includes('from campaigns')) {
      let results = [...data.campaigns];
      
      // Basic GROUP BY simulation
      if (query.includes('group by channel')) {
        const grouped = {};
        results.forEach(row => {
          if (!grouped[row.channel]) {
            grouped[row.channel] = {
              channel: row.channel,
              total_spend: 0,
              total_revenue: 0,
              total_conversions: 0,
              total_clicks: 0,
              total_impressions: 0
            };
          }
          grouped[row.channel].total_spend += row.spend;
          grouped[row.channel].total_revenue += row.revenue;
          grouped[row.channel].total_conversions += row.conversions;
          grouped[row.channel].total_clicks += row.clicks;
          grouped[row.channel].total_impressions += row.impressions;
        });
        
        results = Object.values(grouped).map(group => ({
          ...group,
          roas: group.total_spend > 0 ? Math.round((group.total_revenue / group.total_spend) * 100) / 100 : 0,
          cpa: group.total_conversions > 0 ? Math.round((group.total_spend / group.total_conversions) * 100) / 100 : 0,
          conversion_rate: group.total_clicks > 0 ? Math.round((group.total_conversions / group.total_clicks) * 10000) / 100 : 0
        }));
      }
      
      // Basic WHERE simulation
      if (query.includes('where spend > 0')) {
        results = results.filter(row => (row.spend || row.total_spend || 0) > 0);
      }
      
      // Basic ORDER BY simulation
      if (query.includes('order by roas desc')) {
        results.sort((a, b) => (b.roas || 0) - (a.roas || 0));
      }
      
      // Basic LIMIT simulation
      const limitMatch = query.match(/limit (\d+)/);
      if (limitMatch) {
        results = results.slice(0, parseInt(limitMatch[1]));
      }
      
      return results;
    }
    
    // Handle SELECT queries on daily_performance table
    if (query.includes('from daily_performance')) {
      let results = [...data.daily_performance];
      
      // Basic GROUP BY date simulation
      if (query.includes('group by date')) {
        const grouped = {};
        results.forEach(row => {
          if (!grouped[row.date]) {
            grouped[row.date] = {
              date: row.date,
              daily_spend: 0,
              daily_revenue: 0,
              daily_conversions: 0
            };
          }
          grouped[row.date].daily_spend += row.spend;
          grouped[row.date].daily_revenue += row.revenue;
          grouped[row.date].daily_conversions += row.conversions;
        });
        
        results = Object.values(grouped).map(group => ({
          ...group,
          daily_roas: group.daily_spend > 0 ? Math.round((group.daily_revenue / group.daily_spend) * 100) / 100 : 0
        }));
      }
      
      if (query.includes('order by date desc')) {
        results.sort((a, b) => new Date(b.date) - new Date(a.date));
      }
      
      return results;
    }
    
    return [];
    
  } catch (error) {
    throw new Error(`Query execution failed: ${error.message}`);
  }
}

// Get predefined queries
router.get('/queries', (req, res) => {
  const queries = Object.keys(predefinedQueries).map(key => ({
    id: key,
    name: predefinedQueries[key].name,
    description: predefinedQueries[key].description
  }));
  
  res.json({ queries });
});

// Execute a predefined query
router.get('/query/:id', (req, res) => {
  const queryId = req.params.id;
  const query = predefinedQueries[queryId];
  
  if (!query) {
    return res.status(404).json({ error: 'Query not found' });
  }
  
  try {
    const results = executeQuery(query.sql, mockData);
    res.json({
      query: query.name,
      description: query.description,
      sql: query.sql,
      results,
      rowCount: results.length,
      executionTime: Math.random() * 100 + 50 // Mock execution time
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Execute custom SQL query
router.post('/execute', (req, res) => {
  const { sql } = req.body;
  
  if (!sql) {
    return res.status(400).json({ error: 'SQL query is required' });
  }
  
  try {
    const results = executeQuery(sql, mockData);
    res.json({
      sql,
      results,
      rowCount: results.length,
      executionTime: Math.random() * 100 + 50
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get table schemas
router.get('/schema', (req, res) => {
  const schemas = {
    campaigns: {
      columns: [
        { name: 'id', type: 'integer', description: 'Campaign ID' },
        { name: 'name', type: 'text', description: 'Campaign name' },
        { name: 'channel', type: 'text', description: 'Marketing channel' },
        { name: 'spend', type: 'numeric', description: 'Total spend' },
        { name: 'impressions', type: 'integer', description: 'Total impressions' },
        { name: 'clicks', type: 'integer', description: 'Total clicks' },
        { name: 'conversions', type: 'integer', description: 'Total conversions' },
        { name: 'revenue', type: 'numeric', description: 'Total revenue' },
        { name: 'start_date', type: 'date', description: 'Campaign start date' },
        { name: 'end_date', type: 'date', description: 'Campaign end date' }
      ],
      sampleData: mockData.campaigns.slice(0, 3)
    },
    daily_performance: {
      columns: [
        { name: 'date', type: 'date', description: 'Performance date' },
        { name: 'channel', type: 'text', description: 'Marketing channel' },
        { name: 'spend', type: 'numeric', description: 'Daily spend' },
        { name: 'revenue', type: 'numeric', description: 'Daily revenue' },
        { name: 'conversions', type: 'integer', description: 'Daily conversions' }
      ],
      sampleData: mockData.daily_performance.slice(0, 3)
    }
  };
  
  res.json({ schemas });
});

module.exports = router;