// Global variables
let uploadedData = {
    spend: null,
    revenue: null,
    external: null
};
let mmmChart = null;
let saturationChart = null;
let incrementalityChart = null;

// Tab switching
function switchTab(tab) {
    const sections = ['upload-section', 'mmm-section', 'incrementality-section'];
    const tabs = ['upload-tab', 'mmm-tab', 'incrementality-tab'];
    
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

// File Upload Handler
function handleFileUpload(type, input) {
    const file = input.files[0];
    if (!file) return;
    
    const statusDiv = document.getElementById(`${type}-status`);
    statusDiv.innerHTML = `<div style="color: #f59e0b;">📤 Uploading ${file.name}...</div>`;
    
    // Simulate file processing
    setTimeout(() => {
        uploadedData[type] = {
            name: file.name,
            size: file.size,
            type: file.type,
            lastModified: file.lastModified
        };
        
        statusDiv.innerHTML = `<div style="color: #16a34a;">✅ ${file.name} uploaded successfully</div>`;
        updateUploadSummary();
    }, 1500);
}

function updateUploadSummary() {
    const summary = document.getElementById('upload-summary');
    const content = document.getElementById('summary-content');
    
    const uploadCount = Object.values(uploadedData).filter(data => data !== null).length;
    
    if (uploadCount > 0) {
        summary.classList.remove('hidden');
        
        let html = `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">`;
        
        Object.keys(uploadedData).forEach(type => {
            const data = uploadedData[type];
            if (data) {
                html += `
                    <div style="background: #ffffff; padding: 1rem; border-radius: 8px; border: 1px solid #d1d5db;">
                        <div style="font-weight: 600; color: #0f1419;">${type.charAt(0).toUpperCase() + type.slice(1)} Data</div>
                        <div style="font-size: 0.9rem; color: #64748b;">${data.name}</div>
                        <div style="font-size: 0.8rem; color: #9ca3af;">${(data.size / 1024).toFixed(1)} KB</div>
                    </div>
                `;
            }
        });
        
        html += '</div>';
        content.innerHTML = html;
    }
}

// MMM Analysis Functions
async function runMMM() {
    if (!uploadedData.spend || !uploadedData.revenue) {
        alert('Please upload both spend and revenue data first.');
        return;
    }
    
    const model = document.getElementById('mmm-model').value;
    const timeframe = document.getElementById('mmm-timeframe').value;
    const confidence = document.getElementById('mmm-confidence').value;
    
    // Simulate MMM analysis
    const results = generateMockMMMResults(model, timeframe, confidence);
    
    displayMMMResults(results);
    createMMMCharts(results);
    
    document.getElementById('mmm-results').classList.remove('hidden');
}

function generateMockMMMResults(model, timeframe, confidence) {
    const channels = ['Google Ads', 'Facebook', 'LinkedIn', 'Email', 'Organic Search'];
    const mockResults = {
        model,
        timeframe,
        confidence,
        channels: channels.map(channel => ({
            name: channel,
            contribution: Math.random() * 0.4 + 0.1, // 10-50% contribution
            efficiency: Math.random() * 5 + 1, // 1-6x efficiency
            saturation: Math.random() * 0.8 + 0.2, // 20-100% saturation
            adstock: Math.random() * 0.5 + 0.3, // 0.3-0.8 adstock rate
            roas: Math.random() * 4 + 1 // 1-5x ROAS
        })),
        totalRevenue: 250000,
        modelAccuracy: 0.85 + Math.random() * 0.1 // 85-95% accuracy
    };
    
    return mockResults;
}

function displayMMMResults(results) {
    const tableContainer = document.getElementById('mmm-metrics-table');
    
    let html = `
        <table style="width: 100%; border-collapse: collapse;">
            <thead>
                <tr style="background: #f8fafc;">
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Channel</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Contribution</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Efficiency</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Saturation</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">ROAS</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    results.channels.forEach((channel, index) => {
        html += `
            <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 0.75rem; color: #1f2937; font-weight: 500;">${channel.name}</td>
                <td style="padding: 0.75rem; color: #1f2937;">${(channel.contribution * 100).toFixed(1)}%</td>
                <td style="padding: 0.75rem; color: #1f2937;">${channel.efficiency.toFixed(2)}x</td>
                <td style="padding: 0.75rem; color: #1f2937;">${(channel.saturation * 100).toFixed(1)}%</td>
                <td style="padding: 0.75rem; color: #1f2937;">${channel.roas.toFixed(2)}x</td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    tableContainer.innerHTML = html;
    
    // Generate insights
    const insights = generateMMMInsights(results);
    document.getElementById('mmm-insights').innerHTML = insights;
}

function generateMMMInsights(results) {
    const topChannel = results.channels.reduce((prev, current) => 
        prev.contribution > current.contribution ? prev : current
    );
    
    const mostSaturated = results.channels.reduce((prev, current) => 
        prev.saturation > current.saturation ? prev : current
    );
    
    return `
        <ul style="list-style: none; padding: 0; margin: 0;">
            <li style="margin-bottom: 0.75rem; padding-left: 1.5rem; position: relative;">
                <span style="position: absolute; left: 0; color: #16a34a;">•</span>
                <strong>${topChannel.name}</strong> is your top-contributing channel at ${(topChannel.contribution * 100).toFixed(1)}% of total revenue
            </li>
            <li style="margin-bottom: 0.75rem; padding-left: 1.5rem; position: relative;">
                <span style="position: absolute; left: 0; color: #f59e0b;">•</span>
                <strong>${mostSaturated.name}</strong> shows ${(mostSaturated.saturation * 100).toFixed(1)}% saturation - consider budget reallocation
            </li>
            <li style="margin-bottom: 0.75rem; padding-left: 1.5rem; position: relative;">
                <span style="position: absolute; left: 0; color: #6b5b95;">•</span>
                Model accuracy: ${(results.modelAccuracy * 100).toFixed(1)}% with ${results.confidence * 100}% confidence intervals
            </li>
        </ul>
    `;
}

function createMMMCharts(results) {
    // Contribution Chart
    const contributionCtx = document.getElementById('mmm-contribution-chart').getContext('2d');
    if (mmmChart) mmmChart.destroy();
    
    mmmChart = new Chart(contributionCtx, {
        type: 'doughnut',
        data: {
            labels: results.channels.map(c => c.name),
            datasets: [{
                data: results.channels.map(c => c.contribution * 100),
                backgroundColor: ['#6b5b95', '#8b7cc8', '#a07cc8', '#64748b', '#9ca3af']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
    
    // Saturation Chart
    const saturationCtx = document.getElementById('mmm-saturation-chart').getContext('2d');
    if (saturationChart) saturationChart.destroy();
    
    saturationChart = new Chart(saturationCtx, {
        type: 'bar',
        data: {
            labels: results.channels.map(c => c.name),
            datasets: [{
                label: 'Saturation Level',
                data: results.channels.map(c => c.saturation * 100),
                backgroundColor: '#6b5b95'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true, max: 100 }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

// Incrementality Analysis Functions
function runGeoTest() {
    const mockResults = {
        method: 'Geo Testing',
        testRegions: ['California', 'New York', 'Texas'],
        controlRegions: ['Florida', 'Illinois', 'Ohio'],
        liftResults: [
            { channel: 'Google Ads', lift: 15.3, confidence: 0.95 },
            { channel: 'Facebook', lift: 8.7, confidence: 0.90 },
            { channel: 'LinkedIn', lift: 23.1, confidence: 0.98 }
        ]
    };
    
    displayIncrementalityResults(mockResults);
}

function runHoldoutAnalysis() {
    const mockResults = {
        method: 'Holdout Analysis',
        holdoutPeriods: ['Week 1-2 March', 'Week 3-4 June'],
        liftResults: [
            { channel: 'Google Ads', lift: 12.8, confidence: 0.93 },
            { channel: 'Facebook', lift: 6.2, confidence: 0.87 },
            { channel: 'Email', lift: 18.9, confidence: 0.96 }
        ]
    };
    
    displayIncrementalityResults(mockResults);
}

function runTimeBasedTest() {
    const mockResults = {
        method: 'Time-Based Analysis',
        periods: ['Q1 vs Q2', 'July vs August'],
        liftResults: [
            { channel: 'LinkedIn', lift: 28.4, confidence: 0.97 },
            { channel: 'Google Ads', lift: 14.2, confidence: 0.91 },
            { channel: 'Organic Search', lift: 5.6, confidence: 0.82 }
        ]
    };
    
    displayIncrementalityResults(mockResults);
}

function displayIncrementalityResults(results) {
    const tableContainer = document.getElementById('incrementality-table');
    
    let html = `
        <div style="background: #f8fafc; padding: 1rem; border-radius: 8px; margin-bottom: 1rem;">
            <div style="font-weight: 600; color: #0f1419; margin-bottom: 0.5rem;">Analysis Method: ${results.method}</div>
            <div style="font-size: 0.9rem; color: #64748b;">
                ${results.testRegions ? `Test Regions: ${results.testRegions.join(', ')}` : ''}
                ${results.holdoutPeriods ? `Holdout Periods: ${results.holdoutPeriods.join(', ')}` : ''}
                ${results.periods ? `Analysis Periods: ${results.periods.join(', ')}` : ''}
            </div>
        </div>
        <table style="width: 100%; border-collapse: collapse;">
            <thead>
                <tr style="background: #f8fafc;">
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Channel</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Incremental Lift</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Confidence</th>
                    <th style="padding: 0.75rem; text-align: left; font-weight: 600; color: #374151; font-size: 0.875rem;">Status</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    results.liftResults.forEach(result => {
        const status = result.confidence > 0.95 ? 'High Confidence' : result.confidence > 0.90 ? 'Medium Confidence' : 'Low Confidence';
        const statusColor = result.confidence > 0.95 ? '#16a34a' : result.confidence > 0.90 ? '#f59e0b' : '#ef4444';
        
        html += `
            <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 0.75rem; color: #1f2937; font-weight: 500;">${result.channel}</td>
                <td style="padding: 0.75rem; color: #1f2937; font-weight: 600;">+${result.lift.toFixed(1)}%</td>
                <td style="padding: 0.75rem; color: #1f2937;">${(result.confidence * 100).toFixed(1)}%</td>
                <td style="padding: 0.75rem; color: ${statusColor}; font-weight: 500;">${status}</td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    tableContainer.innerHTML = html;
    
    // Create incrementality chart
    createIncrementalityChart(results);
    
    document.getElementById('incrementality-results').classList.remove('hidden');
}

function createIncrementalityChart(results) {
    const ctx = document.getElementById('incrementality-chart').getContext('2d');
    if (incrementalityChart) incrementalityChart.destroy();
    
    incrementalityChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: results.liftResults.map(r => r.channel),
            datasets: [{
                label: 'Incremental Lift (%)',
                data: results.liftResults.map(r => r.lift),
                backgroundColor: results.liftResults.map(r => 
                    r.confidence > 0.95 ? '#16a34a' : r.confidence > 0.90 ? '#f59e0b' : '#ef4444'
                )
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        afterLabel: function(context) {
                            const confidence = results.liftResults[context.dataIndex].confidence;
                            return `Confidence: ${(confidence * 100).toFixed(1)}%`;
                        }
                    }
                }
            }
        }
    });
}

// Initialize the app
document.addEventListener('DOMContentLoaded', function() {
    // Set default tab to upload
    switchTab('upload');
});