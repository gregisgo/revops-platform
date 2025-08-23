const express = require('express');
const router = express.Router();
const { MarketingChannel, ChannelSpend } = require('../models');
const { Op } = require('sequelize');

// GET /api/marketing-channels - Get all marketing channels
router.get('/', async (req, res) => {
  try {
    const { category, is_paid, status = 'active' } = req.query;
    
    const where = { status };
    if (category) where.category = category;
    if (is_paid !== undefined) where.is_paid = is_paid === 'true';

    const channels = await MarketingChannel.findAll({
      where,
      order: [['name', 'ASC']],
    });

    res.json(channels);
  } catch (error) {
    console.error('Error fetching marketing channels:', error);
    res.status(500).json({ error: 'Failed to fetch marketing channels' });
  }
});

// GET /api/marketing-channels/categories - Get channels grouped by category
router.get('/categories', async (req, res) => {
  try {
    const categories = await MarketingChannel.getChannelsByCategory();
    res.json(categories);
  } catch (error) {
    console.error('Error fetching channel categories:', error);
    res.status(500).json({ error: 'Failed to fetch channel categories' });
  }
});

// GET /api/marketing-channels/paid - Get only paid channels
router.get('/paid', async (req, res) => {
  try {
    const paidChannels = await MarketingChannel.getPaidChannels();
    res.json(paidChannels);
  } catch (error) {
    console.error('Error fetching paid channels:', error);
    res.status(500).json({ error: 'Failed to fetch paid channels' });
  }
});

// GET /api/marketing-channels/:id - Get specific channel with performance data
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { start_date, end_date } = req.query;
    
    const channel = await MarketingChannel.findByPk(id, {
      include: [{
        model: ChannelSpend,
        as: 'spends',
        where: start_date && end_date ? {
          date: { [Op.between]: [start_date, end_date] }
        } : undefined,
        required: false,
        order: [['date', 'ASC']]
      }]
    });

    if (!channel) {
      return res.status(404).json({ error: 'Marketing channel not found' });
    }

    res.json(channel);
  } catch (error) {
    console.error('Error fetching marketing channel:', error);
    res.status(500).json({ error: 'Failed to fetch marketing channel' });
  }
});

// POST /api/marketing-channels - Create new marketing channel
router.post('/', async (req, res) => {
  try {
    const channelData = req.body;
    const channel = await MarketingChannel.create(channelData);
    res.status(201).json(channel);
  } catch (error) {
    console.error('Error creating marketing channel:', error);
    res.status(500).json({ error: 'Failed to create marketing channel' });
  }
});

// PUT /api/marketing-channels/:id - Update marketing channel
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    
    const [updatedCount] = await MarketingChannel.update(updateData, {
      where: { id }
    });

    if (updatedCount === 0) {
      return res.status(404).json({ error: 'Marketing channel not found' });
    }

    const updatedChannel = await MarketingChannel.findByPk(id);
    res.json(updatedChannel);
  } catch (error) {
    console.error('Error updating marketing channel:', error);
    res.status(500).json({ error: 'Failed to update marketing channel' });
  }
});

// POST /api/marketing-channels/:id/optimize - Calculate optimal spend for channel
router.post('/:id/optimize', async (req, res) => {
  try {
    const { id } = req.params;
    const { current_revenue, total_budget } = req.body;
    
    const channel = await MarketingChannel.findByPk(id);
    if (!channel) {
      return res.status(404).json({ error: 'Marketing channel not found' });
    }

    const optimization = channel.calculateOptimalSpend(current_revenue, total_budget);
    res.json({
      channel_id: id,
      channel_name: channel.name,
      ...optimization
    });
  } catch (error) {
    console.error('Error calculating optimal spend:', error);
    res.status(500).json({ error: 'Failed to calculate optimal spend' });
  }
});

// DELETE /api/marketing-channels/:id - Soft delete marketing channel
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const channel = await MarketingChannel.findByPk(id);
    if (!channel) {
      return res.status(404).json({ error: 'Marketing channel not found' });
    }

    await channel.destroy(); // Soft delete due to paranoid: true
    res.json({ message: 'Marketing channel deleted successfully' });
  } catch (error) {
    console.error('Error deleting marketing channel:', error);
    res.status(500).json({ error: 'Failed to delete marketing channel' });
  }
});

module.exports = router;