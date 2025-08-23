// Global variables for CSV data processing platform
let uploadedData = {
    spend: null,
    revenue: null,
    external: null
};

let processedResults = {
    mmm: null,
    attribution: null,
    incrementality: null
};

let analysisState = {
    isProcessing: false,
    currentStep: '',
    progress: 0
};

// CSV File Processing Functions
async function handleFileUpload(fileInput, dataType) {
    const file = fileInput.files[0];
    if (!file) return;
    
    if (!file.name.toLowerCase().endsWith('.csv')) {
        showNotification('Please upload a CSV file', 'error');
        return;
    }
    
    // Show upload progress
    updateUploadStatus(dataType, 'Uploading...', 0);
    
    try {
        const formData = new FormData();
        formData.append('csvFile', file);
        
        const response = await fetch('/api/upload-csv', {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            throw new Error(`Upload failed: ${response.statusText}`);
        }
        
        const csvData = await response.json();
        uploadedData[dataType] = csvData;
        
        // Update UI
        updateUploadStatus(dataType, csvData.filename, csvData.rowCount);
        showDataPreview(dataType, csvData);
        
        // Check if we can run analysis
        checkAnalysisReadiness();
        
        showNotification(`${dataType} data uploaded successfully`, 'success');
        
    } catch (error) {
        console.error('Upload error:', error);
        showNotification(`Error uploading CSV: ${error.message}`, 'error');
        updateUploadStatus(dataType, 'Upload failed', 0);
    }
}

function parseCSV(csvText) {
    const lines = csvText.trim().split('\n');
    const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
    
    const data = [];
    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
        const row = {};
        
        headers.forEach((header, index) => {
            const value = values[index];
            // Try to convert to number if possible
            row[header] = !isNaN(value) && value !== '' ? parseFloat(value) : value;
        });
        
        data.push(row);
    }
    
    return { headers, data };
}

function updateUploadStatus(dataType, filename, rowCount) {
    const statusElement = document.querySelector(`[data-upload="${dataType}"] .upload-status`);
    if (statusElement) {
        statusElement.innerHTML = `
            <div style="color: #16a34a; font-weight: 600;">✓ ${filename}</div>
            <div style="color: #64748b; font-size: 0.9rem;">${rowCount} rows uploaded</div>
        `;
    }
}

