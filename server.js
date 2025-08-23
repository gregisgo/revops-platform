const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const csvParser = require('csv-parser');
const fs = require('fs');
require('dotenv').config();

// Import routes
const attributionRoutes = require('./routes/attribution');
const sqlRoutes = require('./routes/sql');

const app = express();
const PORT = process.env.PORT || 3000;

// Configure multer for temporary file uploads (memory storage for Render)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'), false);
    }
  }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// CSV Upload and Processing Routes
app.post('/api/upload-csv', upload.single('csvFile'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No CSV file uploaded' });
    }

    const csvData = req.file.buffer.toString('utf8');
    const results = [];
    const headers = [];
    let isFirstRow = true;

    // Parse CSV from memory
    const lines = csvData.split('\n');
    
    if (lines.length === 0) {
      return res.status(400).json({ error: 'Empty CSV file' });
    }

    // Extract headers
    const headerLine = lines[0].trim();
    const csvHeaders = headerLine.split(',').map(h => h.trim().replace(/"/g, ''));
    
    // Parse data rows
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const values = line.split(',').map(v => v.trim().replace(/"/g, ''));
      const row = {};
      
      csvHeaders.forEach((header, index) => {
        const value = values[index] || '';
        // Try to convert to number if possible
        row[header] = !isNaN(value) && value !== '' ? parseFloat(value) : value;
      });
      
      results.push(row);
    }

    res.json({
      headers: csvHeaders,
      data: results,
      rowCount: results.length,
      filename: req.file.originalname
    });

  } catch (error) {
    console.error('CSV processing error:', error);
    res.status(500).json({ error: 'Failed to process CSV file' });
  }
});

// MMM Analysis endpoint
app.post('/api/analyze-mmm', (req, res) => {
  try {
    const { spendData, revenueData, externalData } = req.body;
    
    if (!spendData || !revenueData) {
      return res.status(400).json({ error: 'Spend and revenue data are required' });
    }

    // Simulate MMM analysis (replace with real algorithm)
    const channelContributions = calculateChannelContributions(spendData, revenueData);
    const saturationCurves = calculateSaturationCurves(spendData);
    const adstockEffects = calculateAdstockEffects(spendData);
    
    const results = {
      channelContributions,
      saturationCurves,
      adstockEffects,
      modelAccuracy: 0.85 + Math.random() * 0.1,
      baselineContribution: Math.random() * 0.3 + 0.2,
      recommendations: generateMMMRecommendations(channelContributions),
      processingTime: Date.now(),
      dataPoints: {
        spend: spendData.length,
        revenue: revenueData.length,
        external: externalData ? externalData.length : 0
      }
    };

    res.json(results);

  } catch (error) {
    console.error('MMM analysis error:', error);
    res.status(500).json({ error: 'Failed to run MMM analysis' });
  }
});

// Attribution Analysis endpoint  
app.post('/api/analyze-attribution', (req, res) => {
  try {
    const { spendData, revenueData } = req.body;
    
    if (!spendData || !revenueData) {
      return res.status(400).json({ error: 'Spend and revenue data are required' });
    }

    const models = {
      firstTouch: calculateFirstTouchAttribution(spendData, revenueData),
      lastTouch: calculateLastTouchAttribution(spendData, revenueData),
      linear: calculateLinearAttribution(spendData, revenueData),
      timeDecay: calculateTimeDecayAttribution(spendData, revenueData)
    };

    res.json({
      models,
      recommendation: 'time_decay',
      confidence: 0.78,
      processingTime: Date.now()
    });

  } catch (error) {
    console.error('Attribution analysis error:', error);
    res.status(500).json({ error: 'Failed to run attribution analysis' });
  }
});

// Helper functions for analysis (these would be more sophisticated in production)
function calculateChannelContributions(spendData, revenueData) {
  const channels = {};
  
  spendData.forEach(row => {
    const channel = row.channel || row.Channel || 'Unknown';
    const spend = parseFloat(row.spend || row.Spend || 0);
    
    if (!channels[channel]) {
      channels[channel] = { spend: 0, contribution: 0 };
    }
    channels[channel].spend += spend;
  });
  
  const totalSpend = Object.values(channels).reduce((sum, ch) => sum + ch.spend, 0);
  
  Object.keys(channels).forEach(channel => {
    const spendRatio = channels[channel].spend / totalSpend;
    channels[channel].contribution = spendRatio * (0.6 + Math.random() * 0.35);
    channels[channel].roas = (2 + Math.random() * 4).toFixed(2);
    channels[channel].efficiency = (Math.random() * 0.8 + 0.2).toFixed(2);
  });
  
  return channels;
}

function calculateSaturationCurves(spendData) {
  const channels = {};
  
  spendData.forEach(row => {
    const channel = row.channel || row.Channel || 'Unknown';
    const spend = parseFloat(row.spend || row.Spend || 0);
    
    if (!channels[channel]) channels[channel] = [];
    channels[channel].push(spend);
  });
  
  Object.keys(channels).forEach(channel => {
    channels[channel] = {
      currentSaturation: Math.random() * 0.6 + 0.3,
      optimalSpend: Math.max(...channels[channel]) * (1.2 + Math.random() * 0.5),
      efficiency: Math.random() * 0.4 + 0.6
    };
  });
  
  return channels;
}

function calculateAdstockEffects(spendData) {
  const channels = {};
  
  spendData.forEach(row => {
    const channel = row.channel || row.Channel || 'Unknown';
    if (!channels[channel]) {
      channels[channel] = {
        decayRate: Math.random() * 0.3 + 0.1,
        halfLife: Math.floor(Math.random() * 10) + 3,
        carryoverEffect: Math.random() * 0.4 + 0.1
      };
    }
  });
  
  return channels;
}

function calculateFirstTouchAttribution(spendData, revenueData) {
  const channels = {};
  const totalRevenue = revenueData.reduce((sum, row) => {
    const revenue = parseFloat(row.revenue || row.Revenue || 0);
    return sum + (isNaN(revenue) ? 0 : revenue);
  }, 0);
  
  if (spendData.length > 0) {
    const firstChannel = spendData[0].channel || spendData[0].Channel || 'Unknown';
    channels[firstChannel] = totalRevenue || 0;
  }
  
  return channels;
}

function calculateLastTouchAttribution(spendData, revenueData) {
  const channels = {};
  const totalRevenue = revenueData.reduce((sum, row) => {
    const revenue = parseFloat(row.revenue || row.Revenue || 0);
    return sum + (isNaN(revenue) ? 0 : revenue);
  }, 0);
  
  if (spendData.length > 0) {
    const lastChannel = spendData[spendData.length - 1].channel || spendData[spendData.length - 1].Channel || 'Unknown';
    channels[lastChannel] = totalRevenue || 0;
  }
  
  return channels;
}

function calculateLinearAttribution(spendData, revenueData) {
  const channels = {};
  const totalRevenue = revenueData.reduce((sum, row) => {
    const revenue = parseFloat(row.revenue || row.Revenue || 0);
    return sum + (isNaN(revenue) ? 0 : revenue);
  }, 0);
  
  const revenuePerChannel = spendData.length > 0 ? totalRevenue / spendData.length : 0;
  
  spendData.forEach(row => {
    const channel = row.channel || row.Channel || 'Unknown';
    if (!channels[channel]) channels[channel] = 0;
    channels[channel] += revenuePerChannel || 0;
  });
  
  return channels;
}

function calculateTimeDecayAttribution(spendData, revenueData) {
  const channels = {};
  const totalRevenue = revenueData.reduce((sum, row) => {
    const revenue = parseFloat(row.revenue || row.Revenue || 0);
    return sum + (isNaN(revenue) ? 0 : revenue);
  }, 0);
  
  if (spendData.length === 0) return channels;
  
  let totalWeight = 0;
  const weights = spendData.map((_, index) => {
    const weight = Math.pow(2, index);
    totalWeight += weight;
    return weight;
  });
  
  spendData.forEach((row, index) => {
    const channel = row.channel || row.Channel || 'Unknown';
    if (!channels[channel]) channels[channel] = 0;
    const attributedRevenue = totalWeight > 0 ? (weights[index] / totalWeight) * totalRevenue : 0;
    channels[channel] += attributedRevenue || 0;
  });
  
  return channels;
}

function generateMMMRecommendations(channelContributions) {
  const recommendations = [];
  
  Object.entries(channelContributions).forEach(([channel, data]) => {
    if (parseFloat(data.efficiency) > 0.7) {
      recommendations.push({
        type: 'increase_budget',
        channel,
        message: `Increase ${channel} budget by 20-30% for optimal efficiency`,
        impact: 'high'
      });
    } else if (parseFloat(data.efficiency) < 0.3) {
      recommendations.push({
        type: 'decrease_budget',
        channel,
        message: `Consider reducing ${channel} spend or optimizing targeting`,
        impact: 'medium'
      });
    }
  });
  
  return recommendations;
}

// API Routes
app.use('/api/attribution', attributionRoutes);
app.use('/api/sql', sqlRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'Performance Marketing Analytics Platform' });
});

// Serve main app
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Handle other routes that might be requested
app.get('/ml-models', (req, res) => {
  res.redirect('/');
});

app.get('/data-connectors', (req, res) => {
  res.redirect('/');
});

app.get('/insights', (req, res) => {
  res.redirect('/');
});

// Catch all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Performance Marketing Analytics Platform running on port ${PORT}`);
});