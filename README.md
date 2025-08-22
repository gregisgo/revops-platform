# Revenue Operations Platform

A unified revenue operations platform that connects marketing spend, sales pipeline, and P&L impact in real-time. Built to eliminate data silos between marketing, sales, and finance teams while providing accurate attribution and forecasting.

## 🎯 Core Features

- **Multi-touch Attribution**: Track customer journeys across 6-18 month B2B sales cycles
- **Real-time Pipeline Management**: Live updates on opportunity progression and stage changes  
- **Revenue Recognition**: Direct mapping of opportunities to P&L impact
- **Channel Performance**: ROI and ROAS tracking across all marketing channels
- **CRM Integration**: Two-way sync with HubSpot and Salesforce
- **Ad Platform Integration**: Automated data sync from Google Ads, Facebook, LinkedIn
- **WebSocket Dashboard**: Sub-minute latency for real-time metrics
- **Forecasting Engine**: Predictive analytics based on historical pipeline data

## 🏗️ Architecture

### Tech Stack
- **Backend**: Node.js/Express with WebSocket support
- **Database**: PostgreSQL for OLTP, Redis for caching  
- **Real-time**: WebSocket connections for live dashboard updates
- **Integration**: REST APIs for CRM/Ad platforms, webhook endpoints

### Core Data Models
- **Companies & Contacts**: Normalized customer data
- **Opportunities**: Sales pipeline with stage tracking
- **Touchpoints**: All marketing/sales interactions
- **Campaigns**: Multi-platform advertising with spend tracking
- **Attributions**: Revenue attribution across multiple models
- **Financial Transactions**: P&L impact tied to opportunities

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- PostgreSQL 12+
- Redis 6+

### Installation

1. **Clone and install dependencies**
```bash
git clone <repository-url>
cd revenue-ops-platform
npm install
```

2. **Environment setup**
```bash
cp .env.example .env
# Edit .env with your database and API credentials
```

3. **Database setup**
```bash
# Create PostgreSQL database
createdb revenue_ops

# Run migrations
npm run db:migrate

# Seed with sample data (optional)
npm run db:seed
```

4. **Start the server**
```bash
# Development mode
npm run dev

# Production mode  
npm start
```

The API will be available at `http://localhost:5000/api/v1`

## 📊 API Endpoints

### Core Resources
- `GET /api/v1/companies` - Company management
- `GET /api/v1/contacts` - Contact management  
- `GET /api/v1/opportunities` - Pipeline management
- `GET /api/v1/campaigns` - Campaign performance
- `POST /api/v1/touchpoints` - Touchpoint tracking

### Attribution & Analytics
- `GET /api/v1/attribution/opportunity/:id` - Attribution analysis
- `GET /api/v1/attribution/channel-performance` - Channel ROI
- `POST /api/v1/attribution/process/:id` - Trigger attribution calculation

### Dashboard & Reporting  
- `GET /api/v1/dashboard/overview` - Main KPI dashboard
- `GET /api/v1/dashboard/pipeline` - Pipeline health metrics
- `GET /api/v1/dashboard/revenue-attribution` - Revenue attribution analysis

### Integrations
- `GET /api/v1/integrations/hubspot/contacts` - HubSpot sync
- `POST /api/v1/integrations/sync-campaigns` - Campaign data sync
- `POST /api/v1/webhooks/track` - Custom event tracking

## 🔄 Real-time Features

### WebSocket Connection
```javascript
const ws = new WebSocket('ws://localhost:5000');

ws.onmessage = (event) => {
  const { type, data } = JSON.parse(event.data);
  
  switch(type) {
    case 'opportunity_stage_updated':
      // Update pipeline visualization
      break;
    case 'touchpoint_created':  
      // Update attribution models
      break;
    case 'campaign_updated':
      // Refresh performance metrics
      break;
  }
};
```

### Event Types
- `opportunity_created` / `opportunity_updated` / `opportunity_stage_updated`
- `touchpoint_created` - New customer interaction
- `campaign_updated` - Performance metrics updated
- `attribution_processed` - New attribution calculation completed

