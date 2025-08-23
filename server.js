const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Import routes
const attributionRoutes = require('./routes/attribution');
const sqlRoutes = require('./routes/sql');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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

app.listen(PORT, () => {
  console.log(`Performance Marketing Analytics Platform running on port ${PORT}`);
});