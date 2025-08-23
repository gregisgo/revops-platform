// Global variables for ML platform
let connectedSources = {
    googleAds: { status: 'live', lastSync: '2 minutes ago', dataPoints: 15200 },
    metaAds: { status: 'live', lastSync: '1 minute ago', dataPoints: 28700 },
    analytics: { status: 'live', lastSync: '30 seconds ago', dataPoints: 4200 }
};

let mlModels = {
    bayesianMMM: { accuracy: 0.942, status: 'production', lastTrained: '2 hours ago' },
    incrementalityEngine: { confidence: 0.973, status: 'production', lastUpdated: '15 minutes ago' },
    anomalyDetector: { alerts: 3, status: 'monitoring', scanning: 'continuous' }
};

let aiInsights = [];
let activeAlerts = [];

// Tab switching for ML platform
function switchTab(tab) {
    const sections = ['connectors-section', 'pipeline-section', 'insights-section'];
    const tabs = ['connectors-tab', 'pipeline-tab', 'insights-tab'];
    
    sections.forEach(sectionId => {
        const section = document.getElementById(sectionId);
        if (section) {
            section.classList.add('hidden');
        }
    });
    
    tabs.forEach(tabId => {
        const tabBtn = document.getElementById(tabId);
        if (tabBtn) {
            tabBtn.className = 'tab-button';
        }
    });
    
    const activeSection = document.getElementById(`${tab}-section`);
    const activeTab = document.getElementById(`${tab}-tab`);
    
    if (activeSection) activeSection.classList.remove('hidden');
    if (activeTab) activeTab.className = 'tab-button active';
}