## 🎯 Attribution Models

The platform supports multiple attribution models for accurate revenue tracking:

### Built-in Models
1. **First Touch** - 100% credit to first interaction
2. **Last Touch** - 100% credit to final interaction  
3. **Linear** - Equal credit across all touchpoints
4. **Time Decay** - More recent interactions get higher weight
5. **Position-Based** - 40% first/last touch, 20% distributed middle

### Usage Example
```javascript
// Trigger attribution calculation
POST /api/v1/attribution/process/:opportunityId
{
  "models": ["linear", "time_decay", "position_based"]
}

// Get attribution summary
GET /api/v1/attribution/opportunity/:id?model=linear
```

## 🔗 Integration Setup

### HubSpot Integration
1. Create private app in HubSpot developer portal
2. Add required scopes: `crm.objects.contacts.read`, `crm.objects.deals.read`
3. Set `HUBSPOT_API_KEY` in `.env`
4. Configure webhooks for real-time updates

### Salesforce Integration  
1. Create connected app with OAuth 2.0
2. Set OAuth credentials in `.env`
3. Configure outbound messages for real-time sync

### Ad Platform Integration
- **Google Ads**: Google Ads API with developer token
- **Facebook Ads**: Marketing API with business verification
- **LinkedIn Ads**: Marketing Developer Platform access

## 📈 Key Metrics Tracked

### Pipeline Metrics
- Total pipeline value and weighted pipeline value
- Stage conversion rates and velocity
- Win/loss analysis by source
- Sales cycle length by segment

### Attribution Metrics  
- Revenue attribution by channel/campaign
- Customer acquisition cost (CAC) by source
- Return on ad spend (ROAS) across platforms
- Contribution margin by acquisition channel

### Forecasting Metrics
- Pipeline probability based on historical data
- Revenue forecasts by quarter
- Channel performance predictions
- Budget allocation recommendations

## 🛡️ Security & Performance

### Security Features
- Helmet.js security headers
- Rate limiting (100 requests per 15 minutes)
- Webhook signature verification
- Input validation and sanitization

### Performance Optimizations
- Redis caching for frequently accessed data
- Database connection pooling
- Optimized queries with proper indexing
- Asynchronous attribution processing queue

## 🔧 Configuration

### Environment Variables
```bash
# Server
NODE_ENV=development
PORT=5000

# Database  
DB_HOST=localhost
DB_NAME=revenue_ops
DB_USER=postgres
DB_PASS=password

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# API Keys
HUBSPOT_API_KEY=your_key
GOOGLE_ADS_DEVELOPER_TOKEN=your_token
FACEBOOK_APP_SECRET=your_secret
```

### Logging Configuration
Logs are written to:
- `logs/combined.log` - All application logs
- `logs/error.log` - Error logs only  
- `logs/attribution.log` - Attribution-specific logs

## 📝 Attribution Processing

The attribution engine processes touchpoints asynchronously:

1. **Touchpoint Creation** - Automatically queued for attribution
2. **Model Calculation** - Multiple models processed simultaneously  
3. **Revenue Distribution** - Proportional revenue allocation
4. **Real-time Updates** - WebSocket broadcasts to connected clients

### Manual Attribution Processing
```bash
# Reprocess all attributions for date range
POST /api/v1/attribution/reprocess
{
  "start_date": "2024-01-01",
  "end_date": "2024-01-31", 
  "models": ["linear", "time_decay"]
}
```

## 🚀 Deployment

### Production Considerations
- Set `NODE_ENV=production`
- Configure proper PostgreSQL connection pooling
- Set up Redis persistence 
- Configure reverse proxy (nginx/Apache)
- Set up SSL certificates
- Configure log rotation

### Docker Deployment
```bash
# Build and run with docker-compose
docker-compose up -d

# Or build manually
docker build -t revenue-ops-platform .
docker run -p 5000:5000 revenue-ops-platform
```

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the GitHub repository
- Check the API documentation at `/api/v1/docs` (when running)
- Review the logs in the `logs/` directory for debugging