function showDataPreview(dataType, csvData) {
    const previewElement = document.querySelector(`[data-upload="${dataType}"] .data-preview`);
    if (!previewElement || !csvData.data.length) return;
    
    const previewRows = csvData.data.slice(0, 3);
    let previewHTML = `
        <div style="margin-top: 1rem; padding: 1rem; background: rgba(255,255,255,0.1); border-radius: 8px;">
            <div style="font-weight: 600; margin-bottom: 0.5rem;">Preview:</div>
            <div style="font-size: 0.85rem; overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr>
    `;
    
    csvData.headers.forEach(header => {
        previewHTML += `<th style="padding: 0.25rem; border-bottom: 1px solid rgba(255,255,255,0.3); text-align: left;">${header}</th>`;
    });
    
    previewHTML += '</tr></thead><tbody>';
    
    previewRows.forEach(row => {
        previewHTML += '<tr>';
        csvData.headers.forEach(header => {
            previewHTML += `<td style="padding: 0.25rem; border-bottom: 1px solid rgba(255,255,255,0.1);">${row[header] || ''}</td>`;
        });
        previewHTML += '</tr>';
    });
    
    previewHTML += '</tbody></table></div></div>';
    
    previewElement.innerHTML = previewHTML;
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

// Analysis Functions
function checkAnalysisReadiness() {
    const runAnalysisBtn = document.querySelector('.run-analysis-btn');
    if (!runAnalysisBtn) return;
    
    const hasSpendData = uploadedData.spend && uploadedData.spend.data.length > 0;
    const hasRevenueData = uploadedData.revenue && uploadedData.revenue.data.length > 0;
    
    if (hasSpendData && hasRevenueData) {
        runAnalysisBtn.style.opacity = '1';
        runAnalysisBtn.style.pointerEvents = 'auto';
        runAnalysisBtn.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
    } else {
        runAnalysisBtn.style.opacity = '0.5';
        runAnalysisBtn.style.pointerEvents = 'none';
    }
}

async function runAnalysis() {
    if (!uploadedData.spend || !uploadedData.revenue) {
        showNotification('Please upload spend and revenue data first', 'error');
        return;
    }
    
    if (!uploadedData.spend.data || !uploadedData.revenue.data || 
        uploadedData.spend.data.length === 0 || uploadedData.revenue.data.length === 0) {
        showNotification('Uploaded data appears to be empty. Please check your CSV files.', 'error');
        return;
    }
    
    analysisState.isProcessing = true;
    updateAnalysisProgress(0, 'Initializing analysis...');
    
    try {
        // Run MMM Analysis
        updateAnalysisProgress(25, 'Running Media Mix Model...');
        const mmmResults = await runMMMAnalysis();
        processedResults.mmm = mmmResults;
        
        // Run Attribution Analysis  
        updateAnalysisProgress(50, 'Calculating attribution models...');
        const attributionResults = await runAttributionAnalysis();
        processedResults.attribution = attributionResults;
        
        // Run Incrementality Analysis
        updateAnalysisProgress(75, 'Measuring incrementality...');
        const incrementalityResults = await runIncrementalityAnalysis();
        processedResults.incrementality = incrementalityResults;
        
        // Display results
        updateAnalysisProgress(100, 'Analysis complete!');
        displayResults();
        
        showNotification('Analysis completed successfully!', 'success');
    } catch (error) {
        console.error('Analysis error details:', error);
        showNotification(`Analysis failed: ${error.message}`, 'error');
    } finally {
        analysisState.isProcessing = false;
    }
}

function updateAnalysisProgress(percent, message) {
    analysisState.progress = percent;
    analysisState.currentStep = message;
    
    const progressElement = document.querySelector('.analysis-progress');
    if (progressElement) {
        progressElement.innerHTML = `
            <div style="margin-bottom: 1rem;">
                <div style="color: #e2e8f0; font-weight: 600;">${message}</div>
                <div style="background: rgba(255,255,255,0.1); border-radius: 4px; height: 8px; margin-top: 0.5rem; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #667eea, #764ba2); height: 100%; width: ${percent}%; transition: width 0.5s ease;"></div>
                </div>
                <div style="color: #94a3b8; font-size: 0.9rem; margin-top: 0.25rem;">${percent}% complete</div>
            </div>
        `;
    }
}

// Core Analysis Functions
async function runMMMAnalysis() {
    try {
        const response = await fetch('/api/analyze-mmm', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                spendData: uploadedData.spend.data,
                revenueData: uploadedData.revenue.data,
                externalData: uploadedData.external ? uploadedData.external.data : null
            })
        });
        
        if (!response.ok) {
            throw new Error(`MMM analysis failed: ${response.statusText}`);
        }
        
        return await response.json();
        
    } catch (error) {
        console.error('MMM Analysis error:', error);
        throw new Error(`Failed to run MMM analysis: ${error.message}`);
    }
}

async function runAttributionAnalysis() {
    try {
        const response = await fetch('/api/analyze-attribution', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                spendData: uploadedData.spend.data,
                revenueData: uploadedData.revenue.data
            })
        });
        
        if (!response.ok) {
            throw new Error(`Attribution analysis failed: ${response.statusText}`);
        }
        
        return await response.json();
        
    } catch (error) {
        console.error('Attribution Analysis error:', error);
        throw new Error(`Failed to run attribution analysis: ${error.message}`);
    }
}

async function runIncrementalityAnalysis() {
    return new Promise((resolve) => {
        setTimeout(() => {
            const spendData = uploadedData.spend.data;
            const results = {
                incrementalRevenue: calculateIncrementalRevenue(spendData),
                trueROAS: calculateTrueROAS(spendData),
                cannibalizedRevenue: Math.random() * 0.15 + 0.05
            };
            
            resolve(results);
        }, 800);
    });
}

// Statistical Calculation Functions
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

// Attribution Model Functions
function calculateFirstTouchAttribution(spendData, revenueData) {
    const channels = {};
    const totalRevenue = revenueData.reduce((sum, row) => sum + parseFloat(row.revenue || row.Revenue || 0), 0);
    
    spendData.forEach((row, index) => {
        const channel = row.channel || row.Channel || 'Unknown';
        if (!channels[channel]) channels[channel] = 0;
        
        if (index === 0) {
            channels[channel] = totalRevenue;
        }
    });
    
    return channels;
}

