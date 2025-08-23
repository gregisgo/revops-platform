# Revenue Operations Analytics Platform

A comprehensive CSV-based analytics platform for Marketing Mix Modeling (MMM), attribution analysis, and incrementality measurement.

## Features

- **CSV Data Upload**: Upload spend, revenue, and external factors data
- **Media Mix Modeling**: Statistical analysis of channel contributions, saturation curves, and adstock effects
- **Attribution Modeling**: First touch, last touch, linear, and time decay attribution models
- **Incrementality Analysis**: True incremental revenue and ROAS calculations
- **Real-time Processing**: In-memory CSV processing for instant analysis
- **Multi-user Support**: Handle concurrent users without data persistence

## Quick Start

### Local Development
```bash
npm install
npm start
```

### Production Deployment (Render)
1. Connect your GitHub repository to Render
2. Set build command: `npm install`
3. Set start command: `npm start`
4. Deploy to get public URL

## API Endpoints

- `POST /api/upload-csv` - Upload and parse CSV files
- `POST /api/analyze-mmm` - Run Media Mix Model analysis
- `POST /api/analyze-attribution` - Run attribution analysis
- `GET /health` - Health check

## File Upload Requirements

- **Format**: CSV files only
- **Size Limit**: 10MB per file
- **Processing**: In-memory (no persistent storage)
- **Data Types**: Spend data, Revenue data, External factors (optional)

## Expected CSV Format

### Spend Data
```csv
date,channel,spend
2024-01-01,Google Ads,1500
2024-01-01,Facebook,1200
```

### Revenue Data  
```csv
date,revenue
2024-01-01,5000
2024-01-02,4800
```

## Technical Stack

- **Backend**: Node.js, Express.js
- **File Processing**: Multer, CSV-Parser
- **Frontend**: Vanilla JavaScript
- **Deployment**: Render.com ready

## Environment Variables

- `PORT`: Server port (default: 3000)
- No database or persistent storage required

## Usage Flow

1. Upload CSV files (spend + revenue required, external optional)
2. Review data preview and validation
3. Run analysis (MMM, Attribution, Incrementality)
4. View results and recommendations
5. Data is processed in-memory and not stored

Perfect for one-time analysis sessions without requiring user accounts or data persistence.