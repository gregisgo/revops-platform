#!/bin/bash

# Quick Deploy Script for Revenue Operations Platform
# Usage: ./scripts/quick-deploy.sh [docker|vps|heroku]

set -e  # Exit on any error

DEPLOY_TYPE=${1:-docker}
PROJECT_NAME="revenue-ops-platform"

echo "🚀 Starting deployment of $PROJECT_NAME using $DEPLOY_TYPE method..."

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Helper functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

check_prerequisites() {
    log_info "Checking prerequisites..."
    
    case $DEPLOY_TYPE in
        docker)
            if ! command -v docker &> /dev/null; then
                log_error "Docker is not installed. Please install Docker first."
                exit 1
            fi
            if ! command -v docker-compose &> /dev/null; then
                log_error "Docker Compose is not installed. Please install Docker Compose first."
                exit 1
            fi
            ;;
        vps)
            if ! command -v node &> /dev/null; then
                log_error "Node.js is not installed. Please install Node.js 18+ first."
                exit 1
            fi
            if ! command -v npm &> /dev/null; then
                log_error "npm is not installed. Please install npm first."
                exit 1
            fi
            ;;
        heroku)
            if ! command -v heroku &> /dev/null; then
                log_error "Heroku CLI is not installed. Please install it first."
                exit 1
            fi
            ;;
    esac
    
    log_info "Prerequisites check passed ✓"
}

setup_environment() {
    log_info "Setting up environment..."
    
    if [ ! -f ".env" ]; then
        if [ -f ".env.example" ]; then
            cp .env.example .env
            log_warning "Created .env from .env.example. Please update it with your configuration."
            log_warning "Press Enter to continue after updating .env file..."
            read
        else
            log_error ".env file not found and no .env.example available."
            exit 1
        fi
    fi
    
    log_info "Environment setup completed ✓"
}

deploy_docker() {
    log_info "Deploying with Docker..."
    
    # Stop existing containers
    log_info "Stopping existing containers..."
    docker-compose down || true
    
    # Pull latest images
    log_info "Pulling latest images..."
    docker-compose pull
    
    # Build and start services
    log_info "Building and starting services..."
    docker-compose up -d --build
    
    # Wait for services to be healthy
    log_info "Waiting for services to be healthy..."
    sleep 30
    
    # Run database migrations
    log_info "Running database migrations..."
    docker-compose exec -T api npm run db:migrate
    
    # Verify deployment
    log_info "Verifying deployment..."
    if curl -f http://localhost/health &> /dev/null; then
        log_info "✅ Deployment successful! API is running at http://localhost"
    else
        log_error "❌ Deployment failed. Check logs with: docker-compose logs"
        exit 1
    fi
}

deploy_vps() {
    log_info "Deploying to VPS..."
    
    # Install dependencies
    log_info "Installing dependencies..."
    npm ci --only=production
    
    # Run database migrations
    log_info "Running database migrations..."
    npm run db:migrate
    
    # Install PM2 if not present
    if ! command -v pm2 &> /dev/null; then
        log_info "Installing PM2..."
        sudo npm install -g pm2
    fi
    
    # Stop existing processes
    log_info "Stopping existing processes..."
    pm2 stop ecosystem.config.js || true
    
    # Start application
    log_info "Starting application..."
    pm2 start ecosystem.config.js --env production
    
    # Save PM2 configuration
    pm2 save
    
    # Verify deployment
    log_info "Verifying deployment..."
    sleep 10
    if curl -f http://localhost:5000/health &> /dev/null; then
        log_info "✅ Deployment successful! API is running at http://localhost:5000"
    else
        log_error "❌ Deployment failed. Check logs with: pm2 logs"
        exit 1
    fi
}

deploy_heroku() {
    log_info "Deploying to Heroku..."
    
    # Check if Heroku app exists
    if ! heroku apps:info &> /dev/null; then
        log_warning "No Heroku app found. Creating new app..."
        heroku create $PROJECT_NAME
        
        # Add required add-ons
        log_info "Adding Heroku add-ons..."
        heroku addons:create heroku-postgresql:mini
        heroku addons:create heroku-redis:mini
    fi
    
    # Set required environment variables
    log_info "Setting environment variables..."
    heroku config:set NODE_ENV=production
    
    # Deploy
    log_info "Deploying to Heroku..."
    git add .
    git commit -m "Deploy to Heroku" || true
    git push heroku main
    
    # Verify deployment
    log_info "Verifying deployment..."
    HEROKU_URL=$(heroku info -s | grep web_url | cut -d= -f2)
    if curl -f "${HEROKU_URL}health" &> /dev/null; then
        log_info "✅ Deployment successful! API is running at $HEROKU_URL"
    else
        log_error "❌ Deployment failed. Check logs with: heroku logs --tail"
        exit 1
    fi
}

# Main deployment logic
main() {
    check_prerequisites
    setup_environment
    
    case $DEPLOY_TYPE in
        docker)
            deploy_docker
            ;;
        vps)
            deploy_vps
            ;;
        heroku)
            deploy_heroku
            ;;
        *)
            log_error "Unknown deployment type: $DEPLOY_TYPE"
            log_error "Supported types: docker, vps, heroku"
            exit 1
            ;;
    esac
    
    log_info "🎉 Deployment completed successfully!"
    
    # Show next steps
    echo ""
    log_info "Next steps:"
    case $DEPLOY_TYPE in
        docker)
            echo "  • Access your API at: http://localhost/api/v1/"
            echo "  • View logs: docker-compose logs -f api"
            echo "  • Stop services: docker-compose down"
            ;;
        vps)
            echo "  • Access your API at: http://localhost:5000/api/v1/"
            echo "  • View logs: pm2 logs"
            echo "  • Monitor: pm2 monit"
            ;;
        heroku)
            echo "  • Access your API at: $HEROKU_URL/api/v1/"
            echo "  • View logs: heroku logs --tail"
            echo "  • Scale: heroku ps:scale web=2"
            ;;
    esac
    echo "  • Health check: curl http://your-domain/health"
    echo "  • Seed sample data: npm run db:seed"
}

# Run main function
main "$@"