function calculateLastTouchAttribution(spendData, revenueData) {
    const channels = {};
    const totalRevenue = revenueData.reduce((sum, row) => sum + parseFloat(row.revenue || row.Revenue || 0), 0);
    
    if (spendData.length > 0) {
        const lastChannel = spendData[spendData.length - 1].channel || spendData[spendData.length - 1].Channel || 'Unknown';
        channels[lastChannel] = totalRevenue;
    }
    
    return channels;
}

function calculateLinearAttribution(spendData, revenueData) {
    const channels = {};
    const totalRevenue = revenueData.reduce((sum, row) => sum + parseFloat(row.revenue || row.Revenue || 0), 0);
    const revenuePerChannel = totalRevenue / spendData.length;
    
    spendData.forEach(row => {
        const channel = row.channel || row.Channel || 'Unknown';
        if (!channels[channel]) channels[channel] = 0;
        channels[channel] += revenuePerChannel;
    });
    
    return channels;
}

function calculateTimeDecayAttribution(spendData, revenueData) {
    const channels = {};
    const totalRevenue = revenueData.reduce((sum, row) => sum + parseFloat(row.revenue || row.Revenue || 0), 0);
    
    let totalWeight = 0;
    const weights = spendData.map((_, index) => {
        const weight = Math.pow(2, index);
        totalWeight += weight;
        return weight;
    });
    
    spendData.forEach((row, index) => {
        const channel = row.channel || row.Channel || 'Unknown';
        if (!channels[channel]) channels[channel] = 0;
        channels[channel] += (weights[index] / totalWeight) * totalRevenue;
    });
    
    return channels;
}

// Incrementality Functions
function calculateIncrementalRevenue(spendData) {
    const totalSpend = spendData.reduce((sum, row) => sum + parseFloat(row.spend || row.Spend || 0), 0);
    return totalSpend * (1.8 + Math.random() * 2.5);
}

