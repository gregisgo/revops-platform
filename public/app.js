// Global variables
let attributionChart = null;
let currentPredefinedQueries = [];

// Tab switching
function switchTab(tab) {
    const attributionSection = document.getElementById('attribution-section');
    const sqlSection = document.getElementById('sql-section');
    const attributionTab = document.getElementById('attribution-tab');
    const sqlTab = document.getElementById('sql-tab');

    if (tab === 'attribution') {
        attributionSection.classList.remove('hidden');
        sqlSection.classList.add('hidden');
        attributionTab.className = 'px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg';
        sqlTab.className = 'px-4 py-2 text-sm font-medium text-gray-600 hover:text-blue-600 rounded-lg';
    } else {
        attributionSection.classList.add('hidden');
        sqlSection.classList.remove('hidden');
        sqlTab.className = 'px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg';
        attributionTab.className = 'px-4 py-2 text-sm font-medium text-gray-600 hover:text-blue-600 rounded-lg';
        
        // Load predefined queries when switching to SQL tab
        if (currentPredefinedQueries.length === 0) {
            loadPredefinedQueries();
        }
    }
}

// Attribution Analysis
async function runAttribution() {
    const model = document.getElementById('attribution-model').value;
    const revenue = document.getElementById('total-revenue').value;

    try {
        const response = await fetch(`/api/attribution/analyze?model=${model}&revenue=${revenue}`);
        const data = await response.json();
        
        displayAttributionResults(data);
        createAttributionChart(data.channelBreakdown);
        
        document.getElementById('attribution-results').classList.remove('hidden');
    } catch (error) {
        console.error('Error running attribution analysis:', error);
        alert('Error running attribution analysis. Please try again.');
    }
}

function displayAttributionResults(data) {
    const tableContainer = document.getElementById('attribution-table');
    
    let html = `
        <div class="mb-4 p-4 bg-gray-50 rounded-lg">
            <div class="grid grid-cols-2 gap-4 text-sm">
                <div><strong>Model:</strong> ${data.model.replace('_', ' ').toUpperCase()}</div>
                <div><strong>Total Revenue:</strong> $${data.totalRevenue.toLocaleString()}</div>
                <div><strong>Total Cost:</strong> $${data.totalCost.toLocaleString()}</div>
                <div><strong>Overall ROAS:</strong> ${data.overallRoas.toFixed(2)}x</div>
            </div>
        </div>
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
                <tr>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Channel</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cost</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Attributed Revenue</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ROAS</th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">CPA</th>
                </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
    `;
    
    data.channelBreakdown.forEach(channel => {
        html += `
            <tr>
                <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${channel.channel}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">$${channel.cost.toLocaleString()}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">$${Math.round(channel.attributedRevenue).toLocaleString()}</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${channel.roas.toFixed(2)}x</td>
                <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">$${channel.cpa.toFixed(2)}</td>
            </tr>
        `;
    });
    
    html += `
            </tbody>
        </table>
    `;
    
    tableContainer.innerHTML = html;
}