// Data Connector Functions
function showConnectorModal() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
    modal.style.cssText = 'position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000;';
    
    modal.innerHTML = `
        <div style="background: white; border-radius: 12px; padding: 2rem; max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem;">
                <h3 style="color: #0f1419; margin: 0; font-size: 1.25rem; font-weight: 600;">Connect New Data Source</h3>
                <button onclick="this.closest('.fixed').remove()" style="background: none; border: none; font-size: 1.5rem; color: #64748b; cursor: pointer;">×</button>
            </div>
            <div style="display: grid; gap: 1rem;">
                <button class="connector-option" onclick="connectDataSource('tiktok')" style="display: flex; align-items: center; padding: 1rem; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff; cursor: pointer; width: 100%; text-align: left;">
                    <div style="width: 40px; height: 40px; background: #000000; border-radius: 6px; display: flex; align-items: center; justify-content: center; margin-right: 1rem;">
                        <span style="color: white; font-weight: bold;">TT</span>
                    </div>
                    <div>
                        <div style="font-weight: 600; color: #0f1419;">TikTok Ads</div>
                        <div style="font-size: 0.9rem; color: #64748b;">Connect TikTok advertising data</div>
                    </div>
                </button>
                <button class="connector-option" onclick="connectDataSource('snapchat')" style="display: flex; align-items: center; padding: 1rem; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff; cursor: pointer; width: 100%; text-align: left;">
                    <div style="width: 40px; height: 40px; background: #fffc00; border-radius: 6px; display: flex; align-items: center; justify-content: center; margin-right: 1rem;">
                        <span style="color: black; font-weight: bold;">👻</span>
                    </div>
                    <div>
                        <div style="font-weight: 600; color: #0f1419;">Snapchat Ads</div>
                        <div style="font-size: 0.9rem; color: #64748b;">Connect Snapchat advertising data</div>
                    </div>
                </button>
                <button class="connector-option" onclick="connectDataSource('pinterest')" style="display: flex; align-items: center; padding: 1rem; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff; cursor: pointer; width: 100%; text-align: left;">
                    <div style="width: 40px; height: 40px; background: #bd081c; border-radius: 6px; display: flex; align-items: center; justify-content: center; margin-right: 1rem;">
                        <span style="color: white; font-weight: bold;">P</span>
                    </div>
                    <div>
                        <div style="font-weight: 600; color: #0f1419;">Pinterest Ads</div>
                        <div style="font-size: 0.9rem; color: #64748b;">Connect Pinterest advertising data</div>
                    </div>
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

function connectDataSource(platform) {
    alert(`Connecting to ${platform}... This would normally open OAuth flow.`);
    document.querySelector('.fixed').remove();
}

// AI Insights Functions
function implementRecommendation(recommendationType) {
    switch(recommendationType) {
        case 'budget-shift':
            alert('🤖 Implementing budget reallocation... This would normally integrate with your ad platforms to automatically shift $5K from Display to Search campaigns.');
            break;
        default:
            alert('🤖 Implementing recommendation... This would normally execute the optimization automatically.');
    }
}

function viewDetailedAnalysis(analysisType) {
    switch(analysisType) {
        case 'email-social-lift':
            alert('📊 Opening detailed cross-channel analysis... This would show granular data on email-to-social lift patterns.');
            break;
        default:
            alert('📊 Loading detailed analysis...');
    }
}

function startAudienceTest(testType) {
    switch(testType) {
        case 'lookalike-expansion':
            alert('🎯 Setting up audience test... This would create lookalike campaigns in your ad accounts automatically.');
            break;
        default:
            alert('🎯 Starting audience test...');
    }
}

// Real-time data simulation
function simulateRealTimeUpdates() {
    // Simulate live data updates
    setInterval(() => {
        // Update data point counters
        const counters = document.querySelectorAll('[style*="847,230"], [style*="15.2K"], [style*="28.7K"], [style*="4.2K"]');
        counters.forEach(counter => {
            const currentValue = parseInt(counter.textContent.replace(/[^\d]/g, ''));
            const newValue = currentValue + Math.floor(Math.random() * 10);
            counter.textContent = counter.textContent.replace(/[\d,]+/, newValue.toLocaleString());
        });
        
        // Update sync times
        const syncTimes = document.querySelectorAll('[style*="Last sync:"]');
        syncTimes.forEach(sync => {
            const minutes = Math.floor(Math.random() * 5) + 1;
            sync.innerHTML = sync.innerHTML.replace(/\d+ \w+ ago/, `${minutes} minute${minutes > 1 ? 's' : ''} ago`);
        });
    }, 30000); // Update every 30 seconds
}

// ML Platform Status Functions
function updatePipelineStatus() {
    const statuses = ['RUNNING', 'ACTIVE', 'LIVE'];
    const colors = ['#16a34a', '#f59e0b', '#6b5b95'];
    
    document.querySelectorAll('.pipeline-stage').forEach((stage, index) => {
        const statusBadge = stage.querySelector('[style*="position: absolute"]');
        if (statusBadge) {
            statusBadge.style.background = colors[index % colors.length];
            statusBadge.textContent = statuses[index % statuses.length];
        }
    });
}

// AI Assistant Chat Function
function handleAIChat() {
    const input = document.querySelector('input[placeholder*="Ask about"]');
    if (input) {
        input.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                const question = e.target.value;
                if (question.trim()) {
                    simulateAIResponse(question);
                    e.target.value = '';
                }
            }
        });
    }
}

function simulateAIResponse(question) {
    const responses = [
        "Based on your recent data patterns, I recommend testing a 15% budget increase in Google Search while reducing Display spend by the same amount.",
        "Your Facebook campaigns show strong performance on weekends. Consider increasing weekend bids by 20-30%.",
        "Email campaigns are providing significant lift to your paid social performance. Keep email frequency consistent for optimal cross-channel synergy.",
        "LinkedIn shows untapped potential with your current audience segments. Consider expanding targeting to similar job titles."
    ];
    
    const randomResponse = responses[Math.floor(Math.random() * responses.length)];
    
    // Create response bubble (this would be more sophisticated in a real app)
    const chatContainer = document.querySelector('.ai-chat');
    const responseDiv = document.createElement('div');
    responseDiv.style.cssText = 'background: rgba(255,255,255,0.15); border-radius: 8px; padding: 1rem; margin: 1rem 0; font-size: 0.9rem; line-height: 1.5;';
    responseDiv.textContent = randomResponse;
    
    chatContainer.insertBefore(responseDiv, chatContainer.lastElementChild);
}

// Initialize the app
document.addEventListener('DOMContentLoaded', function() {
    // Set default tab to connectors
    switchTab('connectors');
    
    // Start real-time updates
    simulateRealTimeUpdates();
    
    // Initialize AI chat handler
    handleAIChat();
    
    // Update pipeline status
    updatePipelineStatus();
    
    console.log('🤖 MarketingAI platform initialized successfully!');
});