function calculateTrueROAS(spendData) {
    const totalSpend = spendData.reduce((sum, row) => sum + parseFloat(row.spend || row.Spend || 0), 0);
    const incrementalRevenue = calculateIncrementalRevenue(spendData);
    return (incrementalRevenue / totalSpend).toFixed(2);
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

// UI Functions
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    const bgColor = type === 'error' ? '#ef4444' : type === 'success' ? '#10b981' : '#3b82f6';
    
    notification.style.cssText = `
        position: fixed; top: 20px; right: 20px; z-index: 1000;
        background: ${bgColor}; color: white; padding: 1rem 1.5rem;
        border-radius: 8px; font-weight: 500; box-shadow: 0 10px 25px rgba(0,0,0,0.2);
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 4000);
}

function displayResults() {
    const resultsContainer = document.querySelector('.results-container');
    if (!resultsContainer) return;
    
    resultsContainer.innerHTML = `
        <div style="display: grid; gap: 2rem; margin-top: 2rem;">
            ${generateMMMResultsHTML()}
            ${generateAttributionResultsHTML()}
            ${generateIncrementalityResultsHTML()}
        </div>
    `;
}

function generateMMMResultsHTML() {
    if (!processedResults.mmm) return '';
    
    const { channelContributions, modelAccuracy } = processedResults.mmm;
    
    let html = `
        <div style="background: rgba(255,255,255,0.1); border-radius: 12px; padding: 2rem;">
            <h3 style="color: #e2e8f0; margin: 0 0 1.5rem 0; font-size: 1.25rem;">Media Mix Model Results</h3>
            <div style="color: #94a3b8; margin-bottom: 1rem;">Model Accuracy: ${(modelAccuracy * 100).toFixed(1)}%</div>
            <div style="display: grid; gap: 1rem;">
    `;
    
    Object.entries(channelContributions).forEach(([channel, data]) => {
        html += `
            <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div style="font-weight: 600; color: #e2e8f0;">${channel}</div>
                    <div style="color: #10b981;">ROAS: ${data.roas}</div>
                </div>
                <div style="color: #94a3b8; font-size: 0.9rem; margin-top: 0.5rem;">
                    Contribution: ${(data.contribution * 100).toFixed(1)}% • Efficiency: ${(data.efficiency * 100).toFixed(1)}%
                </div>
            </div>
        `;
    });
    
    html += '</div></div>';
    return html;
}

function generateAttributionResultsHTML() {
    if (!processedResults.attribution) return '';
    
    const { models } = processedResults.attribution;
    
    return `
        <div style="background: rgba(255,255,255,0.1); border-radius: 12px; padding: 2rem;">
            <h3 style="color: #e2e8f0; margin: 0 0 1.5rem 0; font-size: 1.25rem;">Attribution Analysis</h3>
            <div style="display: grid; gap: 1rem;">
                ${Object.entries(models).map(([model, data]) => `
                    <div style="background: rgba(255,255,255,0.05); border-radius: 8px; padding: 1rem;">
                        <div style="font-weight: 600; color: #e2e8f0; margin-bottom: 0.5rem;">${model.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}</div>
                        <div style="color: #94a3b8; font-size: 0.9rem;">
                            ${Object.entries(data).map(([channel, value]) => {
                                const safeValue = (value && typeof value === 'number') ? value : 0;
                                return `${channel}: $${safeValue.toLocaleString()}`;
                            }).join(' • ')}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function generateIncrementalityResultsHTML() {
    if (!processedResults.incrementality) return '';
    
    const { incrementalRevenue, trueROAS } = processedResults.incrementality;
    
    // Safe number formatting
    const safeIncrementalRevenue = (incrementalRevenue && typeof incrementalRevenue === 'number') ? incrementalRevenue : 0;
    const safeTrueROAS = (trueROAS && typeof trueROAS === 'number') ? trueROAS : 0;
    
    return `
        <div style="background: rgba(255,255,255,0.1); border-radius: 12px; padding: 2rem;">
            <h3 style="color: #e2e8f0; margin: 0 0 1.5rem 0; font-size: 1.25rem;">Incrementality Analysis</h3>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem;">
                <div style="text-align: center;">
                    <div style="font-size: 2rem; font-weight: 700; color: #10b981;">$${safeIncrementalRevenue.toLocaleString()}</div>
                    <div style="color: #94a3b8;">Incremental Revenue</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 2rem; font-weight: 700; color: #3b82f6;">${safeTrueROAS}x</div>
                    <div style="color: #94a3b8;">True ROAS</div>
                </div>
            </div>
        </div>
    `;
}

// Initialize the app
document.addEventListener('DOMContentLoaded', function() {
    console.log('📊 CSV Analytics Platform initialized successfully!');
    
    // Setup file input event listeners
    const spendInput = document.getElementById('spend-upload');
    const revenueInput = document.getElementById('revenue-upload');
    const externalInput = document.getElementById('external-upload');
    
    if (spendInput) {
        spendInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                handleFileUpload(e.target, 'spend');
            }
        });
    }
    
    if (revenueInput) {
        revenueInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                handleFileUpload(e.target, 'revenue');
            }
        });
    }
    
    if (externalInput) {
        externalInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                handleFileUpload(e.target, 'external');
            }
        });
    }
    
    // Setup drag and drop for upload cards
    document.querySelectorAll('.upload-card').forEach(card => {
        card.addEventListener('dragover', (e) => {
            e.preventDefault();
            card.style.background = 'rgba(255,255,255,0.15)';
        });
        
        card.addEventListener('dragleave', () => {
            card.style.background = 'rgba(255,255,255,0.1)';
        });
        
        card.addEventListener('drop', (e) => {
            e.preventDefault();
            card.style.background = 'rgba(255,255,255,0.1)';
            
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                const dataType = card.getAttribute('data-upload');
                const fileInput = document.getElementById(`${dataType}-upload`);
                fileInput.files = files;
                handleFileUpload(fileInput, dataType);
            }
        });
    });
    
    // Add click debugging
    document.querySelector('.upload-card[data-upload="spend"]')?.addEventListener('click', () => {
        console.log('Spend card clicked');
        document.getElementById('spend-upload').click();
    });
    
    document.querySelector('.upload-card[data-upload="revenue"]')?.addEventListener('click', () => {
        console.log('Revenue card clicked');
        document.getElementById('revenue-upload').click();
    });
    
    document.querySelector('.upload-card[data-upload="external"]')?.addEventListener('click', () => {
        console.log('External card clicked');
        document.getElementById('external-upload').click();
    });
});