function createAttributionChart(channelData) {
    const ctx = document.getElementById('attribution-chart').getContext('2d');
    
    if (attributionChart) {
        attributionChart.destroy();
    }
    
    attributionChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: channelData.map(channel => channel.channel),
            datasets: [{
                label: 'Attributed Revenue',
                data: channelData.map(channel => Math.round(channel.attributedRevenue)),
                backgroundColor: [
                    '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.parsed;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return `${context.label}: $${value.toLocaleString()} (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });
}

async function compareModels() {
    const revenue = document.getElementById('total-revenue').value;

    try {
        const response = await fetch(`/api/attribution/compare?revenue=${revenue}`);
        const data = await response.json();
        
        displayModelComparison(data);
        document.getElementById('model-comparison').classList.remove('hidden');
    } catch (error) {
        console.error('Error comparing models:', error);
        alert('Error comparing attribution models. Please try again.');
    }
}

function displayModelComparison(data) {
    const container = document.getElementById('model-comparison');
    
    let html = '<div class="overflow-x-auto"><table class="min-w-full divide-y divide-gray-200">';
    html += `
        <thead class="bg-gray-50">
            <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Channel</th>
    `;
    
    Object.keys(data.comparison).forEach(model => {
        html += `<th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">${model.replace('_', ' ')}</th>`;
    });
    
    html += '</tr></thead><tbody class="bg-white divide-y divide-gray-200">';
    
    // Get unique channels
    const channels = [...new Set(Object.values(data.comparison).flat().map(item => item.channel))];
    
    channels.forEach(channel => {
        html += `<tr><td class="px-4 py-4 font-medium text-gray-900">${channel}</td>`;
        Object.values(data.comparison).forEach(modelData => {
            const channelData = modelData.find(item => item.channel === channel);
            const revenue = channelData ? Math.round(channelData.attributedRevenue) : 0;
            html += `<td class="px-4 py-4 text-gray-500">$${revenue.toLocaleString()}</td>`;
        });
        html += '</tr>';
    });
    
    html += '</tbody></table></div>';
    container.innerHTML = html;
}

// SQL Analysis
async function loadPredefinedQueries() {
    try {
        const response = await fetch('/api/sql/queries');
        const data = await response.json();
        currentPredefinedQueries = data.queries;
        
        const container = document.getElementById('predefined-queries');
        let html = '';
        
        data.queries.forEach(query => {
            html += `
                <button onclick="loadQuery('${query.id}')" 
                        class="w-full text-left p-3 text-sm bg-gray-50 hover:bg-gray-100 rounded-md border">
                    <div class="font-medium text-gray-900">${query.name}</div>
                    <div class="text-gray-500 text-xs mt-1">${query.description}</div>
                </button>
            `;
        });
        
        container.innerHTML = html;
    } catch (error) {
        console.error('Error loading predefined queries:', error);
    }
}

async function loadQuery(queryId) {
    try {
        const response = await fetch(`/api/sql/query/${queryId}`);
        const data = await response.json();
        
        document.getElementById('sql-query').value = data.sql;
        displaySQLResults(data);
    } catch (error) {
        console.error('Error loading query:', error);
        alert('Error loading query. Please try again.');
    }
}

async function executeSQLQuery() {
    const sql = document.getElementById('sql-query').value.trim();
    
    if (!sql) {
        alert('Please enter a SQL query.');
        return;
    }

    try {
        const response = await fetch('/api/sql/execute', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ sql })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            displaySQLResults(data);
        } else {
            alert('Query error: ' + data.error);
        }
    } catch (error) {
        console.error('Error executing SQL query:', error);
        alert('Error executing query. Please try again.');
    }
}

function displaySQLResults(data) {
    const container = document.getElementById('sql-table');
    const statsContainer = document.getElementById('sql-stats');
    
    if (!data.results || data.results.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-center py-8">No results found.</p>';
        statsContainer.textContent = 'No results';
        document.getElementById('sql-results').classList.remove('hidden');
        return;
    }
    
    const columns = Object.keys(data.results[0]);
    
    let html = `
        <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
                <tr>
    `;
    
    columns.forEach(column => {
        html += `<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">${column}</th>`;
    });
    
    html += '</tr></thead><tbody class="bg-white divide-y divide-gray-200">';
    
    data.results.forEach(row => {
        html += '<tr>';
        columns.forEach(column => {
            let value = row[column];
            if (typeof value === 'number') {
                value = value.toLocaleString();
            }
            html += `<td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${value}</td>`;
        });
        html += '</tr>';
    });
    
    html += '</tbody></table>';
    
    container.innerHTML = html;
    statsContainer.textContent = `${data.rowCount} rows returned in ${Math.round(data.executionTime)}ms`;
    document.getElementById('sql-results').classList.remove('hidden');
}

async function loadSchema() {
    try {
        const response = await fetch('/api/sql/schema');
        const data = await response.json();
        
        let schemaHTML = '';
        Object.keys(data.schemas).forEach(tableName => {
            const table = data.schemas[tableName];
            schemaHTML += `
                <div class="mb-4 p-4 bg-gray-50 rounded-lg">
                    <h4 class="font-medium text-gray-900 mb-2">${tableName}</h4>
                    <div class="text-xs space-y-1">
            `;
            
            table.columns.forEach(column => {
                schemaHTML += `
                    <div class="flex justify-between">
                        <span class="font-mono text-blue-600">${column.name}</span>
                        <span class="text-gray-500">${column.type}</span>
                    </div>
                `;
            });
            
            schemaHTML += '</div></div>';
        });
        
        // Show schema in a modal-like popup
        const popup = document.createElement('div');
        popup.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
        popup.innerHTML = `
            <div class="bg-white rounded-lg p-6 max-w-2xl max-h-96 overflow-y-auto">
                <div class="flex justify-between items-center mb-4">
                    <h3 class="text-lg font-medium">Database Schema</h3>
                    <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-gray-600">
                        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                        </svg>
                    </button>
                </div>
                ${schemaHTML}
            </div>
        `;
        
        document.body.appendChild(popup);
    } catch (error) {
        console.error('Error loading schema:', error);
        alert('Error loading database schema. Please try again.');
    }
}

function loadPredefinedQuery() {
    if (currentPredefinedQueries.length === 0) {
        loadPredefinedQueries();
    }
    // Focus moves to the predefined queries section
    document.getElementById('predefined-queries').scrollIntoView({ behavior: 'smooth' });
}

// Initialize the app
document.addEventListener('DOMContentLoaded', function() {
    // Set default tab
    switchTab('attribution');
});